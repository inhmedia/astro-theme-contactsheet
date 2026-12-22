/**
 * The shapes of photos and of the frames they sit in. Photos are never cropped,
 * so a portrait photo covers only part of a frame's width. Saying so in `sizes`
 * lets the browser fetch a smaller file.
 */
interface Size {
  width: number;
  height: number;
}

/** Width divided by height: the strip, the enlarged frame, and its tall version on wide and narrow screens. */
const STRIP = 3 / 2;
const TALL_WIDE = 5 / 4;
const TALL_NARROW = 4 / 5;

/** The share of the frame's width a photo covers. */
const share = ({ width, height }: Size, frame: number) => Math.min(1, width / height / frame);
/** At most three decimals and no trailing zeros. */
const short = (value: number) => String(Number(value.toFixed(3)));

/** True when half the photos or more are portrait or square. The enlarged frame is then taller. */
export function isTall(photos: Size[]): boolean {
  return photos.length > 0 && photos.filter(({ width, height }) => height >= width).length * 2 >= photos.length;
}

/** `sizes` for a photo on a strip: three across, then six, then six beside the series name. */
export function stripSizes(photo: Size): string {
  const part = share(photo, STRIP);
  return `(min-width: 64rem) calc((100vw - 5rem) * ${short(part / 6)}), (min-width: 48rem) ${short(part * 16)}vw, ${short(part * 32)}vw`;
}

/** `sizes` for the enlarged frame, whose size on wide screens also depends on the window's height. */
export function stageSizes(photo: Size, tall: boolean): string {
  const wide = tall ? TALL_WIDE : STRIP;
  const narrow = tall ? TALL_NARROW : STRIP;
  const byHeight = tall ? '125vh - 11.25rem' : '150vh - 13.5rem';
  return `(min-width: 64rem) calc(min(77.5rem, 67vw, ${byHeight}) * ${short(share(photo, wide))}), calc((100vw - 2rem) * ${short(share(photo, narrow))})`;
}

/** Letters in the longest word. The styles make a heading smaller when that word wouldn't fit its column. */
export function letters(text: string): number {
  return Math.max(1, ...text.split(/\s+|(?<=-)/).map((word) => [...word].length));
}
