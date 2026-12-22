/**
 * Turns a series' folder of pictures into numbered frames. Kept free of Astro
 * imports so the tests can run it directly.
 */
import { ADVICE } from './folders.ts';

export interface PhotoEntry {
  file: string;
  alt?: string;
  caption?: string;
}

export interface SeriesInput<Image> {
  slug: string;
  title: string;
  /** Where the pictures are, for error messages. */
  folder: string;
  /** Every picture in the folder, by file name. One that isn't shown can be undefined. */
  images: Map<string, Image | undefined>;
  /** Names of the pictures in the folder in a format that can't be used. */
  unusable?: string[];
  firstFrame?: number;
  finals?: string[];
  photos?: PhotoEntry[];
}

export interface Frame<Image> {
  number: number;
  /** `<slug>-<number>`: the frame's part of the address. */
  id: string;
  image: Image;
  alt: string;
  caption?: string;
  final: boolean;
}

/** Accents can be stored in two ways that look the same. macOS and an editor often differ. */
export const clean = (file: string) => file.replace(/^\.\//, '').normalize('NFC');

/** A name without its ending or capitals, to find the file someone meant. */
const stem = (file: string) => clean(file).replace(/\.[^.]+$/, '').toLowerCase();

/** File names in the order a person expects: IMG_2 before IMG_10, and capitals don't matter. */
function byName(a: string, b: string): number {
  const key = (file: string) => file.replace(/\.[^.]+$/, '').toLowerCase().replace(/\d+/g, (digits) => digits.padStart(12, '0'));
  const [x, y] = [key(a), key(b)];
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : 1;
}

export function frames<Image>(series: SeriesInput<Image>): Frame<Image>[] {
  const { slug, title, folder, firstFrame = 1, unusable = [] } = series;
  const images = new Map([...series.images].map(([file, image]) => [clean(file), image]));
  const stop = (problem: string): never => {
    throw new Error(`The series "${title}" ${problem}`);
  };
  /** Stops for a file that isn't there, and names the one that was probably meant. */
  const missing = (file: string, field: string): never => {
    const like = (name: string) => stem(name) === stem(file);
    const [near, other] = [[...images.keys()].find(like), unusable.find(like)];
    const reason = near ? `the file is called "${near}".` : other ? `${other} can't be used. ${ADVICE}` : `that file isn't in ${folder}/.`;
    return stop(`lists "${file}" in ${field}, but ${reason}`);
  };

  if (!images.size) stop(`has no photos. Put some in ${folder}/, or set draft: true in its index.md.`);
  const photos: PhotoEntry[] = series.photos?.length
    ? series.photos.map((photo) => ({ ...photo, file: clean(photo.file) }))
    : [...images.keys()].sort(byName).map((file, index) => ({ file, alt: `${title}, frame ${firstFrame + index}` }));
  const finals = new Set((series.finals ?? []).map(clean));

  for (const file of finals) {
    if (!images.has(file)) missing(file, 'finals');
    if (!photos.some((photo) => photo.file === file)) stop(`lists "${file}" in finals, but not in photos.`);
  }

  return photos.map(({ file, alt, caption }, index) => {
    const image = images.get(file) ?? missing(file, 'photos');
    if (!alt?.trim()) stop(`has no alt text for "${file}". Add alt: to that photo in ${folder}/index.md.`);
    const number = firstFrame + index;
    return { number, id: `${slug}-${number}`, image, alt: alt!.trim(), ...(caption ? { caption } : {}), final: finals.has(file) };
  });
}

/** The run of `size` frames with the most finals: the earliest, when several have as many. */
export function mostFinals<T extends { final: boolean }>(photos: T[], size: number): T[] {
  let [best, most] = [0, -1];
  for (let start = 0; start === 0 || start + size <= photos.length; start++) {
    const finals = photos.slice(start, start + size).filter((photo) => photo.final).length;
    if (finals > most) [best, most] = [start, finals];
  }
  return photos.slice(best, best + size);
}
