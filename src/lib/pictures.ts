/** Makes the sizes of a photo at build time. No size is larger than the original. */
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import type { Photo } from './series';

const STRIP = [200, 400, 600];
const LARGE = [480, 800, 1200, 1800];
const QUALITY = 80;

export interface Picture {
  src: string;
  srcset: string;
  width: number;
  height: number;
}

async function picture(image: ImageMetadata, sizes: number[]): Promise<Picture> {
  const widths = [...new Set(sizes.map((width) => Math.min(width, image.width)))];
  const made = await Promise.all(widths.map(async (width) => ({ width, src: (await getImage({ src: image, width, format: 'webp', quality: QUALITY })).src })));
  const largest = made[made.length - 1]!;
  return {
    src: largest.src,
    srcset: made.map(({ src, width }) => `${src} ${width}w`).join(', '),
    width: largest.width,
    height: Math.round((largest.width * image.height) / image.width),
  };
}

/** For a frame on the film. */
const small = (image: ImageMetadata) => picture(image, STRIP);
/** For the enlarged frame. */
export const large = (image: ImageMetadata) => picture(image, LARGE);

/** A photo together with its picture files. */
export type Shown = Photo & { small: Picture; large: Picture };
export const withPictures = (photos: Photo[]): Promise<Shown[]> =>
  Promise.all(photos.map(async (photo) => ({ ...photo, small: await small(photo.image), large: await large(photo.image) })));
