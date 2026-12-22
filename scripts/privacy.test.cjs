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
    const file = path.resolve(__dirname, "../src", name.slice(2) + ".ts");
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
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
  assert.deepEqual(calls, [true, true, true]);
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

test("image cleanup keeps a referenced file and batches large removals", async () => {
  let pending;
  const calls = [];
  const { prisma, load } = fixture({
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
              return { error: null };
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
  prisma.user.findMany = async () => [{ avatarUrl: urls[0] }];
  load("@/lib/delete-unused-images").deleteImagesIfUnused(...urls);
  await pending();
  assert.deepEqual(
    calls.map((a) => a.length),
    [50, 50, 1]
  );
  assert.ok(!calls.flat().includes(urls[0].split("/").at(-1)));
});
