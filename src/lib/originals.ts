/**
 * Keeps your original photos private. Phones and cameras write the place and a
 * serial number into them, and Astro publishes every picture that is imported and
 * never resized. So a build imports only the photos it shows, and stops if one is
 * published unchanged anyway.
 */
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { Loader } from 'astro/loaders';
import { pathWithoutBase } from './base-links.mjs';
import { isPicture, warn } from './folders.ts';
import { clean } from './frames.ts';
import { share } from './share.ts';
import { judge, traces, type Traces } from './traces.ts';

/** The photos each series lists, by the name of its folder. Without a list, a series shows all of them. */
type Listed = Map<string, Set<string> | undefined>;

// Astro loads this file once for astro.config.mjs and once for content.config.ts, so the list can't be a plain variable.
const shared = globalThis as typeof globalThis & { contactsheetPhotos?: Listed };

/** A loader that leaves drafts out of a build, together with their pictures. */
export function published(files: Loader): Loader {
  return {
    ...files,
    load: async (context) => {
      await files.load(context);
      if (context.watcher) return; // `npm run dev` shows drafts.
      for (const [id, { data }] of context.store.entries()) if (data.draft) context.store.delete(id);
    },
  };
}

/** The same for the series. It also notes which photos they show. */
export function publishedSeries(files: Loader): Loader {
  const loader = published(files);
  return {
    ...loader,
    load: async (context) => {
      await loader.load(context);
      shared.contactsheetPhotos = new Map(
        context.store.values().map(({ filePath = '', data }) => {
          const photos = data.photos as { file: string }[] | undefined;
          return [basename(dirname(filePath)), photos?.length ? new Set(photos.map(({ file }) => clean(file))) : undefined];
        }),
      );
    },
  };
}

function isShown(folder: string, file: string): boolean {
  const listed = shared.contactsheetPhotos;
  if (!listed) return true;
  return listed.has(folder) && (listed.get(folder)?.has(clean(file)) ?? true);
}

/** What `look` finds, or nothing when the file is gone by now or can't be reached. */
function ifThere<T>(look: () => T): T | undefined {
  try {
    return look();
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP', 'ENAMETOOLONG'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
  }
}

/**
 * Every file in a folder and the folders in it, links to folders included. Each
 * real folder is read once, because links can lead back to where they are. A
 * folder can have the name of a file: a redirect from `/old.html` is `old.html/index.html`.
 */
function filesIn(folder: string, seen = new Set<string>()): string[] {
  const real = ifThere(() => realpathSync(folder));
  if (!real || seen.has(real)) return [];
  seen.add(real);
  return (ifThere(() => readdirSync(folder)) ?? []).flatMap((name) => {
    const path = join(folder, name);
    const found = ifThere(() => statSync(path));
    if (found?.isDirectory()) return filesIn(path, seen).map((file) => join(name, file));
    return found?.isFile() ? [name] : [];
  });
}

const sameContent = (one: string, other: string) => {
  const content = ifThere(() => readFileSync(one));
  return !!content && !!ifThere(() => readFileSync(other))?.equals(content);
};

/** What takeOut found: a picture from `source`, or one from elsewhere that says where it was taken or which camera took it, with what it has. */
export type Taken = { original: string; copy: string; inText?: boolean; said?: Traces };

/** Takes a page or stylesheet out of the finished site. The checks after the build pass one that waits until they have all read it. */
type Remove = (path: string) => void;
const removeNow: Remove = (path) => rmSync(path, { force: true });

/**
 * Removes the pictures from the finished site that are exact copies of one in
 * `source`, and returns their names. Vite writes a picture under 4 KB that a page
 * uses through ?url or CSS url(), and one of any size through ?inline, into the
 * page or its stylesheet as a data: address, so a page, stylesheet or script with
 * one of those is removed too, and named with `inText`. Nothing outside the site
 * is touched: a folder that is a link to another place is skipped.
 *
 * With `publicDir`, it also removes every other picture, wherever it came from,
 * that says where it was taken or which camera took it, or that the build can't
 * read, with `said`: a page of the site's own can publish one from outside
 * `source` through ?url or CSS url(), or write one into the page through ?inline.
 * The files from public/ are left to checkPublic and SVG files to checkSvgs. Each
 * is named by its file in `known`, the files Vite read for the build, when it is
 * one of them, and `original` is "" when it isn't.
 */
export function takeOut(source: string, site: string, { publicDir, known = [], remove = removeNow }: { publicDir?: string; known?: string[]; remove?: Remove } = {}): Taken[] {
  const root = realpathSync(site) + sep;
  const inSite = (path: string) => `${ifThere(() => realpathSync(path))}${sep}`.startsWith(root);
  const sizeOf = (path: string) => ifThere(() => statSync(path))?.size;
  const originals = filesIn(source).filter(isPicture).map((file) => join(source, file)).filter((path) => !inSite(path)).map((path) => ({ path, size: sizeOf(path) }));
  const others = known.filter((path) => !/\.svgz?$/i.test(path)).map((path) => ({ path, size: sizeOf(path) }));
  const sameAs = (list: { path: string; size: number | undefined }[], bytes: Buffer) => list.find((other) => other.size === bytes.length && !!ifThere(() => readFileSync(other.path))?.equals(bytes))?.path;
  const fromPublic = new Set(publicDir === undefined ? [] : filesIn(publicDir));
  return filesIn(site).flatMap((copy): Taken[] => {
    const path = join(site, copy);
    if (!inSite(dirname(path))) return [];
    const name = copy.split(sep).join('/');
    if (/\.(html?|css|m?js)$/i.test(copy)) {
      const text = ifThere(() => readFileSync(path, 'latin1')) ?? '';
      const found = [...text.matchAll(/data:image\/(?!svg\+xml)[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)/gi)].flatMap(([, data]): Taken[] => {
        const bytes = Buffer.from(data!, 'base64');
        const original = sameAs(originals, bytes);
        if (original) return [{ original, copy: name, inText: true }];
        if (publicDir === undefined) return [];
        const said = judge(bytes);
        return said.verdict ? [{ original: sameAs(others, bytes) ?? '', copy: name, inText: true, said }] : [];
      });
      if (!found.length) return [];
      remove(path);
      const once = new Map(found.map((taken) => [`${taken.original}\0${taken.said?.verdict}\0${taken.said?.what}`, taken]));
      return [...once.values()];
    }
    if (isPicture(copy)) {
      const size = sizeOf(path);
      const original = originals.find((other) => other.size === size && sameContent(other.path, path));
      if (original) {
        rmSync(path, { force: true });
        return [{ original: original.path, copy: name }];
      }
    }
    if (publicDir === undefined || fromPublic.has(copy) || /\.svgz?$/i.test(copy)) return [];
    const said = traces(copy, (bytes) => ifThere(() => readHead(path, bytes)), () => ifThere(() => readFileSync(path)));
    if (!said.verdict || said.svg) return [];
    const bytes = ifThere(() => readFileSync(path));
    rmSync(path, { force: true });
    return [{ original: (bytes && sameAs(others, bytes)) ?? '', copy: name, said }];
  });
}

const decode = (address: string) => {
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
};

/** A line about each link to a picture that isn't on the site. `[Full size](./photo.jpg)` in Markdown makes one, because only resized copies are published. */
export function deadLinks(site: string): string[] {
  return filesIn(site).filter((file) => file.endsWith('.html')).flatMap((file) => {
    const page = `/${file.split(sep).join('/').replace(/(^|\/)index\.html$/, '$1')}`;
    const links = [...(ifThere(() => readFileSync(join(site, file), 'utf8')) ?? '').matchAll(/<a\s(?:"[^"]*"|[^">])*?\bhref="([^"]*)"/g)].map(([, href]) => href!.replace(/&(?:amp|#38);/g, '&'));
    return [...new Set(links)].flatMap((link) => {
      const url = URL.parse(link, `https://this.site${page}`);
      if (url?.host !== 'this.site' || !isPicture(url.pathname) || existsSync(join(site, decode(pathWithoutBase(url.href))))) return [];
      return `${page} links to ${decode(link)}, which isn't on the site. Show the photo in the text, or put a smaller copy without the place and the camera in public/ and link to that.`;
    });
  });
}

/** The first bytes of a file, without reading the rest. */
function readHead(path: string, bytes: number): Buffer {
  const handle = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    return buffer.subarray(0, readSync(handle, buffer, 0, bytes, 0));
  } finally {
    closeSync(handle);
  }
}

/** What an SVG has: the place or the camera in its metadata or in a photo it holds, or a photo the build can't read, or it's compressed. */
type Said = Traces & { svg: NonNullable<Traces['svg']> };

/**
 * Takes the files in public/ out of the finished site that say where a photo
 * was taken or which camera took it, raw camera files, and pictures the build
 * can't read. Returns their paths in public/, XMP sidecars and SVG files on their
 * own, and those it can't read with what they have.
 */
export function checkPublic(folder: string, site: string): { found: string[]; raw: string[]; unknown: { path: string; what: string }[]; sidecars: string[]; svgs: { path: string; said: Said }[] } {
  const out = { found: [] as string[], raw: [] as string[], unknown: [] as { path: string; what: string }[], sidecars: [] as string[], svgs: [] as { path: string; said: Said }[] };
  for (const file of filesIn(folder)) {
    const path = join(folder, file);
    const said = traces(file, (bytes) => ifThere(() => readHead(path, bytes)), () => ifThere(() => readFileSync(path)));
    const { verdict, what, svg, sidecar } = said;
    if (!verdict) continue;
    const name = file.split(sep).join('/');
    if (svg) out.svgs.push({ path: name, said: { ...said, svg } });
    else if (verdict === 'unknown') out.unknown.push({ path: name, what });
    else if (sidecar) out.sidecars.push(name);
    else out[verdict].push(name);
    rmSync(join(site, file), { force: true });
  }
  return out;
}

/** Each SVG written into an HTML page, from its opening tag to the one that closes it. */
function inlineSvgs(html: string): string[] {
  const found: string[] = [];
  const tags = /<(\/?)svg\b/gi;
  let depth = 0;
  let start = 0;
  for (const tag of html.matchAll(tags)) {
    if (!tag[1]) {
      if (depth++ === 0) start = tag.index;
    } else if (depth > 0 && --depth === 0) found.push(html.slice(start, tag.index + 6));
  }
  if (depth > 0) found.push(html.slice(start));
  return found;
}

/** An SVG the build took out: the file in src/ it came from, or where it was found; the files it was written as, and those it was written into. */
type Svg = { path: string; copies: string[]; texts: string[]; inText: boolean; said: Said };

/** An SVG's text as Vite writes it into a data: address, with its spaces and quotes made the same, to find the file it came from. */
const asVite = (text: string) => text.trim().replace(/>\s+</g, '><').replaceAll('"', "'").replace(/\s+/g, ' ');
/** What is inside an SVG's outer tag, without spaces or quotes, which is what Astro keeps of an SVG it writes into a page. */
const inside = (text: string) => {
  const start = text.search(/<svg\b/i);
  const open = start < 0 ? -1 : text.indexOf('>', start);
  const end = text.toLowerCase().lastIndexOf('</svg');
  return open < 0 || end <= open ? '' : text.slice(open + 1, end).replace(/[\s"']+/g, '');
};
/** The SVG files a page or a stylesheet has as data: addresses, which Vite writes for one under 4 KB. */
const dataAddresses = (text: string, html: boolean) =>
  [...text.matchAll(/data:image\/svg\+xml(;base64)?,([^"`\s<]*)/gi)].map(([, base64, data]) => {
    const value = html ? data!.replace(/&(?:amp|#38);/g, '&').replace(/&(?:#39|#x27|apos);/g, "'") : data!;
    return base64 ? Buffer.from(value, 'base64') : Buffer.from(value.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))), 'latin1');
  });

/**
 * Takes the SVG files out of the finished site that say where a photo was taken
 * or which camera took it, in their metadata or in a photo they hold, or that hold
 * a photo the build can't read, since Astro publishes an SVG as it is. A page or a
 * stylesheet that has one in its text is taken out too: an SVG imported into MDX
 * or Astro is written into the page, and Vite writes one under 4 KB into the page
 * or the stylesheet as a data: address, as it does one of any size through
 * ?inline. Those from public/ are left to checkPublic. Each is named once, by
 * the file in `source` it came from, or in `known`, the files outside `source`
 * that Vite read for the build, when there is one.
 */
export function checkSvgs(site: string, publicDir: string, source: string, { known = [], remove = removeNow }: { known?: string[]; remove?: Remove } = {}): Svg[] {
  const root = realpathSync(site) + sep;
  const inSite = (path: string) => `${ifThere(() => realpathSync(path))}${sep}`.startsWith(root);
  const fromPublic = new Set(filesIn(publicDir));
  const sizeOf = (path: string) => ifThere(() => statSync(path))?.size;
  let sources: { path: string; size: number | undefined; text: string }[] | undefined;
  const all = () =>
    (sources ??= [...new Set([...filesIn(source).map((file) => join(source, file)), ...known])]
      .filter((path) => /\.svg$/i.test(path))
      .map((path) => ({ path, size: sizeOf(path), text: ifThere(() => readFileSync(path, 'latin1')) ?? '' })));
  const originalOf = (path: string) => {
    const size = sizeOf(path);
    return all().find((other) => other.size === size && sameContent(other.path, path))?.path;
  };
  const found = new Map<string, Svg>();
  const add = (where: { source?: string; copy?: string; text?: string }, said: Traces) => {
    if (!said.svg) return;
    const path = where.source ?? where.copy ?? where.text!;
    const key = `${path}\0${said.svg}\0${said.verdict}\0${said.what}`;
    const svg = found.get(key) ?? { path, copies: [], texts: [], inText: !where.source && !where.copy, said: { ...said, svg: said.svg } };
    found.set(key, svg);
    if (where.source && where.copy) svg.copies.push(where.copy);
    if (where.source && where.text && !svg.texts.includes(where.text)) svg.texts.push(where.text);
  };
  for (const file of filesIn(site)) {
    const path = join(site, file);
    if (fromPublic.has(file) || !inSite(dirname(path))) continue;
    const name = file.split(sep).join('/');
    const html = /\.html?$/i.test(file);
    if (html || /\.(css|m?js)$/i.test(file)) {
      const text = ifThere(() => readFileSync(path, 'latin1')) ?? '';
      let bad = false;
      // The data: addresses inside an SVG that is named here are part of it, so they're named with it.
      let rest = text;
      if (html && /<svg\b/i.test(text)) {
        for (const svg of inlineSvgs(text)) {
          const said = judge(Buffer.from(svg, 'latin1'), { svg: true });
          if (!said.verdict) continue;
          bad = true;
          rest = rest.replace(svg, '');
          const own = inside(svg);
          add({ source: own ? all().find((other) => inside(other.text) === own)?.path : undefined, text: name }, said);
        }
      }
      if (/data:image\/svg\+xml/i.test(rest)) {
        for (const data of dataAddresses(rest, html)) {
          const said = judge(data, { svg: true });
          if (!said.verdict) continue;
          bad = true;
          const form = asVite(data.toString('latin1'));
          add({ source: all().find((other) => asVite(other.text) === form)?.path, text: name }, said);
        }
      }
      if (bad) remove(path);
      continue;
    }
    // Astro names the SVG files it writes from src/ with .svg. A file without that ending came from public/.
    if (!/\.svgz?$/i.test(file)) continue;
    const said = traces(file, (bytes) => ifThere(() => readHead(path, bytes)), () => ifThere(() => readFileSync(path)));
    if (!said.verdict) continue;
    add({ source: originalOf(path), copy: name }, said);
    rmSync(path, { force: true });
  }
  return [...found.values()];
}

const EMPTY = '\0contactsheet:not-shown';

/** Names as a list in words: "a", "a and b", "a, b and c". */
const names = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

/** Where Astro takes public/ from. src/lib/share.ts reads it too, from the pages, so it's kept on globalThis like the list of photos. */
const where = globalThis as typeof globalThis & { contactsheetPublic?: string };

/** What a site's own build.assetsInlineLimit can be. */
type InlineLimit = number | ((file: string, content: Buffer) => boolean | undefined) | undefined;

/**
 * Vite writes a picture under 4 KB that a page uses through ?url or CSS url() into
 * the page or its stylesheet as a data: address. One that says where it was taken
 * or which camera took it, or that the build can't read, goes out as a file of its
 * own instead, which the check after the build finds and names by its file. Other
 * files are written as before, by the site's own build.assetsInlineLimit when it
 * has one. ?inline writes a file into the page whatever this says. Fieldguide does
 * the same.
 */
export const inlineLimit =
  (limit: InlineLimit) =>
  (file: string, content: Buffer): boolean | undefined => {
    if (traces(file, (bytes) => content.subarray(0, bytes), () => content).verdict) return false;
    if (typeof limit === 'function') return limit(file, content);
    return limit === undefined ? undefined : content.length < Number(limit);
  };

/** The pictures and SVG files Vite read for this build, by their full path, so the checks after it can name the file a copy came from. */
const read = new Set<string>();
const isDrawing = (path: string) => /\.svgz?$/i.test(path);

export const privateOriginals: AstroIntegration = {
  name: 'contactsheet:private-originals',
  hooks: {
    'astro:config:setup': ({ config, updateConfig }) => {
      where.contactsheetPublic = fileURLToPath(config.publicDir);
      const root = fileURLToPath(config.root);
      read.clear();
      updateConfig({
        vite: {
          build: { assetsInlineLimit: inlineLimit(config.vite?.build?.assetsInlineLimit) },
          plugins: [
            {
              // A page imports a file with ?url or ?inline, and Vite writes those a stylesheet names into the site.
              name: 'contactsheet:pictures-read',
              apply: 'build',
              enforce: 'pre',
              load(id) {
                const path = id.replace(/[?#].*$/, '');
                if (isAbsolute(path) && (isPicture(path) || isDrawing(path))) read.add(path);
                return null;
              },
              generateBundle(_, bundle) {
                for (const file of Object.values(bundle)) if (file.type === 'asset') for (const name of file.originalFileNames) read.add(resolve(root, name));
              },
            },
            {
              name: 'contactsheet:only-shown-photos',
              apply: 'build',
              resolveId: {
                order: 'pre',
                handler(source, importer) {
                  // series.ts asks for every photo in every folder. Anyone else who imports one is a page that shows it.
                  if (!importer?.endsWith('/src/lib/series.ts')) return;
                  const [folder, file] = source.split('/').slice(-2);
                  if (folder && file && isPicture(file) && !isShown(folder, file)) return EMPTY;
                },
              },
              load: (id) => (id === EMPTY ? 'export default undefined;' : undefined),
            },
          ],
        },
      });
    },
    'astro:build:done': async ({ dir }) => {
      const site = fileURLToPath(dir);
      const problems: string[] = [];
      const publicDir = where.contactsheetPublic ?? 'public';
      // The files Vite read from outside src/, by their path from the site's folder, as src/ is named.
      const known = [...read].map((path) => relative(process.cwd(), path)).filter((path) => path !== 'src' && !path.startsWith(`src${sep}`));
      // A page or stylesheet is taken out after every check has read it.
      const texts = new Set<string>();
      const later = (path: string) => texts.add(path);
      const taken = takeOut('src', site, { publicDir, known, remove: later });
      // Each picture once, with every file it was published as or written into.
      const each = (found: Taken[]) => {
        const all = new Map<string, { copies: string[]; texts: string[]; said?: Traces }>();
        for (const { original, copy, inText, said } of found) {
          const key = `${original || copy}\0${said?.verdict}\0${said?.what}`;
          const entry = all.get(key) ?? { copies: [], texts: [], said };
          all.set(key, entry);
          if (!original) continue;
          (inText ? entry.texts : entry.copies).push(copy);
        }
        return [...all].map(([key, { copies, texts, said }]) => ({ name: key.split('\0')[0]!, copies, texts, said }));
      };
      const places = ({ copies, texts }: { copies: string[]; texts: string[] }) => [copies.length ? `as ${names(copies)}` : '', texts.length ? `in the text of ${names(texts)}` : ''].filter(Boolean);
      const fromSource = each(taken.filter(({ said }) => !said));
      if (fromSource.length) {
        problems.push(
          'The build published these pictures unchanged, with anything a camera wrote into them. It has removed them from the output:\n' +
            fromSource.map((entry) => `  ${[entry.name, ...places(entry)].join(', ')}\n`).join('') +
            'Show a picture with ![alt text](./photo.jpg) or <Image>, which make a smaller copy. Or put a smaller copy without the place and the camera in public/ and use that. Import only the pictures a page shows.',
        );
      }
      const elsewhere = each(taken.filter(({ said }) => said)).sort((one, other) => (one.name < other.name ? -1 : 1));
      if (elsewhere.length) {
        const kinds = new Set(elsewhere.map(({ said }) => said!.verdict));
        // A copy whose file the build doesn't know is named by itself, in the folder Astro builds into.
        const out = relative(process.cwd(), site) || '.';
        const named = (entry: (typeof elsewhere)[number]) =>
          entry.copies.length || entry.texts.length ? [entry.name, ...places(entry)].join(', ') : `${join(out, entry.name)}${taken.some(({ copy, inText }) => inText && copy === entry.name) ? ', which has such a picture in its text' : ''}`;
        const what = ({ verdict, what }: Traces) => (verdict === 'raw' ? ': a raw camera file' : verdict === 'unknown' ? `: ${what}` : '');
        problems.push(
          `Astro published these pictures as they are, and they say where they were taken or which camera took them${kinds.has('unknown') ? ", or the build can't read what they have in them" : ''}. The build has taken them out of the output:\n` +
            elsewhere.map((entry) => `  ${named(entry)}${what(entry.said!)}\n`).join('') +
            ['Show a photo with <Image>, which makes a copy without the place and the camera. Or put such a copy in public/ and use that.', kinds.has('unknown') ? "For a picture the build can't read, save it again without metadata, or as a JPEG." : '', kinds.has('raw') ? 'Use a JPEG copy of a raw camera file.' : ''].filter(Boolean).join(' '),
        );
      }
      const folder = relative(process.cwd(), publicDir) || '.';
      const list = (paths: string[]) => paths.map((path) => `  ${join(folder, path)}\n`).join('');
      const { found: marked, raw, unknown, sidecars, svgs } = checkPublic(publicDir, site);
      if (marked.length) {
        problems.push(
          'These pictures in public/ say where they were taken or which camera took them, and Astro publishes public/ as it is. The build has taken them out of the output:\n' +
            list(marked) +
            'Put a copy without the place and the camera in the place of each one. A photo that a page shows can go in src/ instead, shown with ![alt text](./photo.jpg) or <Image>, which make copies without them.',
        );
      }
      if (sidecars.length) {
        problems.push(
          'These XMP sidecars in public/ say where their photos were taken or which camera took them, and Astro publishes public/ as it is. The build has taken them out of the output:\n' +
            list(sidecars) +
            "The site doesn't use XMP sidecars, so delete them.",
        );
      }
      const reason = ({ verdict, svg, what }: Said) =>
        svg === 'compressed' ? "a compressed SVG, which the build can't look inside" : verdict === 'unknown' ? `a photo it holds has ${what}, which the build can't read` : svg === 'metadata' ? 'in its metadata' : 'in a photo it holds';
      const fromSrc = checkSvgs(site, publicDir, 'src', { known, remove: later });
      for (const text of texts) rmSync(text, { force: true });
      const svgLines = [
        ...svgs.map(({ path, said }) => `  ${join(folder, path)}: ${reason(said)}\n`),
        ...fromSrc.map(({ path, copies, texts, inText, said }) => {
          const places = [copies.length ? `as ${names(copies)}` : '', texts.length ? `in the text of ${names(texts)}` : '', inText ? 'which has an SVG in its text' : ''].filter(Boolean);
          return `  ${[path, ...places].join(', ')}: ${reason(said)}\n`;
        }),
      ].sort();
      if (svgLines.length) {
        const kinds = [...svgs, ...fromSrc].map(({ said }) => (said.svg === 'compressed' ? 'compressed' : said.verdict === 'unknown' ? 'unread' : said.svg));
        const advice = {
          metadata: 'Save each SVG that has metadata again without it.',
          photo: 'For a photo it holds, put in a copy without the place and the camera, saved as a JPEG, which the build can read.',
          unread: "For a photo it holds that the build can't read, save the photo again without metadata, or as a JPEG, and put that in the SVG instead.",
          compressed: 'Save a compressed SVG as a plain SVG, which the build can read.',
        };
        const unchecked = kinds.includes('unread') || kinds.includes('compressed');
        problems.push(
          `These SVG files say where they were taken or which camera took them, ${unchecked ? "or the build can't check them," : 'in their metadata or in a photo they hold,'} and Astro publishes an SVG as it is. The build has taken them out of the output:\n` +
            svgLines.join('') +
            Object.entries(advice).filter(([kind]) => kinds.includes(kind as keyof typeof advice)).map(([, text]) => text).join(' '),
        );
      }
      if (raw.length) {
        problems.push(
          'These files in public/ are raw camera files, which say which camera took them, and Astro publishes public/ as it is. The build has taken them out of the output:\n' +
            list(raw) +
            'Put a JPEG copy without the place and the camera in the place of each one.',
        );
      }
      if (unknown.length) {
        problems.push(
          "The build can't read what these pictures in public/ have in them, to check for where they were taken or which camera took them, and Astro publishes public/ as it is. The build has taken them out of the output:\n" +
            unknown.map(({ path, what }) => `  ${join(folder, path)}: ${what}\n`).join('') +
            'Save each one again without metadata, or save it as a JPEG, which the build can read.',
        );
      }
      if (problems.length) throw new Error(problems.join('\n'));
      const shared = await share();
      if (shared.problem) warn(shared.problem);
      deadLinks(site).forEach(warn);
    },
  },
};
