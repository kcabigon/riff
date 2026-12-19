// Run with Node 24+ after changing the track list or screenshots.
// Combine the preview art so the wheel needs just one authenticated request.
import sharp from "sharp";
import { tracks } from "../src/app/admin/rewind/tracks.ts";

const dir = "src/app/admin/rewind/shots";
const width = 400;
const height = 300;
const tiles = await Promise.all(
  tracks.map(async ({ slug }, index) => ({
    input: await sharp(`${dir}/${slug}-2.webp`)
      .resize(width, height)
      .png()
      .toBuffer(),
    left: 0,
    top: index * height,
  }))
);
await sharp({
  create: {
    width,
    height: height * tiles.length,
    channels: 3,
    background: "black",
  },
})
  .composite(tiles)
  .webp({ quality: 88 })
  .toFile(`${dir}/wheel.webp`);
