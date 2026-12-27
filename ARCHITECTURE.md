# Riff — Architecture & Project Reference

**Last Updated**: December 13, 2026

This file is the single source of truth for project context. The `/letsriff` slash command reads this automatically at the start of each session. For the design system, shared component catalog, and UI patterns, see `DESIGN-SYSTEM.md`.

---

## What is Riff?

A private essay-sharing platform for creative communities. People write together in **riffs** (writing prompts with deadlines) — either inside a **club** (a standing group) or as an **open riff** with no club, joined by link. Pieces stay locked until the host reveals the riff, then everyone reads and comments. Writers can also **publish** pieces outside any riff and share them with **friends**.

**Tech Stack**: Next.js 16 (React 19, Turbopack) · TypeScript · Prisma 6 · PostgreSQL (Supabase) · Tiptap · Tailwind CSS · NextAuth.js · Resend · GSAP

---

## Current State (November 30, 2026)

### What's Working

**Home & navigation**

- `/home` shows the welcome guide to empty accounts until they close it (the X in its corner). `?view=guide` reopens the guide and `?view=feed` opens the feed directly. The guide is called **Get started** everywhere it's named: a headline and three ways to begin (write, start a riff, start a club), nothing else. Starting a draft from the guide or its Create menu returns the writer to their updated feed on Back.
- **Getting people to write is Home's first job.** The Drafts section is always there: with no draft it shows a Start writing card, for every writer. For a writer who hasn't been in a riff through its reveal yet, feed order is Get started (dismissible), Wrapped, Friends, Drafts, Clubs, Current Riffs, Pieces, so the draft (even a blank one) sits straight after Friends, ahead of the invitations to start a club or a riff, and is on screen on a phone without scrolling (except while a Wrapped banner sits above it in December). After a first reveal, riffs to read and write for come first: Wrapped, Friends, Unread Riffs, Current Riffs, Drafts, Pieces, Past Riffs. Friends always offers an invite: through a piece for writers who have a revealed one, otherwise a prompt to start a riff or club (a bare sign-up link would not connect the two people). Until a writer has been in a riff through its reveal, empty Clubs and Current Riffs sections show a dashed placeholder card with a starter action; after that those empty sections are left out. Clubs is only ever that placeholder: people with clubs reach them from My Clubs in the nav bar. Wrapped, Unread Riffs, Pieces, and Past Riffs appear with content. The guide banner graduates off Home once a writer joins a club, enters a riff, or finishes a piece; after that nothing links to the guide (the avatar menu links to **Explore** instead), though `/home?view=guide` still opens it. Home remembers the writer’s guide preferences in browser cookies.
- Home is one centred column at every width (680px sections; "View all" on Drafts, Pieces and Past Riffs widens that section to 1000px). A two-column desktop layout with a friends activity rail shipped to develop in December 2026 and was taken out again before release: without enough activity to show, the side column had nothing worth the space. If side columns come back, Friends and Drafts stay top centre, as on phones, and the sides are for other things
- **The nav bar's contents keep to one centred 1000px width on every page** (the black bar itself still runs edge to edge), so the logo and avatar don't move between pages or drift to the corners of a wide screen. Each page sets its own content width below it (Home's column is 680px, centred), so the nav's edges don't line up with any one page
- Global Create dropdown (New draft / New riff / New club), redesigned navbar, empty state for new users
- Skeleton loading screens (`loading.tsx` + `shared/Skeleton`) on Home, club, riff, read, write, profile and account pages; cards show a pressed state the moment they're tapped (`useTapFeedback`), and on desktop a card's page starts loading on hover
- **Creating a riff or club** opens a full-screen, multi-step overlay (`CreateRiffOverlay`, `CreateClubOverlay`, built on `HeroCardOverlay`). It's opened from the Create menu, the club switcher and the Home empty state, and `useCreationOverlay` sends you to the new riff or club when it's done. Riff creation offers one **Quick start** prompt (`TemplatePicker` + `src/lib/riff-quick-start.ts`): deliberately a single open-ended prompt, not a menu of topics, because topics put riffs in a box
- The navbar and its menus (`NavBar`, `CreateDropdown`, `ClubDropdown`, `AvatarDropdown`) live in `src/components/clubs/` for historical reasons, but they're app-wide
- **Explore** (`/explore`, public; `?path=piece|riff|club` opens on one): for people who don't know which way to start. They pick what sounds like them and scroll through how it goes, from first action to end result, with something to do in each (react, try to peek at a draft and press Reveal, flip through club names and pick a rhythm). Linked from the avatar menu and the Get started guide. All of it is sample content in `src/components/explore/content.ts`; nothing is read from or saved to the database except the viewer's own name and photo. Its buttons open the real creation flows, or sign-in for guests
- Landing page (detects logged-in users), About page (founder's note with fake comment highlights), Terms page

**Clubs**

- Club page with grid/slot progress cards, unified desktop/mobile header. Sections run Current Riff → Current Read → Past Riffs; riff titles link to the riff page with a Riff mark; hosts/co-hosts edit the current riff's prompt in place
- Join by link (`/clubs/[id]/join`), leave club, delete club (typed confirmation)
- Host roles: assign / re-assign / remove co-host, transfer host (emails both parties)
- **Club schedules (cadence)**: Weekly, Bi-weekly, Monthly, Bi-monthly or Quarterly, plus Pause and Freestyle (stored as `MANUAL`: the host starts and reveals riffs by hand; the schema default, so older clubs kept working as before). Defined in `src/lib/cadence.ts`, stored on `Club.cadence`, picked at creation and changed in `CadenceSettingsModal` (shown under the club name by `ClubCadenceLine`). Moving a club from Freestyle or Pause onto a schedule opens its first riff right away (`openRiffIfDue`); after that the daily cadence sweep runs it
- Account deletion blocked for hosts with active club members

**Riffs**

- Lifecycle: DRAFT → ACTIVE → REVEALED → COMPLETED (reveal celebration)
- Reveal: clubs on any cadence but Freestyle reveal automatically at the deadline (Paused included), so hosts get no Reveal button. Freestyle hosts and open-riff hosts get it after the deadline, or before it once everyone has submitted (every club member for club riffs). "Reveal now" in the 3-dot menu reveals any time there's a submission. The reveal modal groups the club into Submitted / Still writing / Haven't started
- **Open (clubless) riffs** — created with no club, joined via invite link (`/riffs/[id]/join`)
- Riff page is one scrolling activity view: progress cards (locked until reveal), activity/comment feed, Read-by strip with progress rings. In the feed, every reaction on one passage shares a single card (`toFeedItems` in `ActivityFeed`), placed where the newest of them would sit; reactions take no replies there either (the comment create route refuses them, and a reaction that already has replies stays its own card and can't be taken back)
- Mandatory deadlines with a live countdown (days, then hours and minutes in the last 24 hours; auto-reveal clubs count to the sweep run — see Crons & Email); editing a riff never silently moves the deadline
- Unified draft experience across riff + club pages (new draft vs attach existing draft)

**Writing & publishing**

- Write page: white canvas, floating/bubble toolbar, subtitle, keyboard-aware mobile toolbar, font picker
- Autosave (content, title, subtitle, cover), HEIC support, resizable images, YouTube/Spotify embeds, paste-to-insert
- Images are resized and compressed in the browser before upload (`compress-image.ts`): longest side 2000px for piece images and covers, 2400px for club banners, 512px for avatars; JPEG at 0.85, PNGs stay PNG, GIFs untouched. Originals up to 25MB are accepted; the compressed file must be under 10MB
- Images are deleted from storage once nothing links to them (`delete-unused-images.ts`) — see Images under Multi-Developer Notes
- Submit to a riff ("Cover + Submit"), or **publish riff-less** with an editable publish date ("Finish")

**Reading & comments**

- Read page (Tiptap read-only), reading metadata ("X min read • date"), prev/next piece navigation
- Text-selection-anchored comments with sidebar, popover, mobile compose modal, reply threads; comments stay anchored after edits
- **Emoji reactions** — five one-tap reactions (✨✍️ craft, ❤️ felt, 💯 resonance, 😮 surprise, 😂 humor) that sit where Post goes while the comment box is empty. A reaction is a regular comment whose text is the emoji (no schema change), so it counts, notifies and re-anchors like any comment. In riff mode each reacted passage gets a small sticker of its emoji at the end of its highlight; selecting the passage shows who reacted (first names, you first) in the margin or the mobile comment modal, where you tap to add yours or take it back. Reactions save in the background (`useCommentReactions`), take no replies, and each emotion has its own motion (`reactions.css`)
- Public read-only links (`/p/[pieceId]`)
- **Riff in motion (Beta)** — bespoke immersive WebGL/Web Audio reader, gated to one piece (see Experiments)

**Friends & sharing**

- Friends = clubmates, riffmates, or anyone who joined one of your pieces (see Access Model)
- Share modal: access level, copy/open public link, **Send** a piece to specific friends by email
- Invite friends through a piece (`/pieces/[id]/join`). The magic link lands on `/pieces/[id]/accept`, which becomes friends and opens the piece (through the name page first for new people), so nobody taps Let's riff twice

**Profile & account**

- Profile page: hero with avatar, bio, stats; piece grid; three-dot "Edit info"
- Account page (`/account`): edit profile + avatar crop, bio, email preferences (notifications + marketing), docx/zip export, delete account

**Notifications & email**

- In-app bell + panel (polls every 30s, click-through routing)
- Emails (all in `src/lib/resend.ts`, each built by a `build…Email`; anything sent to more than one person goes through `deliverMany()`, Resend's batch API, and one-person emails keep a `send…Email`): sign-in, welcome, new riff, riff revealed, deadline changed, grace week, club paused, piece submitted, riff reminder (halfway + last call, one template), reading reminders (5 and 10 days after a reveal, to every member with pieces left to read, listing them), member joined, open-riff participant joined (creator only), co-host assigned, host transferred, piece shared (opens like the piece — cover, title, first ~600 chars), piece invite accepted (author only, new friendships only; email only — no bell notification yet), daily comment digest
- **Email preview** (`/dev/emails`, dev only): every email and its variants rendered from sample data, with subject and preview line — nothing is sent. Sample data lives in `src/app/dev/emails/fixtures.ts`; add a fixture when you add an email
- Email dates are formatted in Pacific time; all text people typed is HTML-escaped by the shared email frame
- Sends retry when Resend rate-limits them (the daily jobs run side by side). The reminder jobs log only the emails that actually went out

**Riff magazine**

- A revealed riff as a magazine issue at `/riffs/[id]/magazine` (same audience as the riff page; redirects to the riff until it's revealed). **Team only for now:** the "Read as magazine" button on a revealed riff shows only for the team (`hasAdminAccess`, the same list as the admin dashboard) while it's being tested on real riffs; the address itself works for anyone who can see the riff
- `MagazineIssue`: a full-screen cover (club name as masthead, sized to fit its longest word, set on a block of color that changes each volume; no photo, piece covers are kept for their own articles), a contents page, then every piece in submission order as a feature article, and a colophon. A piece with a cover opens on a full-width photo; one without opens on a block of its accent color. The writing is rendered with the read page's extensions and laid out by `magazine.css`: a reading column with photos running wider, a drop cap, and the writer's quotes as pull quotes
- **Phones and tablets scroll; computers get a book** (`(min-width: 1024px) and (pointer: fine)`, `book/MagazineBook`). Two tall facing pages on a dark surface, always laid out at one size and scaled as a whole to fit the window (so a smaller window never re-sets the text into narrower columns): the cover alone (type on a block of color), a contents and prompt spread, then each piece (opener on a left-hand page: its cover photo full-page, facing a headline page where the text starts, or a color page with the title when it has no cover), then the colophon. A piece that ends on a left-hand page is followed by a color page carrying a pull quote from it (or a look ahead to the next piece). Turns on arrow keys, the edge arrows, a wheel or trackpad swipe; the turn is a 3D rotation of copies of the pages. "Pages" opens a strip of every spread in miniature; the reader's place is remembered in the browser (`localStorage`, by page)
- **The page-maker** (`book/paginate.ts`) deals each piece's text onto those pages, two columns to a page. It copies the blocks the read-only editor rendered and measures them in a hidden column. Its layout rules are listed at the top of the file: one line grid for everything, indents instead of paragraph gaps, paragraphs and list items break across columns but never under two lines or mid-word, subheads stay with their text, landscape photos and short pull quotes run across both columns as a band where they fall (the text above balanced into two level columns), a photo that doesn't fit opens the next column, a piece's first large portrait photo gets a page to itself, and a piece's last page is balanced. Every block carries where its text starts in the piece (`data-mb-at`)
- **Reusable parts**: `book/parts.tsx` (title, byline, headline, columns), `book/layOutPiece.ts` (sets one piece at any page size with the page-maker) and `book/imageSizes.ts` hold what isn't about the book on screen, so another format can set pieces the same way. `MagazineBook` uses them
- **Finishing touches in the book**: the cover shows alone in the middle of the screen, like a closed magazine, and slides open with the first page turn (`--mb-shift`). Under the riff's title it shows who wrote the issue (profile photos and names), not the pieces, which are on the next page. The contents list shows each piece's page number, title, writer and read time (no pictures), and a row floods with that piece's color on hover. A short all-bold or all-capitals line ("INTRO", "Prologue") is a label, set like a subhead, so the drop cap lands on the first real paragraph; where a piece opens, short italic and plain lines count too and up to four can be stacked (a title, then "Part 1: Scarcity"). The opening follows the phone magazine's rule (`read/leadParagraph.ts`). In a piece set in one wide column, a portrait or square photo or a Spotify player sits at the side with the text beside and then beneath it; Spotify players use the compact size everywhere in the book. When a one-column piece (a poem, say) would end with a few lines alone on a last page, its type is scaled down a step at a time (to 82% at most) until they fit on the page before. Magazine touches: one word of each title (the longest) sits on Riff's brush-stroke highlight in the piece's color; the opening paragraph keeps its three-line first letter and has its first line in small bold capitals; the page footer carries a square of the piece's color with the title and writer; a Spotify player at the side sits on the left, a photo on the right; the contents shows a piece's summary line when it has one
- **Comments in the book** use the read page's engine: one `PieceReader` per piece with `renderWriting`, which hands the highlights to `book/BookComments` in place of the read-only editor. `BookComments` draws them as `<mark>`s on the piece's pages and reads selections back, using `data-mb-at` so positions mean the same as on the read page (a comment made in either shows on the same words in the other). Read/Comment switch in the bar; threads and the composer show in the pop-ups
- Its own editorial look on purpose: Riff's fonts and palette, but white space and full-bleed photos instead of borders and hard shadows
- Commenting works as on the read page: the bar's Read / Comment switch covers the whole issue, and each article renders the shared `PieceReader` (highlights, reactions, the comment margin on wide screens, pop-ups on phones, replies, mentions). In Comment mode on wide screens photos keep to the text column to make room for the margin, and the page holds its scroll position through the switch. Staying at the end of a piece for 1.5 seconds marks it read (never your own).

**Zine creator** (`/zine`)

- Turns pieces into a print-ready PDF for MagCloud's Magazine format. Open to anyone signed in, but nothing links to it yet. Computers only
- Pick one source, then the pieces: your own finished writing (handed in to a riff or published, no drafts), a revealed riff you host (you started it, or host or co-host its club), or a club you host or co-host, unless it was deleted (starts with each writer's newest piece). A zine needs at least 3 (`MIN_PIECES`), so the first screen leaves out anything with fewer. `src/lib/zine.ts` holds these rules, and both the page and `POST /api/zine/pieces` go through them
- **The magazine's own page-maker lays it out**, at print size: `zine/ZinePages` uses `book/layOutPiece.ts`, `paginate.ts`, `classify.ts` and `book/parts.tsx`, all shared with `MagazineBook`. A change to those changes both. `zine/prepareSource.ts` readies a piece first: photos get their chosen placement (`data-mb-place`, paginate.ts rule 18), and videos and songs are left out. No comments
- **The first screen** (`zine/ZineStart`, `start.css`) has three things to do, each a section: **Your drafts** (the last one worked on first), **Create a new zine** (one live cover for everything there is to make one from, `getZineShelf`: your clubs, your riffs, then your writing, the most recent of each first) and **Past zines**. Four covers show until "View all", and a section with nothing in it is left out. A source is never used up: choosing it always starts another zine, which becomes a draft once pieces are picked or laid out. The menu on a draft or past zine copies it (same pieces and design, as a new draft, called "copy" until its cover's words change), marks it finished or moves it back, or deletes it. Nothing about a finished zine is locked: it's made from the pieces as they are now, like any other. New covers have photos on them unless there are none to use, and a section never starts with a collage, scrapbook or Riff design. A new cover's link carries its look (`?look=two-ink.3`: a design and a number that varies its color, photo and arrangement, `firstCover` in `covers.ts`), so the zine opens with the cover that was clicked. The top of the page has one button: "Keep going" opens the last draft worked on (`savedAt`), which is the big cover next to it; without a draft it's "Get started", which opens the only zine there is to make, or "Choose one below", which scrolls to the create section when there are several. "How it works" comes first until there's a draft or past zine, then last. Someone with nothing to print sees sample covers with their name. Phones can look but not make one
- **Finishing one**: after the print window closes, `ExportModal` asks if the zine is done (the browser doesn't say whether a PDF was saved), and yes moves it to the past zines (`finishedAt`)
- `zine/buildPages.ts` orders the pages and fills out the last sheet, so the count is always a multiple of four. `zine/sheet.ts` has the paper size, bleed and margins
- **Cover templates**: one photo (poster, shaded, two inks, framed, minimal), several photos (full page, black band, framed grid, punk collage, scrapbook), and no photo needed (Riff, which is the club's name dripping through Riff's colors like the logo, `zine/drip.ts`; Riff small, the same with room around it; Riff diagonal, in the wordmark's direction; Riff 2, a band on noise with a small logo; color; club banner). `zine/covers.ts` says what each needs, starts with and prints; `ZineCover` draws them. They fill themselves in from the source: club name and banner, riff title, the riff's volume as the issue number (a club's zine has none until its host types one), date, piece covers and photos, titles and writers. Any but the collage and scrapbook can have a strip down the spine side or a border, in the name's color unless another is picked. Two inks and the collage redraw photos in the browser, and a poster picks black or white type from the photo and warns when the name is hard to read (`zine/photoInk.ts`). The collage (`zine/Collage.tsx`) and scrapbook (`zine/Scrapbook.tsx`) are arranged by saved numbers (`zine/chance.ts`), so they print as they look: `seed` for the arrangement, `photoSeed` and `colorSeed`. "Shuffle everything" on the Design tab changes all three; the Photos and Colors tabs shuffle only their own. Five font combinations (`zine/fonts.ts`) set every cover's type but the collage's and Riff's own, which are in Riff's fonts, upright or italic; their files are in `zine/fonts/`
- `CoverPanel` has a tab each for the design (every template as a live preview), photos, colors and words. Clicking something on the cover opens its tab
- **Edited as a magazine you flip through** (`ZinePages`): it starts closed on its cover, with the cover's controls beside it, and opens with the arrows, arrow keys or a wheel, using the magazine book's page turn. The controls follow the pages (cover, piece, back cover), and choosing something in them turns to it. Every spread stays in the page, only hidden, because photos are measured there and the PDF prints them all
- Controls (`ZinePanel`): the cover, opening note, back cover (the Riff logo on noise or white), piece order, text size, how each piece opens and is set, and where each photo goes (in the text, across the page, full page, sharing a page, left out) and what part of it stays in view. The writing itself can't be changed. Photos that would print under 200 pixels per inch are listed
- A wide cover photo opens a piece above its title by default (`banner`); a tall one fills the page
- Saved only in this browser, any number per source (`zine/store.ts`: `localStorage`, plus IndexedDB for a cover photo from the computer). Each has an id, in its address (`?zine=…`); `1` is one from before they had ids. No schema
- **The PDF is the browser's own "Save as PDF"** (`zine.css` print rules and `@page`), so text and fonts stay sharp and nothing runs on the server. It needs Chrome or Edge

**Club Wrapped**

- A club's year in review at `/clubs/[id]/wrapped` (members only): a full-screen story (tap the right or swipe left to go forward, tap the left third or swipe right to go back; frosted arrows on desktop) that follows the life of a riff: the writers, the year's riffs, pieces, words written, the words the club used most, top writers, longest pieces, images, Spotify songs from pieces, better late than never (late submissions), reading, comments and reactions, most comments dropped, most-discussed pieces, who read whom, riff of the year, Lines of the Year, a 9:16 summary card (club-wide figures only: top words, totals, riff of the year) with a Save image button, and a link to the current riff. Save image makes a 1080×1920 PNG of the card and opens the share sheet, where "Save Image" puts it in Photos (desktop downloads it)
- Shows December 1 – January 1 (Pacific time) for the year that's ending (always on outside production), for clubs with 3+ revealed riffs whose deadline fell in that year. Only revealed riffs count. Entry: a card at the top of Home (`WrappedBanner`), a mosaic of the club's covers from that year (its banner if it has fewer than 6)
- The intro opens on a full-screen wall of the club's images that tile in and swap (`FullScreenWall`, sharing `useTileSwap` with the Images slide and the Home card). Every other slide sits on the club's banner, darkened, with one palette accent per slide (its highlighter label, highlights and card shadows); Lines of the Year (one per writer) are paragraphs: each highlight is placed in the paragraph that holds it, the paragraph the most different people responded to wins, and the slide shows as much of it as fits (`passage.tsx`), underlining the most-highlighted part, over the piece's cover. Most discussed ranks pieces by how many different people responded, not how many comments. It reuses the app's own cards: `PieceCard` for covers (with a `size` option) and `CompletedRiffCard` for the year's riffs (with an `interactive={false}` display variant)
- **Built to be shared by every Wrapped** (club now, personal next). `WrappedStory` is the story player (taps, swipes, progress, music, controls); `kit.tsx` holds the slide building blocks (palette, `Tag`, `Big`, `CountUp`, people, quotes); `shared-slides.tsx` has the slides and layouts both Wrappeds use (intro, riffs, library, words, top words, longest, images, soundtrack, reading, most discussed, Lines of the Year, the summary card, close, plus `FeaturedPiece` and `PieceRows` for a featured cover with runners-up), so a Wrapped's own file only holds what's unique to it; `SavableCard` + `save-image.ts` make any card saveable (`modern-screenshot`). Each Wrapped has its own slide list: `club-slides.tsx` (shown by `ClubWrappedStory`) and `personal-slides.tsx` (`PersonalWrappedStory`)
- Stats are worked out live from existing tables in `src/lib/wrapped/` (no schema): `season.ts` (the Dec 1–Jan 1 window and which riffs count), `text.ts` (paragraphs, top words, Spotify songs), `shared.ts` (people, pieces, Lines of the Year, images, soundtrack, longest pieces, most discussed, biggest conversation, for any set of pieces), `club.ts` (Club Wrapped) and `personal.ts` (Personal Wrapped). The score is synthesized in the browser with Web Audio (`wrapped-audio.ts`, nothing to license), starting on the first tap.
- **Personal Wrapped** at `/wrapped`: your own year, across every club and open riff, visible only to you (share it with the summary card's Save image). It counts your pieces in riffs revealed that year plus pieces you published that year, and shows once you have 3+. Same life-of-a-riff order: your riffs, your writing (library, drafts started vs finished, first word to finished, words (with the average and longest piece), top words, images, soundtrack), deadlines (your average gap to them, named Early Bird (7+ days early) / Right on Time (2–7) / Buzzer Beater (under 2) / Fashionably Late (after), shown as a ladder of all four), reading, your comments (the count, then the pieces you loved: the ones you commented on most), comments in your words (from different writers), your readers, your most discussed piece, your three Lines of the Year (from different pieces), the summary card and close. A slide whose data is too thin to mean anything is left out (minimums at the top of `personal-slides.tsx`; first word to finished hides when most pieces were turned in within an hour of starting, i.e. written elsewhere). Its card sits first among the Home Wrapped cards: "By <first name>", with the opening line of each of your pieces typing itself out over that piece's cover

**Internal**

- Admin analytics dashboard (`/admin`) — Kyle, Chris, Jarric and Derek; leaderboard (`/leaderboard`) — Kyle only
- Release notes page (`/release-notes`) — built but hidden/unlinked

### Known Gaps / In Progress

- **Daily cron is a stopgap**: `/api/cron/daily-notifications` runs the comment digest, riff reminders, reading reminders and the club cadence sweep side by side (`?only=` and `?dryRun=1` for safe manual runs). The unified digest engine in `NOTIFICATIONS-PRD.md` is not started.
- **Unused schema**: `Collection`, `CollectionPiece`, `CollectionCollaborator`, `Jam`, `JamRead`, and `ClubInvite` exist in the schema but no code queries them. `PieceVisibilitySettings` is reused for one thing only: a `PRIVATE` row means the author hid that piece from their profile (display only, access is unchanged). Club joins use the link itself, not `ClubInvite` tokens.

---

## File Map

### Pages

```
src/app/
├── page.tsx                      # Landing page
├── about/                        # Founder's note
├── explore/                      # What a piece, a riff and a club are, as three scroll stories (public)
├── terms/                        # Terms of Service
├── login/                        # Magic link login
├── auth/post-login/              # Post-login routing (onboarding vs /home)
├── auth/check-email/, auth/error/
├── onboarding/                   # name, create-club, create-club-banner
├── home/                         # Unified feed (formerly /my-riffs)
├── clubs/[id]/                   # Club page
├── clubs/[id]/join/              # Join club by link (public)
├── clubs/[id]/wrapped/           # Club Wrapped: the year in review story (members only)
├── zine/, zine/[...source]/      # Zine creator: pick a source, then /zine/mine, /zine/riff/[id] or /zine/club/[id]
├── wrapped/                      # Personal Wrapped: your own year (only ever yours)
├── riffs/[id]/                   # Riff page (activity view)
├── riffs/[id]/join/              # Join riff by link (public; open riffs)
├── riffs/[id]/magazine/          # A revealed riff as a magazine issue
├── pieces/[id]/join/             # Accept a friend invite via a piece
├── pieces/[id]/accept/           # Magic-link landing for piece invites (route handler, not a page)
├── read/[pieceId]/               # Reading page (access-gated, see Access Model)
├── p/[pieceId]/                  # Public read-only page
├── write/[pieceId]/              # Draft editor
├── profile/[userId]/             # User profile
├── account/                      # Account settings
├── admin/, leaderboard/          # Admin: Kyle, Chris, Jarric, Derek; leaderboard: Kyle only
├── release-notes/                # Hidden
└── dev-signin/, dev/emails/      # Dev-only (not linked): account switching, email preview
```

### API Routes

```
src/app/api/
├── auth/[...nextauth], auth/check-email
├── onboarding/name, onboarding/complete
├── clubs/                        # CRUD, members, riffs (create only), join, stats
│   └── [id]/assign-cohost, [id]/transfer-admin
│   └── [id]/members/[userId]     # PATCH a member's role; DELETE removes a member (also how you leave a club)
├── riffs/                        # POST creates an open (clubless) riff
│   └── [id]/                     # PATCH and DELETE only (pages read riffs on the server), participants, pieces, attach-draft, comments, read, mark-read
├── drafts/                       # Create draft (optionally attached to a riff)
├── home/pieces, home/past-riffs # "View all" paging on /home (same queries as lib/home-data.ts)
├── pieces/                       # create, [id] CRUD, autosave, versions, shares
│   └── [id]/publish              # Publish a riff-less piece (sets publishedAt)
│   └── [id]/join                 # Accept piece invite → mutual friendship
│   └── [id]/send, send-candidates # Email a piece to chosen friends
│   └── [id]/shares/[shareId]     # DELETE revokes a share (Share modal)
│   └── [id]/profile-visibility   # Hide or show a piece on your profile (PieceVisibilitySettings)
│   └── [id]/release-images       # Author only: delete images removed from the piece, sent on leaving the editor
├── zine/pieces                   # The writing of the pieces picked for a zine (POST)
├── comments/                     # create, [id]
├── notifications/                # list, [id] mark read, unread-count
├── cron/daily-notifications      # Vercel Cron (13:00 UTC): comment digest + riff/reading reminders + cadence sweep
├── users/me/                     # current user, update, delete, export, email-preferences, admin-clubs
├── users/[id]/                   # public profile data
├── upload/image/                 # Signed upload URL for Supabase Storage (auth required, 10MB max after compression)
├── admin/stats, leaderboard      # Admin stats: Kyle, Chris, Jarric, Derek; leaderboard: Kyle only
├── antenna/ticket, antenna/piece # "Create Antenna": the author's signed ticket; Antenna's signed read of a piece (no session)
└── dev/set-user                  # Dev-only user switching
```

### Components

```
src/components/
├── shared/        # Modal, Avatar, AvatarStack, AdminBadge, Badge, Dropdown, ThreeDotButton, IconButton,
│                  # BackLink, SectionHeading, Toast, ShareLinkOptions, SendToFriendsModal, InvitePieceModal,
│                  # MobileCardCarousel, HorizontalScrollRow, RiffMark, EnvironmentBadge, ActionRow,
│                  # FullScreenOverlay, HeroCardOverlay, OverlayStepHeader, BrushWordHero (creation flows),
│                  # ImageUploadModal/Flow, ImageDropZone, Skeleton (loading screens), icons
├── home/          # MyRiffsEmptyState (the Get started guide), HomeGuideBanner and HomeStarterCard
├── clubs/         # ClubPageLayout, NavBar, ClubDropdown, AvatarDropdown, CreateDropdown, CreatePillButton,
│                  # ClubSettingsModal, JoinClubClient, AssignCoHostModal, TransferHostModal,
│                  # LeaveClubConfirmModal, DeleteClubConfirmModal, RiffPromptEditor, CreateClubOverlay,
│                  # CadenceSettingsModal, CadenceOptionList, ClubCadenceLine, ClubStatsRow
├── riffs/         # RiffPageLayout, RiffEventCard, ProgressCard, PieceCard, CompletedRiffCard, ReadyToRevealCard,
│                  # ActivityFeed, ReadByStrip, FriendsRow, RiffCTAButton, RevealRiffButton, RevealConfirmModal,
│                  # RevealCelebration, CreateRiffModal, EditRiffModal, RiffFormFields, DeleteRiffConfirmModal,
│                  # DraftChoiceModal, DraftChoiceTrigger, InviteFriendModal, JoinRiffClient, MosaicCollage,
│                  # PublicShareIndicator, CreateRiffOverlay, TemplatePicker
├── pieces/        # PieceJoinClient
├── read/          # ReadPageLayout, PieceReader (a piece plus its commenting; shared with the magazine), ReadOnlyEditor, ReadToggle, ReadingProgress, PieceNavigation,
│                  # CommentAnchor, CommentButton, CommentPopover, CommentSidebar, CommentModal,
│                  # CommentComposeModal, ReplyThread, ReactionPicker, ReactionRow, reactions.css,
│                  # MotionExperienceCTA, StrangeCaseExperience
├── write/         # WritePage, DraftCard, PieceActionCTA, PieceConfirmModal, PublishConfirmModal,
│                  # SubmitConfirmModal, CoverImageModal, EmbedModal, MediaEmbedModal, LinkPopover,
│                  # ResizableImageView, toolbar/{StickyToolbar, ToolbarButton, toolbarButtons, FontControl}
├── editor/        # TiptapEditor, EditorToolbar
├── profile/       # ProfilePage, ProfileHeader, ShareModal, DeletePieceModal, tabs/PiecesGrid
├── account/       # AccountPage, ProfileSection, EmailSection, DataSection, DeleteAccountConfirmModal
├── notifications/ # NotificationBell, NotificationPanel, NotificationItem
├── onboarding/    # OnboardingCard, OnboardingInput, OnboardingTextarea, OnboardingProgress
├── auth/          # AuthCard, AuthInput
├── about/         # FoundersNotePage, FakeCommentHighlight, AboutCommentSidebar
├── explore/       # ExplorePage, PinnedStory (scroll-driven scene), PieceStory, RiffStory, ClubStory, content (all copy and covers)
├── admin/         # AdminDashboard, StatCard, RiffStatusBar
├── leaderboard/   # LeaderboardPage
├── whats-new/     # WhatsNewPage (release notes)
├── magazine/      # MagazineIssue (scrolling issue: cover, contents, articles), magazine.css; book/ = MagazineBook (the book on computers), paginate.ts (the page-maker and its layout rules), BookComments (highlights and selections on book pages), book.css
├── wrapped/       # WrappedStory, kit, shared-slides, walls, passage, SavableCard, save-image, wrapped-audio,
│                  # WrappedBanner, wrapped.css (shared); ClubWrappedStory, club-slides (club);
│                  # PersonalWrappedStory, personal-slides (personal)
└── (top level)    # PrimaryButton, SecondaryButton, CTAButton, DestructiveButton, IconButton, TextInput,
                   # BackButton, CloseButton, NoiseBackground, Tagline, LandingClientPage, LandingNavBar, WelcomeNote
```

### Hooks & Lib

```
src/hooks/
├── useMediaQuery.ts           # SSR-safe media query + useIsMobile
├── useProfileNavigation.ts    # Navigate to /profile/[userId]
├── useDraftCreation.ts        # Create draft + navigate to write page
├── useRevealRiff.ts           # Reveal-riff request + state
├── useCreationOverlay.ts      # Open/close a create-riff/club overlay, then go to what was created
├── useTextSelection.ts        # Text selection detection
├── useThemeColor.ts           # Update iOS Safari status bar color
├── useScrollDirection.ts      # Hide-on-scroll for auto-hiding nav bars
├── useCommentReactions.ts     # Add/remove an emoji reaction instantly, saving in the background
├── useTapFeedback.ts          # Pressed state on tap; prefetches a card's page on mouse hover
└── useReleaseRemovedImages.ts # Write page: on leaving, release images removed from the piece this session

src/lib/
├── prisma.ts                  # Prisma singleton
├── auth.ts                    # NextAuth config (Resend magic link)
├── auth-utils.ts              # requireAuth(), getSession() (dev cookie override), getCurrentUser()
├── auth-redirect.ts           # Post-auth redirect helpers
├── env.ts                     # getBaseUrl() and environment helpers
├── admin-access.ts            # hasAdminAccess(): the emails allowed into /admin
├── names.ts                   # How people are named in emails: first names by default, full names for join announcements and bylines
├── html.ts                    # escapeHtml() for anything people typed that goes into an email
├── friends.ts                 # friendOfWhere() / isFriendOf() — the Friends access relation
├── piece-invite.ts            # acceptPieceInvite() — shared by the join API and /pieces/[id]/accept
├── riff-utils.ts              # Riff helpers (submitted pieces, deadlines, display titles, date formatting)
├── reactions.ts               # The five emoji reactions; groups them by passage for stickers, the margin and the riff feed
├── wrapped/                   # Wrapped stats: season (Dec 1–Jan 1 window), text, shared, club (getClubWrapped, clubsWithWrapped), personal (getPersonalWrapped, personalWrappedCard)
├── home-data.ts               # /home feed queries, shared with the /api/home "View all" routes
├── notifications.ts           # createNotification, notifyClubMembers, notifyRiffParticipants
├── comment-notifications.ts   # Daily comment digest job
├── engagement-reminders.ts    # Riff reminders job — halfway + last call, max two per person per riff
├── reading-reminders.ts      # Reading reminders job — 5 and 10 days after a reveal, unread pieces only
├── cadence.ts                 # Club schedule options (Weekly … Quarterly, Pause, Freestyle) and their lengths
├── club-cadence.ts            # Daily cadence sweep: reveal / extend (grace week) / pause / open the next riff
├── reveal-riff.ts, club-riff.ts # revealRiff() shared by host + cron; opening a club riff; predictVolumeNumber()
├── riff-quick-start.ts        # The one Quick start title + prompt offered when creating a riff
├── participant-joined.ts      # Open-riff join notification (in-app to all, email to creator)
├── resend.ts                  # All transactional emails (build + send) + opt-out checks
├── email-excerpt.ts           # A piece's opening for email — paragraphs, breaks, bold, italic only
├── supabase.ts, upload-image.ts, convert-heic.ts, crop-image.ts, extract-first-image.ts
├── compress-image.ts          # Browser-side resize + re-encode before upload (size caps per image kind)
├── image-urls.ts              # extractImageNames()/extractImageUrls(): exact Riff image links in URLs or HTML
├── delete-unused-images.ts    # deleteImagesIfUnused(): removes storage files no column links to, after the response
├── tiptap-to-docx.ts          # Tiptap JSON → .docx (export)
├── timeAgo.ts                 # Relative time formatting
└── constants.ts               # Shared constants (length limits, etc.)

src/middleware.ts              # Staging password gate + session-cookie protection for app routes

src/integrations/antenna/
├── index.ts                   # What Riff imports; lists every place Riff uses it, how to turn it off and remove it
├── config.ts                  # NEXT_PUBLIC_ANTENNA_URL (which Antenna) and NEXT_PUBLIC_ANTENNA_ENABLED (the off switch)
├── story.ts                   # Which links are Antenna stories; the cover and story embed addresses; Antenna's messages
├── extension.ts, antenna.css  # The embed in a piece: the moving cover and the button over it
├── open.ts, store.ts, StoryLayer.tsx # Plays a story over the page (mounts itself on the first tap): back button, Antenna's close
├── toolbar.tsx, embedModal.tsx, paste.ts # The write page: toolbar button, "Add Antenna" pop-up, pasting a link
├── docx.ts                    # Word export: "Antenna: <link>"
├── handoff.ts, export.ts, server.ts # "Create Antenna" (server only): signing the ticket and Antenna's requests, the piece as clean HTML
├── attach.ts                  # Back from Antenna (server only): with Antenna's signature, adds the story to the top of the piece; the write page then opens the read page
├── eligibility.ts             # Which pieces get "Antenna": 3+ photos, at most 250 words per photo (two constants)
├── useCreateAntenna.tsx       # "Create Antenna" in the piece menus
└── AntennaMark.tsx            # Antenna's logo, inline in text
```

---

## Database Schema (Key Models)

```
User         → email, name/first/last, username, bio, avatarUrl, lastActiveClubId,
               onboardingStep, emailNotifications, emailMarketing
Club         → name, description, bannerImage, isArchived, adminId (host), moderatorId (co-host),
               cadence: WEEKLY … QUARTERLY | PAUSED | MANUAL (Freestyle)
ClubMember   → role: ADMIN | MODERATOR | MEMBER
Riff         → clubId (NULLABLE — null = open riff), creatorId (host), title, prompt, deadline,
               status: DRAFT | ACTIVE | REVEALED | COMPLETED, volumeNumber
RiffParticipant → user joined a riff (joinedAt)
Piece        → title, subtitle, currentContent, coverImage, wordCount, readLengthMin,
               publishedAt (set when published outside a riff)
PieceVersion → frozen snapshot
PieceVisibilitySettings → a PRIVATE row hides that piece from its author's profile (display only)
PieceRiff    → piece attached to a riff; submittedAt null = attached draft
PieceRead    → who read which piece in which riff (reveal progress / read rings)
Share        → shareType: CLUB | RIFF | INDIVIDUAL | PUBLIC (INDIVIDUAL = accepted piece invite)
Comment      → threaded, anchored via selectionStart/End/selectedText
Notification → CLUB_INVITATION, CLUB_MEMBER_JOINED, RIFF_CREATED, RIFF_STARTED, RIFF_INVITATION,
               RIFF_PARTICIPANT_JOINED, RIFF_DEADLINE_APPROACHING, RIFF_DEADLINE_CHANGED,
               PIECE_SUBMITTED_TO_RIFF, ALL_PIECES_SUBMITTED, RIFF_COMPLETED, NEW_COMMENT,
               COMMENT_REPLY, … (+ legacy values kept for old rows)
```

`RIFF_DEADLINE_APPROACHING`, `RIFF_STARTED`, and `RIFF_INVITATION` rows are also written with `isRead: true` as the engagement-reminder send log — they never surface in the bell.

**Schema file**: `prisma/schema.prisma`

---

## Access Model

Who can read a piece on `/read/[pieceId]`:

- **Riff pieces** — the riff must be REVEALED, and the reader must be a club member, a riff participant, the author, or a friend of the author.
- **Published riff-less pieces** (`publishedAt` set) — the author or a friend of the author.
- **Public links** (`/p/[pieceId]`) — anyone with the link, read-only, no comments.

**Friend** (`src/lib/friends.ts`) = clubmate in a non-archived club, riffmate on any riff, or an accepted piece invite in either direction. Joining someone's piece grants mutual friendship with its author, not just access to that piece.

---

## Authentication

- **Provider**: Resend magic link (no passwords)
- **Session**: JWT · **Adapter**: PrismaAdapter
- **Protected routes**: Use `requireAuth()` from `@/lib/auth-utils`
- **Env vars**: Both `AUTH_SECRET` and `NEXTAUTH_SECRET` must be set (same value)

### Login flow

Email → magic link → NextAuth verifies token → `/auth/post-login`:

- Onboarding incomplete at `NAME` → `/onboarding/name`
- Otherwise → `/home` (`CLUB_CHOICE` / `INVITE` are dead steps from the old club-first onboarding and also route to `/home`)

Routing lives in the `/auth/post-login` server component, NOT the NextAuth `redirect` callback — calling `auth()` inside the callback causes infinite recursion and OOM crashes. `src/middleware.ts` gates staging behind `STAGING_PASSWORD` and requires a session cookie for app routes (`/home`, `/clubs`, `/riffs`, `/write`, `/read`, `/profile`, `/account`, `/onboarding`, `/admin`, `/wrapped`, `/zine`). `/clubs/[id]/join` and `/riffs/[id]/join` are carved out as public; `/pieces/*` and `/p/*` aren't in the protected list.

### Dev sign-in

`/dev-signin` sets a `dev-user-email` cookie for instant user switching. `getSession()` checks it before NextAuth (dev only, ignored in production).

---

## Crons & Email

- **One Vercel Cron** (`vercel.json`): `/api/cron/daily-notifications` at 13:00 UTC, authenticated with `CRON_SECRET`. It runs the comment digest, riff reminders, reading reminders and the club cadence sweep. Vercel Hobby allows up to 100 cron jobs, but each runs at most once a day and fires anywhere within its scheduled hour (13:00–13:59 UTC), never early.
- **When the sweep acts on a riff**: on the first 13:00 UTC run at or after the deadline (`sweepRunFor()` in `src/lib/cadence.ts`), so never early. Deadlines the code sets — new cadence riffs, a new club's first riff, the grace week — land exactly on a run (`cadenceDeadline()`); host-picked ones stay as picked. The cron and the countdown both use it, so auto-reveal clubs count down to that run, not the deadline: whole days, then hours and minutes in the last 24 hours, then "Revealing soon" (or "Extending soon" / "Pausing soon" for an empty riff) for up to two hours while the run lands. Submitting stays open until the reveal.
- One-time notification emails respect `User.emailNotifications` ("Notifications"); riff and reading reminders respect `emailMarketing`, repurposed as the "Reminders" toggle. Sign-in and welcome emails always send.

---

## Antenna (integration)

[Antenna](https://antenna.page) turns writing into scored, cinematic stories. A piece can embed a **Live Antenna story**: the writer pastes its link (`<antenna>/@<username>/<slug>`, nothing after; older links without the "@" still work) or uses the toolbar's Antenna button ("Add Antenna"), and readers see the story's moving cover at the column's width (16:9, round corners). Tapping it plays the story over the piece, filling the window; the browser's back button, ESC or the story's own close button returns to the same spot. No browser full screen: the story's song links open a new tab, which would drop out of it.

- **Lives in one folder**, `src/integrations/antenna/`. Riff touches it in a handful of places, each marked `integration: antenna` (search for it; the list is at the top of `index.ts`): registering the embed, the write page's paste, pop-up and toolbar button, leaving it out of the magazine, and Word export.
- **No schema change**: the story lives in the piece's content, kept exactly as written, like Spotify. A story from another Antenna (local and staging share a database, not an Antenna) is never dropped on save; it just isn't shown, and the editor shows a placeholder (`<div data-antenna-embed data-story="…">` with the cover's iframe). Email previews drop it with the other embeds; Word export writes its link; **the magazine leaves it out** (the magazine and an Antenna story are two different ways to present the same pieces).
- **Settings** (build time): `NEXT_PUBLIC_ANTENNA_URL` — `http://localhost:3001` locally, Antenna's develop preview on staging, `https://antenna.page` in production. Antenna only lets Riff's addresses frame it (`letsriff.app`; `staging.letsriff.app` and `localhost`). `NEXT_PUBLIC_ANTENNA_ENABLED=false` turns it off: no toolbar button or paste, readers see nothing, pieces keep their stories (the editor shows a placeholder).
- **Talking to Antenna**: Riff loads the story with `?close=1`; Antenna draws its own close button and posts `{ source: "antenna", type: "ready" | "close" }`. Riff accepts these only from Antenna's address and the story's own frame, and shows its own X until "ready", so there's always a way out.
- **Removing it**: delete the folder, remove the marked lines, and remove the two settings from `.env.example`. Pieces that hold a story stay readable (the embed is skipped).
- **Create Antenna**: "Antenna" + its logo in the 3-dot menu on the author's own finished piece cards (Home's pieces and their profile), **only for pieces Antenna can make something of**: at least 3 photos in the body (the cover doesn't count) and no more than 250 words per photo, so 750 words with 3 photos, 1,000 with 4, 2,000 with 8 (`eligibility.ts`; worked out on the server, checked again by the ticket route). It opens a new tab and sends the piece to Antenna to make a story from. Built to the handoff contract in the Antenna repo (`.claude/plans/riff-antenna-page.md`), summarized in `handoff.ts`:
  1. `POST /api/antenna/ticket` (author only, verified email) signs a 10-minute ticket with `RIFF_ANTENNA_SECRET` and the browser goes to `<antenna>/import/riff?ticket=…`.
  2. Antenna's server reads the piece from `GET /api/antenna/piece`, signed by Antenna (no session; `/api/` is outside the login check). Riff checks the signature, the time, and that the piece's author has that email, verified; any failure is the same 404. It returns the title, subtitle, author, the cover (on Riff's storage, or null), the piece's `/read/` address and the writing as clean HTML (no embeds or captions, links as text, an `<h1>` sent as `<h2>` so Antenna keeps Riff's title, photos at their storage address, which Antenna copies).
  3. After publishing, Antenna's "Add to your Riff piece" opens `/write/<pieceId>?antenna=<story link>&sig=<HMAC("return|piece|username/slug")>`. With a valid signature, the write page's server adds the story at the top of the piece (once, even if two returns arrive together) and sends the author to the read page, or to the editor when the piece isn't readable yet (not published or revealed). Without one, nothing is added and the editor opens, so no one else's link can put a story in a piece.
     Nothing becomes public by creating: the story is a draft in Antenna until the writer publishes it there (Antenna's Publish sheet says what that means for a piece from a members-only riff). Riff doesn't look editions up on its own yet.

## Experiments

- **Riff in motion (Beta)** — `MotionExperienceCTA` + `StrangeCaseExperience` (WebGL shaders, generative Web Audio, kinetic type). Gated in `src/app/read/[pieceId]/page.tsx` to a single production piece ID. Flip `EXPERIMENT_ENABLED` to remove it. It doesn't appear locally because that ID only exists in the production DB.

---

## Multi-Developer Notes

### Databases

- **Local dev + staging share one Supabase project.** You'll see everyone's test data. A reset wipes it for the whole team — never accept a Prisma reset prompt.
- **Production is a separate Supabase project.** Schema changes must be applied with `npm run db:migrate:prod` **before** promoting code that depends on them.
- Schema changes are coordinated through Kyle; only one person creates a migration at a time. Kyle applies each reviewed migration once to the shared dev/staging database. Others run `npx prisma generate` after pulling a schema change.

### Branch Strategy

```
feature/* or fix/*  →  develop  →  staging  →  main
```

- `develop`: integration branch — **anyone can merge their own PR, no approval needed** (schema changes still go through Kyle)
- `staging`: deploys to staging.letsriff.app (password-protected) — Kyle promotes
- `main`: production (letsriff.app) — Kyle promotes via `/promote` or `/release`
- Keep docs changes (including this file) flowing through `develop`, not straight to `main`, so promotes don't conflict

### Images

- Stored in the public `images` bucket in Supabase Storage, under random UUID file names, with a one-year cache header (names are never reused).
- **Compressed before upload** in the browser (`src/lib/compress-image.ts`), so new files are small. Re-encoding also strips photo metadata, including GPS location.
- **Deleted once unused.** Replacing an avatar, banner, riff prompt or comment, or deleting a piece, riff, comment or account, calls `deleteImagesIfUnused()` in `after()`, so it never slows down or fails the request. It checks every column that can link an image — `User.avatarUrl`, `Club.bannerImage`, `Piece.coverImage` and `currentContent`, `PieceVersion.content`, `Riff.prompt`, `Comment.content` — and only deletes files none of them use. In the editor, images are released on a real exit (tab close or leaving the write page), not while editing, so cut-and-paste and undo keep working.
- **If you add a column that can hold an image link** (rich text, a URL field), add it to `findStillUsed()` in `delete-unused-images.ts` _and_ to `scripts/recompress-images.ts`, or its images will be treated as unused and deleted. Bios, club and collection descriptions, and Jams aren't checked today because they never hold images.
- **Known leaks**, cleared by rerunning the script below: uploads that are never saved, a release request lost when the browser crashes, and an image cut from one piece and pasted into another.
- **`scripts/recompress-images.ts`** (`npm run images:recompress:dev` / `:prod`) shrinks images still in use to the upload limits and, with `--delete-orphans`, removes files nothing links to (skipping the last hour's uploads). Dry run by default; `--apply` backs up every changed or deleted file to `~/riff-image-backups/<project>-<time>/` first. Needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` for the same project. Run on dev/staging (217 MB → 46 MB) and on production on Nov 30, 2026 (445 MB → 69 MB).

---

## Legacy

The old **Circle** architecture is removed (models, routes, and the `CIRCLE` collection type). Leftovers are harmless: legacy `NotificationType` values (`CIRCLE_INVITATION`, `NEW_PROMPT`, `PIECE_SUBMITTED`, `PIECES_VISIBLE`) and `PieceVisibility.CIRCLES_ONLY` stay for existing rows.
