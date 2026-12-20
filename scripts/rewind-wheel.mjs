// Run with Node 24+ after changing the track list or screenshots.
// Combine the preview art so the wheel needs just one authenticated request.
import sharp from "sharp";
import { sideA, sideB, tracks } from "../src/app/admin/2026-rewind/tracks.ts";

const dir = "src/app/admin/2026-rewind/shots";
const width = 400;
const height = 300;
const landings = [sideA[0], sideB[0]];
const tiles = await Promise.all(
  tracks.map(async (track, index) => ({
    input: await sharp(
      `${dir}/${track.slug}${landings.includes(track) ? "" : "-2"}.webp`
    )
      .resize(width, height)
      .png()
      .toBuffer(),
    left: 0,
    top: index * height,
  }))
);
// The last two rows match the first frame of each side on phones.
const mobile = await Promise.all(
  landings.map(async ({ slug }, i) => ({
    input: await sharp(`${dir}/mobile${slug}.webp`)
      .resize(height, height)
      .png()
      .toBuffer(),
    left: (width - height) / 2,
    top: (tracks.length + i) * height,
  }))
);
await sharp({
  create: {
    width,
    height: height * (tiles.length + mobile.length),
    channels: 3,
    background: "#01effc",
  },
})
  .composite([...tiles, ...mobile])
  .webp({ quality: 88 })
  .toFile(`${dir}/wheel.webp`);
