import { bugs } from "../../public/bugs/v2/manifest.json";

export function imageHref(slug: string, width: 256 | 512 | 1024 = 256): string {
  return Object.hasOwn(bugs, slug)
    ? `/bugs/v2/${width}/${slug}.webp`
    : `/bugs/${slug}.png`;
}
