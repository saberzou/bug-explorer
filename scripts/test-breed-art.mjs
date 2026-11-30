import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { breedArtRequest, prepareBreedPng } from "../src/lib/breed-art.ts";

const side = 1024;
function plate({ left, top, width, height, opaque = false }) {
  const rgba = Buffer.alloc(side * side * 4, opaque ? 255 : 0);
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      const p = (y * side + x) * 4;
      rgba.set([237, 221, 187, 255], p);
    }
  }
  return sharp(rgba, { raw: { width: side, height: side, channels: 4 } }).png().toBuffer();
}

test("requests a transparent PNG with two catalog parents and the style anchor", async () => {
  const request = await breedArtRequest(
    { slug: "goliath-birdwing", commonName: "Goliath Birdwing", latinName: "Ornithoptera goliath" },
    { slug: "apollo-butterfly", commonName: "Apollo Butterfly", latinName: "Parnassius apollo" },
    "gpt-image-2.6-flare",
  );
  assert.equal(request.background, "transparent");
  assert.equal(request.output_format, "png");
  assert.equal(request.n, 1);
  assert.equal(request.images.length, 3);
  for (const reference of request.images) {
    const meta = await sharp(Buffer.from(reference.image_url.split(",")[1], "base64")).metadata();
    assert.equal(meta.hasAlpha, true);
  }
});

test("rejects opaque, empty and clipped images even if they are RGBA PNGs", async () => {
  await assert.rejects(prepareBreedPng(await plate({ left: 300, top: 300, width: 400, height: 400, opaque: true })));
  await assert.rejects(prepareBreedPng(await plate({ left: 0, top: 0, width: 0, height: 0 })));
  await assert.rejects(prepareBreedPng(await plate({ left: 0, top: 200, width: 400, height: 500 })));
});

test("keeps pale markings and uniformly fits wide art inside the circle", async () => {
  const prepared = await prepareBreedPng(await plate({ left: 30, top: 300, width: 964, height: 424 }));
  const { data, info } = await sharp(prepared).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, side);
  assert.equal(info.height, side);
  assert.equal(data[3], 0);
  const middle = (512 * side + 512) * 4;
  assert.deepEqual([...data.subarray(middle, middle + 4)], [237, 221, 187, 255]);
  const center = (side - 1) / 2;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (data[(y * side + x) * 4 + 3] < 16) continue;
      assert.ok((x - center) ** 2 + (y - center) ** 2 <= (side * 0.43) ** 2);
    }
  }
});
