import { bugs } from "../../public/bugs/v2/manifest.json";

/** Published transparent artwork. Every catalog bug has all three sizes
 *  (validate_bug.py enforces it); `bugs` lists them for build-time checks. */
export function imageHref(slug: string, width: 256 | 512 | 1024 = 256): string {
  return `/bugs/v2/${width}/${slug}.webp`;
}

export const publishedArtwork: ReadonlySet<string> = new Set(Object.keys(bugs));
