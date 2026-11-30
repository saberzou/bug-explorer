import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

type Parent = { slug: string; commonName: string; latinName: string };

const OUTPUT_SIZE = 1024;
const MAX_RADIUS = OUTPUT_SIZE * 0.43;
const STYLE_ANCHOR = "atlas-moth";

export async function breedArtRequest(a: Parent, b: Parent, model: string) {
  const referenceSlugs = [...new Set([a.slug, b.slug, STYLE_ANCHOR])];
  const images = await Promise.all(referenceSlugs.map(async (slug) => {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid reference slug");
    const file = await readFile(join(process.cwd(), "public", "bugs", "v2", "512", slug + ".webp"));
    return { image_url: "data:image/webp;base64," + file.toString("base64") };
  }));
  const prompt = [
    `Make one imaginary but anatomically coherent hybrid of ${a.commonName} (${a.latinName}) and ${b.commonName} (${b.latinName}).`,
    "Images 1 and 2 are the parents: use each parent's own identifying silhouette, joints, colors and pattern placement as evidence. Combine a few recognizable traits in one body plan. No extra or decorative limbs or invented markings. Use a pose that shows those traits clearly.",
    images.length > 2 ? "Image 3 is a paint-style reference, not a third parent." : "",
    "Match the catalog's flat matte gouache: broad opaque color shapes, crisp organic edges, restrained dry-brush grain and spare fine lines. Simplify brushwork, not anatomy. No photorealism, gradients, shadows or 3D lighting.",
    "Isolate one complete specimen on a truly transparent square canvas. Center its visual weight, with room for every wingtip, leg and antenna inside the central circle. No paper, checkerboard, display case, text or border.",
  ].filter(Boolean).join(" ");

  return { model, images, prompt, n: 1, size: "1024x1024", quality: "medium", background: "transparent", output_format: "png" };
}

/** Inspect actual pixels, not just the MIME type or the presence of an alpha channel. */
export async function prepareBreedPng(input: Buffer): Promise<Buffer> {
  const png = sharp(input, { limitInputPixels: OUTPUT_SIZE * OUTPUT_SIZE });
  const { format, width, height, hasAlpha } = await png.metadata();
  if (format !== "png" || width !== OUTPUT_SIZE || height !== OUTPUT_SIZE || !hasAlpha) {
    throw new Error("Expected a 1024-square PNG with alpha");
  }
  const pixels = await png.toColourspace("srgb").ensureAlpha().raw().toBuffer();
  const center = (OUTPUT_SIZE - 1) / 2;
  let transparent = 0;
  let solid = 0;
  let radiusSquared = 0;
  for (let y = 0; y < OUTPUT_SIZE; y++) {
    for (let x = 0; x < OUTPUT_SIZE; x++) {
      const alpha = pixels[(y * OUTPUT_SIZE + x) * 4 + 3];
      if (alpha === 0) transparent++;
      if (alpha >= 224) solid++;
      if (alpha < 16) continue;
      if (!x || !y || x === OUTPUT_SIZE - 1 || y === OUTPUT_SIZE - 1) {
        throw new Error("Specimen reaches the edge of the source image");
      }
      radiusSquared = Math.max(radiusSquared, (x - center) ** 2 + (y - center) ** 2);
    }
  }
  if (transparent < OUTPUT_SIZE ** 2 * 0.35 || solid < OUTPUT_SIZE ** 2 * 0.04) {
    throw new Error("Missing a substantial cutout or transparent background");
  }

  // Pad the square uniformly to protect the silhouette in the circular Lab view.
  // Leave a few pixels for the resize filter's antialiasing.
  const radius = Math.sqrt(radiusSquared);
  if (radius <= MAX_RADIUS) return input;
  const side = Math.floor(OUTPUT_SIZE * (MAX_RADIUS - 3) / radius);
  const resized = await png.resize(side, side).png().toBuffer();
  const pad = OUTPUT_SIZE - side;
  const leading = Math.floor(pad / 2);
  return sharp(resized).extend({
    top: leading,
    left: leading,
    bottom: pad - leading,
    right: pad - leading,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  }).png().toBuffer();
}
