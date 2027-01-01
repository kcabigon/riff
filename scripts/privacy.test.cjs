// node --test scripts/privacy.test.cjs
// Use the repository's TypeScript compiler to run the real handlers without
// initializing NextAuth, a database, storage, or an email client.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { Prisma } = require("@prisma/client");

function fixture(overrides = {}) {
  const prisma = {};
  const sent = new Map();
  const requests = [];
  function send(body, { idempotencyKey: key }) {
    requests.push({ body, key });
    if (!sent.has(key)) sent.set(key, body);
    return Promise.resolve({ error: null });
  }
  const modules = new Map(
    Object.entries({
      "@/lib/prisma": { prisma },
      "@/lib/auth-utils": { requireAuth: async () => ({ id: "writer" }) },
      "@/lib/supabase": {
        getSupabaseAdmin: () => assert.fail("Unexpected storage call"),
      },
      "@/lib/env": { getBaseUrl: () => "https://riff.example" },
      resend: {
        Resend: class {
          emails = { send };
          batch = { send };
        },
      },
      ...overrides,
    })
  );
  function load(name) {
    if (modules.has(name)) return modules.get(name);
    if (!name.startsWith("@/")) return require(name);
    const base = path.resolve(__dirname, "../src", name.slice(2));
    const file = fs.existsSync(base + ".ts") ? base + ".ts" : base + ".tsx";
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      fileName: file,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    const exports = {};
    modules.set(name, exports);
    new Function("require", "exports", code)(load, exports);
    return exports;
  }
  return { load, prisma, sent, requests };
}

test("private errors keep categories without provider or writer data", (t) => {
  const { load } = fixture();
  const { logFailure } = load("@/lib/log-failure");
  const spy = t.mock.method(console, "error", () => {});
  const secret = "private@example.test draft /callback?token=test";
  for (const error of [
    secret,
    new Error(secret),
    { name: secret, code: secret },
    { code: "P2002", meta: secret },
  ]) {
    logFailure("Save failed", error);
  }
  assert.deepEqual(
    spy.mock.calls.map((c) => c.arguments[1]),
    ["error", "error", "error", "P2002"]
  );
  assert.ok(
    !JSON.stringify(spy.mock.calls.map((c) => c.arguments)).includes(secret)
  );
});

test("daily previews never deliver, even when all four jobs are selected", async (t) => {
  const calls = [];
  const job = async (args) => {
    calls.push(args.dryRun);
    return { dryRun: args.dryRun };
  };
  const { load, prisma, requests } = fixture({
    "@/lib/club-cadence": { runClubCadence: job },
    "@/lib/engagement-reminders": { runEngagementReminders: job },
    "@/lib/reading-reminders": { runReadingReminders: job },
    "@/lib/lifecycle-emails": { runLifecycleEmails: job },
  });
  prisma.comment = { findMany: async () => [comment("p")] };
  prisma.user = { findMany: async () => [recipient] };
  const { GET } = load("@/app/api/cron/daily-notifications/route");
  const run = (q) =>
    GET(
      new Request("https://riff.example/?" + q, {
        headers: { authorization: "Bearer fixture" },
      })
    );
  const previous = process.env.CRON_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
  delete process.env.CRON_SECRET;
  assert.equal((await run("dryRun=1")).status, 401);
  process.env.CRON_SECRET = "fixture";
  for (const q of [
    "dryRun=1&dryRun=0",
    "dryRun=true",
    "dryRun=",
    "only=unknown",
    "only=comments&only=reading",
  ])
    assert.equal((await run(q)).status, 400);
  const res = await run("dryRun=1");
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).comments, {
    plannedEmails: 1,
    emailsSent: 0,
    piecesWithComments: 1,
  });
  assert.deepEqual(calls, [true, true, true, true]);
  assert.equal(requests.length, 0);
});

const recipient = { id: "writer", email: "writer@example.test" };
function comment(pieceId) {
  return {
    pieceId,
    parentId: null,
    authorId: "reader",
    author: { firstName: "Ada" },
    content: "Private feedback",
    piece: { authorId: recipient.id, title: "My writing" },
  };
}

test("overlapping daily digests keep the same per-person keys across changing results", async () => {
  const { load, prisma, sent, requests } = fixture();
  const windows = [];
  let pieces = ["one", "two"];
  prisma.comment = {
    findMany: async (query) => {
      windows.push(query.where.createdAt);
      return pieces.map(comment);
    },
  };
  prisma.user = {
    findMany: async ({ where }) =>
      where.emailNotifications ? [recipient] : [],
  };
  const { runCommentNotifications: run } = load("@/lib/comment-notifications");
  const first = new Date("2026-12-20T13:00:00Z");
  const last = new Date("2026-12-21T12:59:59Z");
  await run({ now: first });
  assert.equal(requests.length, 0);
  await Promise.all([
    run({ now: first, dryRun: false }),
    run({ now: last, dryRun: false }),
  ]);
  pieces = ["two"];
  await run({ now: last, dryRun: false });
  assert.equal(sent.size, 2);
  assert.equal(requests.length, 5);
  for (const { key } of requests)
    assert.match(key, /^comment-digest\/[0-9a-f]{64}$/);
  for (const range of windows)
    assert.deepEqual(range, {
      gte: new Date("2026-12-19T13:00:00Z"),
      lt: first,
    });
  await run({ now: new Date("2026-12-21T13:00:00Z"), dryRun: false });
  assert.equal(sent.size, 3);
  assert.equal(windows.at(-1).gte.getTime(), first.getTime());
});

test("a missed halfway run sends one final reminder and closes both slots", async () => {
  const { load, prisma, sent, requests } = fixture();
  const logs = new Map();
  prisma.notification = {
    groupBy: async () =>
      logs.size
        ? [{ riffId: "r", recipientId: "writer", _count: { _all: logs.size } }]
        : [],
    createMany: async ({ data, skipDuplicates }) => {
      assert.equal(skipDuplicates, true);
      data.forEach((log) => logs.set(log.id, log));
    },
  };
  prisma.user = { findMany: async () => [recipient] };
  const { runRiffReminders } = load("@/lib/engagement-reminders");
  const riff = {
    id: "r",
    title: "Prompt",
    createdAt: new Date("2026-12-01"),
    deadline: new Date("2026-12-21"),
    club: null,
    participants: [{ userId: "writer", user: recipient }],
    pieces: [],
  };
  const run = () =>
    runRiffReminders([riff], {
      now: new Date("2026-12-20T18:00Z"),
      dryRun: false,
    });
  await Promise.all([run(), run()]);
  assert.equal(logs.size, 2);
  assert.equal(sent.size, 1);
  assert.ok(requests[0].key);
  assert.equal((await run()).sent, 0);
});

test("read filters require a revealed submission and an existing audience relationship", () => {
  const { load } = fixture();
  const { activePublicShare, readableSubmissions } = load("@/lib/piece-access");
  const { friendOfWhere } = load("@/lib/friends");
  const where = readableSubmissions("reader");
  assert.deepEqual(where, {
    submittedAt: { not: null },
    riff: { status: "REVEALED" },
    OR: [
      { riff: { club: { members: { some: { userId: "reader" } } } } },
      { riff: { participants: { some: { userId: "reader" } } } },
      { piece: { authorId: "reader" } },
      { piece: { author: friendOfWhere("reader") } },
    ],
  });
  assert.equal(friendOfWhere("reader").OR.length, 4);
  assert.equal(
    friendOfWhere("reader").OR[0].clubMemberships.some.club.isArchived,
    false
  );
  assert.equal(
    friendOfWhere("reader", { viaIndividualShare: false }).OR.length,
    2
  );
  assert.deepEqual(activePublicShare, {
    shareType: "PUBLIC",
    isPublic: true,
    isVisible: true,
  });
});

test("account deletion retains the multi-member host guard", async () => {
  const { load, prisma } = fixture();
  prisma.club = {
    findMany: async () => [
      { id: "club", name: "Club", _count: { members: 2 } },
    ],
  };
  const { DELETE } = load("@/app/api/users/me/route");
  assert.equal((await DELETE()).status, 409);
});

test("account deletion includes pending login emails and removes only unreferenced images", async () => {
  const pending = [];
  const removed = [];
  const { prisma, load } = fixture({
    "next/server": { NextResponse: Response, after: (cb) => pending.push(cb) },
    "@/lib/supabase": {
      getSupabaseAdmin: () => ({
        storage: {
          from: () => ({
            remove: async (names) => {
              removed.push(...names);
              return { error: null };
            },
          }),
        },
      }),
    },
  });
  const url = "https://local.supabase.co/storage/v1/object/public/images/";
  const shared = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png";
  const unused = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg";
  for (const table of [
    "user",
    "notification",
    "comment",
    "pieceRead",
    "riffParticipant",
    "clubMember",
    "piece",
    "pieceVersion",
    "club",
    "riff",
    "verificationToken",
  ]) {
    prisma[table] = {
      findMany: async () => [],
      deleteMany: (args) => ({ table, ...args }),
    };
  }
  prisma.user.findUnique = async () => ({
    avatarUrl: url + unused,
    email: recipient.email,
  });
  prisma.user.delete = ({ where }) => ({ table: "user", where });
  prisma.piece.findMany = async () => [
    { coverImage: url + shared, currentContent: "" },
  ];
  let writes;
  prisma.$transaction = async (rows) => {
    writes = rows;
  };
  const { DELETE } = load("@/app/api/users/me/route");
  assert.equal((await DELETE()).status, 200);
  assert.deepEqual(writes[0], {
    table: "verificationToken",
    where: { identifier: { equals: recipient.email, mode: "insensitive" } },
  });
  assert.deepEqual(writes.at(-1), { table: "user", where: { id: "writer" } });
  assert.equal(pending.length, 1);
  await pending[0]();
  assert.deepEqual(removed, [unused]);
});

test("the generated Prisma model cascades ownership and linked account data", () => {
  const models = Prisma.dmmf.datamodel.models;
  for (const [model, relation] of [
    ["Account", "user"],
    ["Session", "user"],
    ["Piece", "author"],
    ["PieceVersion", "piece"],
    ["Comment", "author"],
    ["Share", "sharedWith"],
    ["Notification", "recipient"],
    ["PieceRead", "user"],
    ["RiffParticipant", "user"],
    ["ClubMember", "user"],
  ]) {
    const field = models
      .find((m) => m.name === model)
      .fields.find((f) => f.name === relation);
    assert.equal(field.relationOnDelete, "Cascade", model + "." + relation);
  }
});

test("reading reminder replays keep one send and one pair of milestone rows", async () => {
  const { load, prisma, sent } = fixture();
  const logs = new Map();
  prisma.user = { findMany: async () => [recipient] };
  prisma.pieceRead = { findMany: async () => [] };
  prisma.riff = {
    findMany: async () => [
      {
        id: "r",
        status: "REVEALED",
        title: "Winter",
        club: null,
        participants: [{ userId: recipient.id, user: recipient }],
        pieces: [
          {
            piece: {
              id: "p",
              authorId: "other",
              title: "Story",
              author: { firstName: "Ann" },
              readLengthMin: 1,
            },
          },
        ],
      },
    ],
  };
  prisma.notification = {
    groupBy: async ({ where }) =>
      where.type === "RIFF_COMPLETED"
        ? [{ riffId: "r", _min: { createdAt: new Date("2026-12-10") } }]
        : logs.size
          ? [
              {
                riffId: "r",
                recipientId: recipient.id,
                _count: { _all: logs.size },
              },
            ]
          : [],
    createMany: async ({ data, skipDuplicates }) => {
      assert.equal(skipDuplicates, true);
      for (const row of data) logs.set(row.id, row);
    },
  };
  const { runReadingReminders } = load("@/lib/reading-reminders");
  const run = () =>
    runReadingReminders({ now: new Date("2026-12-21"), dryRun: false });
  await Promise.all([run(), run()]);
  assert.equal(sent.size, 1);
  assert.equal(logs.size, 2);
  assert.equal((await run()).sent, 0);
});

test("rejected digests remain retryable without exposing provider details", async (t) => {
  let attempts = 0;
  const { load, prisma } = fixture({
    resend: {
      Resend: class {
        emails = {
          send: async () => ({
            error:
              attempts++ === 0
                ? { name: "validation_error", message: "Sensitive data" }
                : null,
          }),
        };
      },
    },
  });
  prisma.comment = { findMany: async () => [comment("p")] };
  prisma.user = { findMany: async () => [recipient] };
  const logs = t.mock.method(console, "error", () => {});
  const { runCommentNotifications: run } = load("@/lib/comment-notifications");
  assert.equal((await run({ dryRun: false })).emailsSent, 0);
  assert.equal((await run({ dryRun: false })).emailsSent, 1);
  assert.deepEqual(logs.mock.calls[0].arguments, [
    "[email error] commentNotification:",
    "validation_error",
  ]);
});

function cleanupFixture(remove) {
  const delays = [];
  let pending;
  const calls = [];
  const { prisma, load } = fixture({
    "node:timers/promises": { setTimeout: async (ms) => delays.push(ms) },
    "next/server": {
      after: (cb) => {
        pending = cb;
      },
    },
    "@/lib/supabase": {
      getSupabaseAdmin: () => ({
        storage: {
          from: () => ({
            remove: async (names) => {
              calls.push(names);
              return remove ? remove(calls.length) : { error: null };
            },
          }),
        },
      }),
    },
  });
  const urls = Array.from(
    { length: 102 },
    (_, i) =>
      "https://local.supabase.co/storage/v1/object/public/images/aaaaaaaa-aaaa-aaaa-aaaa-" +
      String(i).padStart(12, "0") +
      ".jpg"
  );
  for (const table of [
    "user",
    "piece",
    "pieceVersion",
    "comment",
    "riff",
    "club",
  ])
    prisma[table] = { findMany: async () => [] };
  const run = async (count) => {
    load("@/lib/delete-unused-images").deleteImagesIfUnused(
      ...urls.slice(0, count)
    );
    await pending();
  };
  return { calls, delays, prisma, run, urls };
}

test("image cleanup keeps a referenced file and batches large removals", async () => {
  const { calls, prisma, run, urls } = cleanupFixture();
  prisma.user.findMany = async () => [{ avatarUrl: urls[0] }];
  await run(102);
  assert.deepEqual(
    calls.map((a) => a.length),
    [49, 50, 2]
  );
  assert.ok(!calls.flat().includes(urls[0].split("/").at(-1)));
});

test("cleanup rechecks references before retrying storage", async () => {
  const { calls, delays, prisma, run, urls } = cleanupFixture((attempt) => ({
    error: attempt === 1 ? new Error("interrupted") : null,
  }));
  prisma.pieceVersion.findMany = async () =>
    calls.length ? [{ content: urls[0] }] : [];
  await run(2);
  assert.deepEqual(delays, [250]);
  assert.deepEqual(calls, [
    urls.slice(0, 2).map((u) => u.split("/").at(-1)),
    [urls[1].split("/").at(-1)],
  ]);
});

test("failed reference checks never remove files or block later batches", async (t) => {
  const logs = [];
  t.mock.method(console, "error", (...args) => logs.push(args));
  const { calls, delays, prisma, run, urls } = cleanupFixture();
  let checks = 0;
  prisma.comment.findMany = async () => {
    if (++checks <= 3) throw new Error(urls[0]);
    return [];
  };
  await run(51);
  assert.deepEqual(delays, [250, 1000]);
  assert.deepEqual(calls, [[urls[50].split("/").at(-1)]]);
  assert.deepEqual(logs, [
    ["Unused image cleanup failed after retries", "error"],
  ]);
});

test("admin writing metrics only query totals and handle an empty week", async () => {
  const { load, prisma } = fixture({
    "next/navigation": { redirect: () => assert.fail("unexpected redirect") },
    "@/lib/auth-utils": {
      getSession: async () => ({ user: { email: "admin@example.org" } }),
    },
    "@/lib/admin-access": { hasAdminAccess: () => true },
    "@/components/admin/AdminDashboard": { default: "dashboard" },
  });
  for (const model of [
    "club",
    "user",
    "comment",
    "riff",
    "notification",
    "clubMember",
    "riffParticipant",
    "pieceRead",
  ]) {
    prisma[model] = { count: () => 0, groupBy: () => [], findMany: () => [] };
  }
  const queries = [];
  prisma.piece = {
    count: () => 0,
    groupBy: () => [],
    aggregate: (args) => {
      queries.push(args);
      return { _sum: { wordCount: null }, _count: { _all: 0 } };
    },
  };
  const week = 7 * 24 * 60 * 60 * 1000;
  const start = Date.now() - week;
  const { props } = await load("@/app/admin/page").default();
  assert.deepEqual(props.weeklyWriting, { pieces: 0, words: 0 });
  assert.equal("recentPieces" in props, false);
  const cutoff = queries[1].where.createdAt.gte;
  assert.ok(cutoff.getTime() >= start && cutoff.getTime() <= Date.now() - week);
  assert.deepEqual(queries[1], {
    where: { createdAt: { gte: cutoff } },
    _sum: { wordCount: true },
    _count: { _all: true },
  });
});

test("comments use the reader's submission gate before accessing a reply", async () => {
  const { load, prisma } = fixture();
  prisma.piece = {
    findUnique: async () => ({ authorId: "other", publishedAt: null }),
  };
  let where;
  prisma.pieceRiff = {
    findFirst: async (args) => {
      where = args.where;
      return null;
    },
  };
  const result = await load("@/app/api/comments/create/route").POST({
    json: async () => ({
      pieceId: "piece",
      riffId: "riff",
      parentId: "parent",
      content: "A reply",
    }),
  });
  assert.equal(result.status, 403);
  assert.deepEqual(where, {
    pieceId: "piece",
    riffId: "riff",
    ...load("@/lib/piece-access").readableSubmissions("writer"),
  });
});

test("unsubscribe tokens verify, reject tampering, and domain-separate signatures", (t) => {
  const { load } = fixture();
  const prev = process.env.EMAIL_UNSUBSCRIBE_SECRET;
  t.after(() => {
    if (prev === undefined) delete process.env.EMAIL_UNSUBSCRIBE_SECRET;
    else process.env.EMAIL_UNSUBSCRIBE_SECRET = prev;
  });
  process.env.EMAIL_UNSUBSCRIBE_SECRET = "fixture-unsub-secret";

  const { createUnsubscribeToken, verifyUnsubscribeToken } = load(
    "@/lib/email-unsubscribe"
  );
  const token = createUnsubscribeToken("Reader@Example.test", "reminders");
  assert.ok(token);
  assert.deepEqual(verifyUnsubscribeToken(token), {
    email: "reader@example.test",
    scope: "reminders",
  });
  assert.equal(verifyUnsubscribeToken(token + "x"), null);
  assert.equal(verifyUnsubscribeToken("invalid"), null);

  // A raw signature without the domain prefix must be rejected.
  const [payload] = token.split(".");
  const rawSig = require("node:crypto")
    .createHmac("sha256", "fixture-unsub-secret")
    .update(payload)
    .digest("base64url");
  assert.equal(verifyUnsubscribeToken(`${payload}.${rawSig}`), null);
});

test("POST /api/email/unsubscribe handles one-click, single-scope undo, and invalid tokens", async (t) => {
  const { load, prisma } = fixture();
  const prev = process.env.EMAIL_UNSUBSCRIBE_SECRET;
  t.after(() => {
    if (prev === undefined) delete process.env.EMAIL_UNSUBSCRIBE_SECRET;
    else process.env.EMAIL_UNSUBSCRIBE_SECRET = prev;
  });
  process.env.EMAIL_UNSUBSCRIBE_SECRET = "fixture-unsub-secret";

  const writes = [];
  prisma.user = {
    updateMany: async (args) => {
      writes.push(args);
      return { count: 1 };
    },
  };

  const { createUnsubscribeToken } = load("@/lib/email-unsubscribe");
  const { POST } = load("@/app/api/email/unsubscribe/route");
  const token = createUnsubscribeToken("reader@example.test", "reminders");

  // RFC 8058 one-click POST from a mail client
  const oneClick = await POST(
    new Request(
      `https://riff.example/api/email/unsubscribe?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      }
    )
  );
  assert.equal(oneClick.status, 200);
  assert.deepEqual(writes[0].data, { emailMarketing: false });

  // Undo restores only reminders (not notifications) when all is omitted/false
  const undo = await POST(
    new Request("https://riff.example/api/email/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, action: "resubscribe", all: false }),
    })
  );
  assert.equal(undo.status, 200);
  assert.deepEqual(writes[1].data, { emailMarketing: true });

  // Tampered token rejected
  const bad = await POST(
    new Request("https://riff.example/api/email/unsubscribe?token=bad.sig", {
      method: "POST",
    })
  );
  assert.equal(bad.status, 400);
});

test("outgoing emails include plain-text fallbacks and per-recipient one-click unsubscribe headers", async (t) => {
  const { load, requests } = fixture();
  const prev = process.env.EMAIL_UNSUBSCRIBE_SECRET;
  t.after(() => {
    if (prev === undefined) delete process.env.EMAIL_UNSUBSCRIBE_SECRET;
    else process.env.EMAIL_UNSUBSCRIBE_SECRET = prev;
  });
  process.env.EMAIL_UNSUBSCRIBE_SECRET = "fixture-unsub-secret";

  const { buildRiffReminderEmail, deliverMany } = load("@/lib/resend");
  const email = buildRiffReminderEmail({
    clubName: "Club",
    riffName: "Volume 1",
    riffUrl: "https://riff.example/clubs/1",
    deadline: new Date(Date.now() + 3 * 86400e3),
    milestone: "halfway",
    draft: {
      url: "https://riff.example/write/1",
      title: "Untitled",
      wordCount: 0,
    },
  });
  // Empty attached draft CTA says Start writing while linking to the draft
  assert.equal(email.preview, "Start writing.");
  assert.ok(email.html.includes("Start writing"));
  assert.ok(email.html.includes("https://riff.example/write/1"));

  await deliverMany([{ to: "reader@example.test", email }], "testReminder");
  assert.equal(requests.length, 1);
  const sent = requests[0].body[0];
  assert.ok(sent.text.includes("Start writing (https://riff.example/write/1)"));
  assert.ok(sent.html.includes("https://riff.example/unsubscribe?token="));
  assert.ok(!sent.html.includes("data-riff-unsub"));
  assert.ok(
    sent.headers["List-Unsubscribe"].startsWith(
      "<https://riff.example/api/email/unsubscribe?token="
    )
  );
  assert.equal(
    sent.headers["List-Unsubscribe-Post"],
    "List-Unsubscribe=One-Click"
  );
});

test("milestonesReached fires day before end-of-day Pacific deadlines without hitting late-evening short riffs early", () => {
  const { load } = fixture();
  const { milestonesReached } = load("@/lib/engagement-reminders");

  // 7-day riff: Mon 5am PT -> next Mon 11:59pm PT
  const created = new Date("2026-12-14T13:00:00Z");
  const deadline = new Date("2026-12-22T07:59:59Z");
  assert.equal(
    milestonesReached(created, deadline, new Date("2026-12-17T13:00:00Z")),
    0
  );
  assert.equal(
    milestonesReached(created, deadline, new Date("2026-12-18T13:00:00Z")),
    1
  );
  // Sunday 5am PT (day before Monday 11:59pm PT deadline) -> Last call!
  assert.equal(
    milestonesReached(created, deadline, new Date("2026-12-20T13:00:00Z")),
    2
  );
  // Monday 5am PT (due today) -> Last call
  assert.equal(
    milestonesReached(created, deadline, new Date("2026-12-21T13:00:00Z")),
    2
  );
  // Past deadline -> 0
  assert.equal(
    milestonesReached(created, deadline, new Date("2026-12-22T13:00:00Z")),
    0
  );

  // 2-day riff created Monday 11pm PT due Wednesday 11:59pm PT:
  // Tuesday 5am PT is only 6 hours old (before halfway) -> must NOT fire Last call
  const lateCreated = new Date("2026-12-15T07:00:00Z");
  const wedDeadline = new Date("2026-12-17T07:59:59Z");
  assert.equal(
    milestonesReached(
      lateCreated,
      wedDeadline,
      new Date("2026-12-15T13:00:00Z")
    ),
    0
  );
  // Wednesday 5am PT (due today) -> fires Last call
  assert.equal(
    milestonesReached(
      lateCreated,
      wedDeadline,
      new Date("2026-12-16T13:00:00Z")
    ),
    2
  );
});

test("comment digest skips conversations the author already replied to in the same window", async () => {
  const { load, prisma, requests } = fixture();
  prisma.comment = {
    findMany: async () => [
      {
        id: "c1",
        pieceId: "p1",
        parentId: null,
        authorId: "reader",
        author: { firstName: "Ada" },
        content: "Great piece",
        createdAt: new Date("2026-12-20T15:00:00Z"),
        piece: { id: "p1", authorId: recipient.id, title: "My writing" },
      },
      {
        id: "c2",
        pieceId: "p1",
        parentId: "c1",
        authorId: recipient.id,
        author: { firstName: "Writer" },
        content: "Thanks!",
        createdAt: new Date("2026-12-20T16:00:00Z"),
        piece: { id: "p1", authorId: recipient.id, title: "My writing" },
      },
    ],
  };
  prisma.user = { findMany: async () => [recipient] };

  const { runCommentNotifications } = load("@/lib/comment-notifications");
  const res = await runCommentNotifications({
    dryRun: false,
    now: new Date("2026-12-21T13:05:00Z"),
  });
  assert.equal(res.emailsSent, 0);
  assert.equal(requests.length, 0);
});

test("decideLifecycleAction enforces Day 4 window, draft nudges, 2-nudge dormant cap, and cooldowns", () => {
  const { load } = fixture();
  const { decideLifecycleAction } = load("@/lib/lifecycle-emails");
  const now = new Date("2026-12-22T13:00:00Z");
  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

  const base = {
    id: "u1",
    email: "u1@example.test",
    firstName: "Rivy",
    createdAt: daysAgo(5),
    lastActiveAt: daysAgo(5),
    pieceCount: 0,
    clubCount: 0,
    riffParticipationCount: 0,
    hasActiveRiff: false,
    latestStandaloneDraft: null,
    lastRecentNotificationAt: null,
    hasReceivedNewUserStalled: false,
    nudgedDraftIds: new Set(),
    dormantCheckInDates: [],
  };

  // Day 5 brand-new user with 0 pieces/clubs -> new_user_stalled
  assert.deepEqual(decideLifecycleAction(base, now), {
    kind: "new_user_stalled",
  });

  // Older pre-existing account (20d old) must NOT get "saw you just joined"
  assert.equal(
    decideLifecycleAction(
      { ...base, createdAt: daysAgo(20), lastActiveAt: daysAgo(20) },
      now
    ).kind,
    "skip"
  );

  // Recent notification within 7d blocks lifecycle sends
  assert.equal(
    decideLifecycleAction(
      { ...base, lastRecentNotificationAt: daysAgo(3) },
      now
    ).kind,
    "skip"
  );

  // Standalone draft (>= 20 words, quiet 10d) -> draft_nudge once
  const draft = {
    id: "d1",
    title: "Big Sur",
    wordCount: 150,
    updatedAt: daysAgo(10),
  };
  assert.equal(
    decideLifecycleAction(
      {
        ...base,
        createdAt: daysAgo(12),
        lastActiveAt: daysAgo(10),
        pieceCount: 1,
        latestStandaloneDraft: draft,
      },
      now
    ).kind,
    "draft_nudge"
  );

  // Dormant 25d -> nudge 1; 10d after nudge 1 -> skip; 31d after nudge 1 -> nudge 2; after 2 -> skip
  const dormant = {
    ...base,
    createdAt: daysAgo(90),
    lastActiveAt: daysAgo(60),
    hasReceivedNewUserStalled: true,
  };
  assert.deepEqual(decideLifecycleAction(dormant, now), {
    kind: "dormant_checkin",
    nudgeNumber: 1,
  });
  assert.equal(
    decideLifecycleAction(
      { ...dormant, dormantCheckInDates: [daysAgo(10)] },
      now
    ).kind,
    "skip"
  );
  assert.deepEqual(
    decideLifecycleAction(
      { ...dormant, dormantCheckInDates: [daysAgo(31)] },
      now
    ),
    { kind: "dormant_checkin", nudgeNumber: 2 }
  );
  assert.equal(
    decideLifecycleAction(
      { ...dormant, dormantCheckInDates: [daysAgo(31), daysAgo(58)] },
      now
    ).kind,
    "skip"
  );
  // Returning resets the dormant stretch
  assert.deepEqual(
    decideLifecycleAction(
      {
        ...dormant,
        lastActiveAt: daysAgo(25),
        dormantCheckInDates: [daysAgo(40), daysAgo(75)],
      },
      now
    ),
    { kind: "dormant_checkin", nudgeNumber: 1 }
  );
});

test("lifecycle emails stay off unless LIFECYCLE_EMAILS_ENABLED=true, respect start/cap, and use idempotency keys", async (t) => {
  const { load, prisma, sent, requests } = fixture();
  const prevEnabled = process.env.LIFECYCLE_EMAILS_ENABLED;
  const prevStart = process.env.LIFECYCLE_EMAILS_START;
  const prevMax = process.env.LIFECYCLE_EMAILS_MAX_PER_RUN;
  t.after(() => {
    if (prevEnabled === undefined) delete process.env.LIFECYCLE_EMAILS_ENABLED;
    else process.env.LIFECYCLE_EMAILS_ENABLED = prevEnabled;
    if (prevStart === undefined) delete process.env.LIFECYCLE_EMAILS_START;
    else process.env.LIFECYCLE_EMAILS_START = prevStart;
    if (prevMax === undefined) delete process.env.LIFECYCLE_EMAILS_MAX_PER_RUN;
    else process.env.LIFECYCLE_EMAILS_MAX_PER_RUN = prevMax;
  });

  const now = new Date("2026-12-22T13:00:00Z");
  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const mockUsers = [
    {
      id: "old-backlog",
      email: "old@reader.mail",
      firstName: "Old",
      name: "Old User",
      createdAt: daysAgo(120),
      emailVerified: daysAgo(120),
      _count: { pieces: 0, clubMemberships: 0, riffParticipations: 0 },
    },
    {
      id: "test-acct",
      email: "dummy@example.test",
      firstName: "Test",
      name: "Test Account",
      createdAt: daysAgo(5),
      emailVerified: daysAgo(5),
      _count: { pieces: 0, clubMemberships: 0, riffParticipations: 0 },
    },
    {
      id: "new-1",
      email: "n1@reader.mail",
      firstName: "New1",
      name: "New One",
      createdAt: daysAgo(5),
      emailVerified: daysAgo(5),
      _count: { pieces: 0, clubMemberships: 0, riffParticipations: 0 },
    },
    {
      id: "new-2",
      email: "n2@reader.mail",
      firstName: "New2",
      name: "New Two",
      createdAt: daysAgo(6),
      emailVerified: daysAgo(6),
      _count: { pieces: 0, clubMemberships: 0, riffParticipations: 0 },
    },
  ];

  prisma.user = { findMany: async () => mockUsers };
  prisma.piece = {
    findMany: async () => [],
    groupBy: async () => [],
  };
  prisma.pieceRead = { groupBy: async () => [] };
  prisma.comment = { groupBy: async () => [] };
  prisma.clubMember = {
    findMany: async () => [],
    groupBy: async () => [],
  };
  prisma.riffParticipant = {
    findMany: async () => [],
    groupBy: async () => [],
  };
  prisma.notification = {
    findMany: async () => [],
    groupBy: async () => [],
    createMany: async () => ({ count: 1 }),
  };

  const { runLifecycleEmails, isTeamOrTestEmail } = load(
    "@/lib/lifecycle-emails"
  );
  const { getFounderReplyTo } = load("@/lib/resend");

  // No personal email hardcoded when EMAIL_REPLY_TO is unset
  const prevReplyTo = process.env.EMAIL_REPLY_TO;
  t.after(() => {
    if (prevReplyTo === undefined) delete process.env.EMAIL_REPLY_TO;
    else process.env.EMAIL_REPLY_TO = prevReplyTo;
  });
  delete process.env.EMAIL_REPLY_TO;
  assert.equal(getFounderReplyTo(), undefined);

  // Team, plus-tag team aliases, and test domains are excluded
  assert.equal(isTeamOrTestEmail("dummy@example.test"), true);
  assert.equal(isTeamOrTestEmail("kyle.cabigon@gmail.com"), true);
  assert.equal(isTeamOrTestEmail("kyle.cabigon+staging@gmail.com"), true);
  assert.equal(isTeamOrTestEmail("n1@reader.mail"), false);

  // 1. Default OFF: live run sends zero emails
  delete process.env.LIFECYCLE_EMAILS_ENABLED;
  const offRes = await runLifecycleEmails({ dryRun: false, now });
  assert.equal(offRes.enabled, false);
  assert.equal(offRes.sent, 0);
  assert.equal(requests.length, 0);

  // 2. Enabled with start date + cap of 1: excludes old-backlog, sends only 1 (newest)
  process.env.LIFECYCLE_EMAILS_ENABLED = "true";
  process.env.LIFECYCLE_EMAILS_START = "2026-12-10";
  process.env.LIFECYCLE_EMAILS_MAX_PER_RUN = "1";
  const firstRun = await runLifecycleEmails({ dryRun: false, now });
  assert.equal(firstRun.enabled, true);
  assert.equal(firstRun.sent, 1);
  assert.equal(firstRun.capped, 1);
  assert.equal(sent.size, 1);
  assert.ok(requests[0].key.startsWith("lifecycle/"));

  // 3. Replaying the same run without DB log written keeps the exact same
  // idempotency key so Resend deduplicates it (sent.size stays 1)
  await runLifecycleEmails({ dryRun: false, now });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].key, requests[0].key);
  assert.equal(sent.size, 1);
});

test("admin broadcast guards non-admins, stale confirm counts, and retry duplicates", async () => {
  const { load, prisma, requests } = fixture({
    "@/lib/auth-utils": {
      requireAuth: async () => ({
        id: "user1",
        email: "outsider@example.test",
        firstName: "Out",
        name: "Out Sider",
      }),
    },
    "@/lib/admin-access": { hasAdminAccess: (e) => e === "admin@example.org" },
  });
  const { resolveBroadcastCtaUrl } = load("@/lib/admin-broadcast");
  assert.deepEqual(resolveBroadcastCtaUrl("/home"), {
    url: "https://riff.example/home",
  });
  assert.ok(resolveBroadcastCtaUrl("javascript:alert(1)").error);

  // Non-admin blocked
  const { POST } = load("@/app/api/admin/broadcast/route");
  const forbidden = await POST(
    new Request("https://riff.example/api/admin/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "preview",
        segment: "all",
        subject: "Hi",
        body: "Hello",
      }),
    })
  );
  assert.equal(forbidden.status, 403);

  const adminFix = fixture({
    "@/lib/auth-utils": {
      requireAuth: async () => ({
        id: "admin1",
        email: "admin@example.org",
        firstName: "Chris",
        name: "Chris",
      }),
    },
    "@/lib/admin-access": { hasAdminAccess: (e) => e === "admin@example.org" },
  });
  adminFix.prisma.user = {
    findMany: async () => [
      {
        id: "u1",
        email: "u1@example.test",
        firstName: "Rivy",
        lastName: null,
        name: "Rivy",
        emailVerified: null,
      },
    ],
  };
  adminFix.prisma.notification = { createMany: async () => ({ count: 1 }) };
  const adminPost = adminFix.load("@/app/api/admin/broadcast/route").POST;

  // Missing confirm -> 400
  const unconfirmed = await adminPost(
    new Request("https://riff.example/api/admin/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "send",
        segment: "all",
        subject: "Hi",
        body: "Hello",
      }),
    })
  );
  assert.equal(unconfirmed.status, 400);

  // Stale expectedCount -> 409 Conflict with zero emails sent
  const stale = await adminPost(
    new Request("https://riff.example/api/admin/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "send",
        segment: "all",
        subject: "Hi",
        body: "Hello",
        confirm: true,
        broadcastId: "bc-test-12345678",
        expectedCount: 5,
      }),
    })
  );
  assert.equal(stale.status, 409);
  assert.equal(adminFix.requests.length, 0);

  // Valid send + simulated page-reload retry (no client state) -> identical
  // server-derived per-recipient key, 1 unique delivery
  const sendReq = () =>
    adminPost(
      new Request("https://riff.example/api/admin/broadcast", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "send",
          segment: "all",
          subject: "Hi",
          body: "Hello",
          confirm: true,
          expectedCount: 1,
        }),
      })
    );
  assert.equal((await sendReq()).status, 200);
  assert.equal((await sendReq()).status, 200);
  assert.equal(adminFix.requests.length, 2);
  assert.ok(adminFix.requests[0].key.startsWith("broadcast/"));
  assert.equal(adminFix.requests[1].key, adminFix.requests[0].key);
  assert.equal(adminFix.sent.size, 1);
  assert.equal(requests.length, 0);
  assert.ok(prisma);
});
