/** The site's own picture for sharing: defaultImage in src/site.config.ts. */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { site } from '../site.config.ts';

export interface Share {
  /** The address as written, or nothing when there's no such file in public/. */
  url?: string;
  width?: number;
  height?: number;
  /** What's wrong with the setting, for the build to say once. */
  problem?: string;
}

// Set by src/lib/originals.ts, which Astro loads apart from the pages.
const where = globalThis as typeof globalThis & { contactsheetPublic?: string };

const remote = (src: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src);

/** The file in public/ that an address means. */
function fileOf(src: string): string {
  let path = src.replace(/[?#].*$/, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // Kept as written.
  }
  return join(where.contactsheetPublic ?? 'public', path);
}

let last: { key: string; found: Promise<Share> } | undefined;

/** The share picture's address and its real size. One on another site is used as it is, without a size. Every page asks, so the answer is kept until the file changes. */
export function share(): Promise<Share> {
  const { src } = site.defaultImage;
  let key = `${src} none`;
  try {
    if (!remote(src)) key = `${src} ${statSync(fileOf(src)).mtimeMs}`;
  } catch {
    // Not there: read() says so.
  }
  if (last?.key !== key) last = { key, found: read(src) };
  return last.found;
}

async function read(src: string): Promise<Share> {
  if (remote(src)) return { url: src };
  let bytes: Buffer;
  try {
    bytes = readFileSync(fileOf(src));
  } catch {
    return { problem: `src/site.config.ts names ${src} as defaultImage, but there's no such file in public/.` };
  }
  const problem = `src/site.config.ts names ${src} as defaultImage, which sites that show shared links can't use. Save it as a JPEG or PNG.`;
  try {
    const { width, height, format } = await sharp(bytes).metadata();
    // Sites that show shared links read these kinds of file, and not SVG or AVIF.
    return ['jpeg', 'png', 'webp', 'gif'].includes(format) ? { url: src, width, height } : { url: src, problem };
  } catch {
    return { url: src, problem };
  }
}
