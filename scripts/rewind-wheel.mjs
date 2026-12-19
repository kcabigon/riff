// Run with Node 24+ after changing the track list or screenshots.
// Combine the preview art so the wheel needs just one authenticated request.
import sharp from "sharp";
import { tracks } from "../src/app/admin/rewind/tracks.ts";

const dir = "src/app/admin/rewind/shots";
const width = 400;
const height = 300;
const tiles = await Promise.all(
  tracks.map(async ({ slug }, index) => ({
    input: await sharp(`${dir}/${slug}${index === 0 ? "" : "-2"}.webp`)
      .resize(width, height)
      .png()
      .toBuffer(),
    left: 0,
    top: index * height,
  }))
);
// The last row is the phone layout of the landing card, cropped square in CSS.
const mobile = await Promise.all(
  ["", "-2"].map(async (suffix, i) => ({
    input: await sharp(`${dir}/mobile${tracks[0].slug}${suffix}.webp`)
      .resize({ height: height - 16 })
      .png()
      .toBuffer(),
    left: 66 + 138 * i,
    top: tracks.length * height + 8,
  }))
);
await sharp({
  create: {
    width,
    height: height * (tiles.length + 1),
    channels: 3,
    background: "#01effc",
  },
})
  .composite([...tiles, ...mobile])
  .webp({ quality: 88 })
  .toFile(`${dir}/wheel.webp`);
