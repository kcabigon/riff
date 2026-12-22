// node --test scripts/insights.test.cjs
// Exercise the real handlers against synthetic events only.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { NextRequest } = require("next/server");

function fixture({ storage = true, session = null, browser = {} } = {}) {
  const rows = new Map();
  const counts = [];
  const db = {
    count: async ({ where }) => {
      counts.push(where);
      return 0;
    },
    createMany: async ({ data }) => rows.set(data.key, data),
    findMany: async () => [...rows.values()],
  };
  const prisma = {
    insightEvent: storage ? db : undefined,
    $transaction: (run, options) => {
      assert.equal(options.isolationLevel, "Serializable");
      return run(prisma);
    },
  };
  const getSession = async () => session;
  const modules = new Map([
    ["@/lib/prisma", { prisma }],
    ["@/lib/env", { getEnvironment: () => "test" }],
    ["@/lib/auth-utils", { getSession }],
  ]);
  const globals = {
    process: { env: { RIFF_INSIGHTS_START: "2020-01-01T00:00:00Z" } },
    ...browser,
  };
  function load(name, dir) {
    if (modules.has(name)) return modules.get(name);
    if (!name.startsWith("@/") && !name.startsWith(".")) return require(name);
    const file =
      (name.startsWith("@/")
        ? path.resolve(__dirname, "../src", name.slice(2))
        : path.resolve(dir, name)) + ".ts";
    if (modules.has(file)) return modules.get(file);
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    const exports = {};
    modules.set(file, exports);
    new Function("require", "exports", ...Object.keys(globals), code)(
      (id) => load(id, path.dirname(file)),
      exports,
      ...Object.values(globals)
    );
    return exports;
  }
  const flowId = crypto.randomUUID();
  const origin = "https://riff.example";
  function post(
    kind,
    body = JSON.stringify({ kind, flowId, userId: "ignored" })
  ) {
    return load("@/app/api/insights/route").POST(
      new NextRequest(origin + "/api/insights", {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/json",
          cookie: "riff_flow=" + flowId,
        },
        body,
      })
    );
  }
  return { load, post, counts, prisma, rows, db };
}

test("missing model leaves visits and invitations untouched", async () => {
  const { load, post, counts, rows } = fixture({ storage: false });
  assert.equal(load("@/lib/insights/store").trackingStart, null);
  assert.equal((await post("visit")).status, 204);
  assert.equal(counts.length, 0);
  assert.equal(rows.size, 0);
  const url = "/clubs/test/join";
  assert.deepEqual(load("@/lib/insights/browser").inviteLink(url), { url });
});

test("event payloads are bounded by actual bytes and user IDs come from the session", async () => {
  const { post, rows, counts } = fixture();
  assert.equal(
    (await post("visit", JSON.stringify({ text: "é".repeat(256) }))).status,
    413
  );
  assert.equal((await post("visit", "{")).status, 400);
  assert.equal((await post("club_started")).status, 401);
  assert.equal(counts.length, 0);
  assert.equal((await post("visit")).status, 204);
  await post("visit");
  assert.equal(rows.size, 1);
  assert.equal([...rows.values()][0].userId, null);
  const signed = fixture({ session: { user: { id: "member" } } });
  assert.equal((await signed.post("club_started")).status, 204);
  assert.equal([...signed.rows.values()][0].userId, "member");
  assert.equal(signed.counts.length, 0);
});

test("both shared budgets stop inserts, including after a serialization retry", async () => {
  const { prisma, db, post, rows } = fixture();
  let tries = 0;
  const transaction = prisma.$transaction;
  prisma.$transaction = async (...args) => {
    if (++tries === 1) throw { code: "P2034" };
    return transaction(...args);
  };
  db.count = async () => 60;
  assert.equal((await post("visit")).status, 429);
  assert.equal(tries, 2);
  let windows = [];
  db.count = async ({ where }) => {
    windows.push(where);
    return windows.length === 1 ? 0 : 1000;
  };
  assert.equal((await post("sign_in_started")).status, 429);
  assert.equal(windows[0].userId, null);
  assert.equal(windows[0].environment, "test");
  assert.deepEqual(windows[0].kind.in, ["visit", "sign_in_started"]);
  assert.equal(windows[0].at.gte - windows[1].at.gte, 86400000 - 60000);
  assert.equal(rows.size, 0);
});

test("storage errors use redacted logging and partial histories do not produce rates", async (t) => {
  const logs = [];
  t.mock.method(console, "error", (...args) => logs.push(args));
  const { db, load, post } = fixture();
  db.count = async () => {
    throw Error("private detail");
  };
  assert.equal((await post("visit")).status, 503);
  db.findMany = async ({ take }) => {
    assert.equal(take, 50001);
    return Array(50001);
  };
  const store = load("@/lib/insights/store");
  assert.equal(await store.readEvents(), null);
  assert.equal(logs.length, 2);
  assert.doesNotMatch(JSON.stringify(logs), /private detail/);
});

test("visit suppression preserves referral attribution, email edits and the next time window", async () => {
  const sent = [];
  const cookies = new Map();
  let now = 0;
  const location = {
    origin: "https://riff.example",
    protocol: "https:",
    pathname: "/login",
    search: "",
  };
  const { load } = fixture({
    browser: {
      location,
      Date: { now: () => now },
      document: {
        get cookie() {
          return [...cookies].map((pair) => pair.join("=")).join("; ");
        },
        set cookie(value) {
          const [name, v] = value.split(";")[0].split("=");
          cookies.set(name, v);
        },
      },
      fetch: async (_, request) => {
        sent.push(JSON.parse(request.body));
        return { ok: true };
      },
    },
  });
  const { track, enableInsights, inviteLink, signInEmailChange } = load(
    "@/lib/insights/browser"
  );
  enableInsights();
  track("visit");
  for (const type of ["clubs", "riffs", "pieces"]) {
    const link = inviteLink("/" + type + "/abc/join?from=home");
    const url = new URL(link.url);
    assert.equal(url.pathname, "/" + type + "/abc/join");
    assert.equal(url.searchParams.get("from"), "home");
    assert.equal(url.searchParams.get("ref"), link.referral);
    location.search = url.search;
    track("visit");
    if (type === "clubs") assert.equal(cookies.get("riff_ref"), link.referral);
  }
  let email = "";
  for (const value of ["a", "ab"]) {
    signInEmailChange(email, (v) => (email = v))({ target: { value } });
  }
  assert.equal(email, "ab");
  now += 30 * 60_000;
  track("visit");
  assert.deepEqual(
    sent.map((e) => e.kind),
    ["visit", "sign_in_started", "visit"]
  );
  assert.ok(sent.every((e) => Object.keys(e).length === 2));
});
