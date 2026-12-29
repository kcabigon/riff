// Everything on /explore that is words or pictures. It is sample content: the
// covers are Jarric's own, the friends are the founders, and the essay lines
// and comments are written for this page.

export type PathId = "piece" | "riff" | "club";

export interface PathInfo {
  id: PathId;
  /** What someone who wants this would say */
  intention: string;
  /** What Riff calls it */
  name: string;
  /** Short label for the bar */
  tab: string;
  cta: string;
  accent: string;
  covers: string[];
}

const cover = (name: string) => `/images/explore/${name}.webp`;

export const CLUB_BANNER = cover("write-club-banner");

export const COVERS = {
  baseball: cover("baseball-love-letter"),
  baseball2: cover("baseball-love-letter-2"),
  mess: cover("mess-and-noise"),
  corporate: cover("corporate-nonconformity"),
  flowers: cover("dead-flowers"),
  magic: cover("pure-magic"),
  turnstile: cover("turnstile"),
  christmas: cover("christmas-fairytale"),
  friends: cover("abundance-of-friends"),
  baja: cover("baja"),
  ride: cover("hell-of-a-ride"),
  surf: cover("surf-bender"),
};

export const PATHS: PathInfo[] = [
  {
    id: "piece",
    intention: "I kinda want to write something.",
    name: "Share a piece",
    tab: "Piece",
    cta: "Start writing",
    accent: "#01EFFC",
    covers: [COVERS.baseball],
  },
  {
    id: "riff",
    intention: "I want my friends to write too.",
    name: "Start a riff",
    tab: "Riff",
    cta: "Start a riff",
    accent: "#00FF66",
    covers: [
      COVERS.mess,
      COVERS.flowers,
      COVERS.baseball,
      COVERS.corporate,
      COVERS.magic,
    ],
  },
  {
    id: "club",
    intention: "We should do this all the time.",
    name: "Start a write club",
    tab: "Club",
    cta: "Start a club",
    accent: "#EECF01",
    covers: [
      COVERS.surf,
      COVERS.christmas,
      COVERS.friends,
      COVERS.turnstile,
      COVERS.baseball,
      COVERS.baja,
      COVERS.magic,
      COVERS.ride,
      COVERS.mess,
      COVERS.corporate,
      COVERS.baseball2,
      COVERS.flowers,
    ],
  },
];

export const pathInfo = (id: PathId) => PATHS.find((p) => p.id === id)!;

export function isPathId(value: string | null): value is PathId {
  return PATHS.some((p) => p.id === value);
}

export interface Friend {
  id: string;
  name: string;
  avatarUrl: string | null;
}

const avatar = (file: string) => `/images/about/founderAvatars/${file}`;

export const FRIENDS = {
  jarric: {
    id: "jarric",
    name: "Jarric",
    avatarUrl: avatar("jarric-avatar.png"),
  },
  chris: {
    id: "chris",
    name: "Chris",
    avatarUrl: avatar("chris-avatar.jpeg"),
  },
  kyle: { id: "kyle", name: "Kyle", avatarUrl: avatar("kyle-avatar.jpg") },
  derek: {
    id: "derek",
    name: "Derek",
    avatarUrl: avatar("derek-avatar.png"),
  },
  kyla: { id: "kyla", name: "Kyla", avatarUrl: avatar("kyla-avatar.jpg") },
} satisfies Record<string, Friend>;

// ── Share a piece ──────────────────────────────────────────────────────────

export const ESSAY = {
  title: "Baseball Love Letter",
  // Jarric's own passage, split so three lines can be highlighted; `comment`
  // points at COMMENTS
  parts: [
    {
      text: "Baseball is just a game.",
      comment: 0,
    },
    {
      text: " It doesn’t mean anything, and simultaneously means everything. It’s my childhood. It’s my Dad. It’s how frustrated he’d get when I’d be scared of the ball, and ",
    },
    {
      text: "how fired up he would get when I’d take a ball off the chest.",
      comment: 1,
    },
    {
      text: " It’s him making me cry, and me making him proud. It’s the years we spent together, and ",
    },
    { text: "the games he never missed.", comment: 2 },
    {
      text: " It’s how he showed us that he cared, that he would always be there for us. It’s how he taught us to care, to work hard, to be better, to win and to fail and to have fun.",
    },
  ] as { text: string; comment?: number }[],
};

export const COMMENTS: { friend: Friend; text: string }[] = [
  { friend: FRIENDS.chris, text: "this is a lie and you know it" },
  { friend: FRIENDS.derek, text: "ball off the chest is a love language" },
  { friend: FRIENDS.kyla, text: "ok calling my dad" },
];

// ── Start a riff ───────────────────────────────────────────────────────────

export interface RiffWriter {
  friend: Friend;
  title: string;
  words: number;
  cover: string;
}

export const RIFF_WRITERS: RiffWriter[] = [
  {
    friend: FRIENDS.jarric,
    title: "Baseball Love Letter",
    words: 640,
    cover: COVERS.baseball,
  },
  {
    friend: FRIENDS.chris,
    title: "Mess & Noise",
    words: 410,
    cover: COVERS.mess,
  },
  {
    friend: FRIENDS.kyla,
    title: "Dead Flowers",
    words: 280,
    cover: COVERS.flowers,
  },
  {
    friend: FRIENDS.derek,
    title: "Pure Magic",
    words: 12,
    cover: COVERS.magic,
  },
  {
    friend: FRIENDS.kyle,
    title: "The Art of Corporate Nonconformity",
    words: 90,
    cover: COVERS.corporate,
  },
];

/** After the reveal: a thread on each of three pieces */
export const RIFF_THREADS: Record<string, { friend: Friend; text: string }[]> =
  {
    you: [
      { friend: FRIENDS.chris, text: "FIRST??" },
      { friend: FRIENDS.kyla, text: "when did you get funny" },
      { friend: FRIENDS.derek, text: "framing this" },
    ],
    chris: [
      { friend: FRIENDS.kyle, text: "you never told us this" },
      { friend: FRIENDS.kyla, text: "chris. CHRIS." },
      { friend: FRIENDS.jarric, text: "reading it again" },
    ],
    derek: [
      { friend: FRIENDS.kyla, text: "you had TWELVE words" },
      { friend: FRIENDS.chris, text: "on THURSDAY" },
      { friend: FRIENDS.derek, text: "pressure makes diamonds" },
    ],
  };

/** What a friend says when you tap their locked draft */
export const PEEK_REPLIES: Record<string, string> = {
  jarric: "nice try",
  chris: "eyes on your own page",
  kyla: "absolutely not",
  derek: "there’s nothing here. literally",
  kyle: "friday. you can wait",
};

// ── Start a write club ─────────────────────────────────────────────────────

// Examples to flip through, ours first
export const CLUB_NAMES = [
  "Write Club",
  "Dead Poets Society",
  "The Beats",
  "I Hate Writing",
];

export const FIRST_RIFF_COVERS = [
  COVERS.baseball,
  COVERS.mess,
  COVERS.flowers,
  COVERS.corporate,
  COVERS.magic,
];

export const RHYTHMS = [
  { label: "Weekly", riffs: 52, note: "Bold. We respect it." },
  { label: "Monthly", riffs: 12, note: "The sweet spot." },
  { label: "Quarterly", riffs: 4, note: "Four good excuses a year." },
];

export const WALL_COLUMNS: string[][] = [
  [COVERS.surf, COVERS.friends, COVERS.baseball, COVERS.magic],
  [COVERS.turnstile, COVERS.flowers, COVERS.christmas, COVERS.mess],
  [COVERS.corporate, COVERS.baja, COVERS.ride, COVERS.baseball2],
  [COVERS.christmas, COVERS.magic, COVERS.surf, COVERS.turnstile],
  [COVERS.ride, COVERS.mess, COVERS.friends, COVERS.corporate],
];
