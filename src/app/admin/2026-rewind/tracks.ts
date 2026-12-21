// First PR is the featured change. The rest tell the story behind the capture.
export interface Track {
  slug: string;
  title: string;
  text: string;
  prs: number[];
}
export const opening: Track[] = [
  {
    slug: "derek",
    prs: [147, 87],
    title: "Talk back.",
    text: "Derek gave us threaded replies. We can go from “great piece, man” to “i wanna suck your d*ck” in the margins of a single paragraph.",
  },
  {
    slug: "kyle",
    prs: [176, 191],
    title: "Lights out.",
    text: "Kyle dimmed the lights and gave tHe StRaNgE cAsE a moving backdrop. He calls it “immersive reading.” Kyle, that’s a fucking date.",
  },
];
export const sideA: Track[] = [
  {
    slug: "onboarding",
    prs: [227, 128, 139],
    title: "Just your name.",
    text: "In May, Jarric built a six-scene welcome tour. In June, he gave us an interactive tutorial. By September he’d figured out how to get you in with an email and a name.",
  },
  {
    slug: "jarric",
    prs: [289, 238],
    title: "Room to riff.",
    text: "You used to need a club to start a riff. Then you just needed a link and a few friends. Two weeks later, both creation flows took over the whole screen.",
  },
  {
    slug: "cadence",
    prs: [294, 278, 296, 299],
    title: "Set a rhythm.",
    text: "We wanted a standing date with the boys. Jarric gave us weekly, every other week or monthly. Calling it “Club Cadence” makes it sound way less gay.",
  },
  {
    slug: "reveal",
    prs: [307],
    title: "Pencils down.",
    text: "Who’s in? Who’s still writing? Jarric rebuilt the reveal around the whole club. No more guessing how many pieces were waiting behind the button.",
  },
  {
    slug: "deadline",
    prs: [318],
    title: "Zero days left?",
    text: "The deadline could pass almost a day before the automatic reveal. Jarric made the clock count down to when the work actually goes live, with hours and minutes for the last stretch.",
  },
  {
    slug: "reactions",
    prs: [338],
    title: "Five little buttons.",
    text: "Jarric made your ❤️ stick to the exact sentence you picked, even after an edit. Easily in the top 3 gayest features he’s built.",
  },
  {
    slug: "season",
    prs: [350, 353, 356, 362],
    title: "A year inside a year.",
    text: "Jarric built Club Wrapped. The next day, he gave everyone a personal edition across all their clubs and open riffs. His Wrapped inspired this Rewind. A recap of the recap.",
  },
  {
    slug: "antenna",
    prs: [382, 383],
    title: "On the air.",
    text: "First you could watch an Antenna story inside a piece. Then Jarric made the round trip work. Send the words and photos to Antenna, make a story, bring it right back.",
  },
];
export const sideB: Track[] = [
  {
    slug: "mentions",
    prs: [339, 347],
    title: "Hey, @you.",
    text: "Chris let us pull someone into a conversation by name. Forgot to tag them? A few hours later, he’d made it work in edits too.",
  },
  {
    slug: "grouped",
    prs: [349],
    title: "The handoff.",
    text: "Chris put everyone’s reactions to a passage on one feed card. It’s like getting a ~handoff~ handjob from everyone at the same time.",
  },
  {
    slug: "chris",
    prs: [360, 365, 366, 375, 379],
    title: "In print.",
    text: "Chris made us a magazine. A cover, a contents page, the works. Then he went back to get another man’s poetry just right. Gay as hell. Jarric was hard as a rock.",
  },
  {
    slug: "annual",
    prs: [367],
    title: "The B-side.",
    text: "Could a handful of memories become an essay? Chris built a guided annual review to try on his phone. All 15 commits stayed on his prototype branch. It never merged into develop.",
  },
  {
    slug: "quotes",
    prs: [370, 372],
    title: "Take a line.",
    text: "Pick a sentence from your own piece and turn it into a card. Save the image or send a link and the quote itself becomes the preview.",
  },
  {
    slug: "home",
    prs: [378, 373, 377, 387],
    title: "Home, take two.",
    text: "A friend wrote a draft, came back and found a blank Home. Chris tried a fix, rolled it back and came back with a guide that didn’t disappear after the first click.",
  },
  {
    slug: "dashboard",
    prs: [380],
    title: "Backstage.",
    text: "We could finally see activity across the whole group, right down to the notifications. And yes, Chris remembered to put a Riff logo on the one page only four people ever see.",
  },
];
export const tracks = [...sideA, ...sideB, ...opening];
