/**
 * The photo series, ready for the pages: sorted, with their pictures found,
 * numbered and circled. Every page reads the same list.
 */
import { basename, dirname } from 'node:path';
import type { ImageMetadata } from 'astro';
import { type CollectionEntry, getCollection } from 'astro:content';
import { site } from '../site.config';
import { ADVICE, strays, unusable, warn } from './folders';
import { type Frame, frames } from './frames';
import { loops } from './loops';
import { place, year } from './text';
import { paths } from './urls';

export interface Photo extends Frame<ImageMetadata> {
  /** The original, as a path from the project's folder. */
  file: string;
  /** Name of the series. */
  title: string;
  /** "Roll 412, frame 12". */
  place: string;
  /** The photo's own address: its series page and its id. */
  path: string;
  /** Which of the drawn circles goes on it, for a final. */
  loop?: number;
  roll?: string;
  edgeText: string;
}

export interface Series {
  id: string;
  title: string;
  heading: string;
  description: string;
  date: Date;
  /** "2025 to 2026, roll 398". */
  meta: string;
  years: string;
  roll?: string;
  edgeText: string;
  path: string;
  photos: Photo[];
  finals: Photo[];
  /** The first final, or the first frame when nothing is circled. */
  cover: Photo;
  noindex: boolean;
  entry: CollectionEntry<'series'>;
}

const ROOT = 'src/content/series';

/** In a build, a photo that no series shows is undefined. See originals.ts. */
const pictures = import.meta.glob<ImageMetadata | undefined>('/src/content/series/*/*.{[jJ][pP][gG],[jJ][pP][eE][gG],[pP][nN][gG],[wW][eE][bB][pP],[aA][vV][iI][fF]}', {
  eager: true,
  import: 'default',
});

/** What Astro can resize. A file can be something else than its name says. */
const FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'tiff'];

function open(entry: CollectionEntry<'series'>): Omit<Series, 'photos' | 'finals' | 'cover'> & { photos: (Frame<ImageMetadata> & { file: string })[] } {
  const { data } = entry;
  const folder = dirname(entry.filePath ?? '');
  const images = new Map(Object.entries(pictures).filter(([file]) => dirname(file) === `/${folder}`).map(([file, image]) => [basename(file), image]));

  const files = new Map([...images].map(([name, image]) => [image, `${folder}/${name}`]));
  const others = unusable(folder);
  for (const file of others) warn(`${folder}/${file} can't be used. ${ADVICE}`);
  const photos = frames({ slug: entry.id, title: data.title, folder, images, unusable: others, firstFrame: data.firstFrame, finals: data.finals, photos: data.photos }).map((frame) => ({ ...frame, file: files.get(frame.image)! }));
  for (const { file, image } of photos) {
    if (!FORMATS.includes(image.format)) {
      throw new Error(`The series "${data.title}" can't use "${basename(file)}". It isn't a JPEG, PNG, WebP or AVIF photo inside. A HEIC photo from an iPhone stays HEIC when it's renamed, so export it as a JPEG.`);
    }
  }
  if (!data.photos?.length) {
    warn(`The series "${data.title}" has no alt text. List its photos under photos: in ${folder}/index.md, each with a file and an alt.`);
  }

  const years = data.years ?? year(data.date);
  return {
    id: entry.id,
    title: data.title,
    heading: data.heading ?? data.title,
    description: data.description,
    date: data.date,
    meta: data.roll ? `${years}, roll ${data.roll}` : years,
    years,
    roll: data.roll,
    edgeText: data.edgeText ?? site.film.edgeText,
    path: paths.series(entry.id),
    photos,
    noindex: data.noindex,
    entry,
  };
}

async function load(): Promise<Series[]> {
  strays(ROOT).forEach(warn);
  const entries = await getCollection('series', ({ data }) => import.meta.env.DEV || !data.draft);
  const opened = entries.map(open).sort((a, b) => b.date.valueOf() - a.date.valueOf() || a.title.localeCompare(b.title));
  const circles = loops(opened.flatMap((series) => series.photos));
  return opened.map((series) => {
    const photos: Photo[] = series.photos.map((frame) => ({
      ...frame,
      title: series.title,
      place: place(series.roll, frame.number),
      path: `${series.path}#${frame.id}`,
      loop: circles.get(frame.id),
      roll: series.roll,
      edgeText: series.edgeText,
    }));
    const finals = photos.filter((photo) => photo.final);
    return { ...series, photos, finals, cover: (finals[0] ?? photos[0])! };
  });
}

let ready: Promise<Series[]> | undefined;

/** Every series, newest first. In a build the list is made once. */
export function getSeries(): Promise<Series[]> {
  if (import.meta.env.DEV) return load();
  return (ready ??= load());
}

/** Every standalone page, without drafts. */
export function getPages(): Promise<CollectionEntry<'pages'>[]> {
  return getCollection('pages', ({ data }) => import.meta.env.DEV || !data.draft);
}
