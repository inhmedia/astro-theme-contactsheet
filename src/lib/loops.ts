/** The red circles: three drawn by hand, used in turn so no two neighbors look stamped. */
export const LOOPS = [
  'M16 14C48-5 104 3 97 45S38 101 9 80 1 20 52 6',
  'M88 10C54-6-4 8 3 50s62 54 88 32S104 14 40 4',
  'M10 26C28-6 100-4 98 42S52 104 16 86-2 36 22 14',
];

/**
 * Which circle each final gets. Pass the frames of every series in page order:
 * the circle then depends on the list alone, so a photo has the same one on
 * every page and in every build.
 */
export function loops(frames: { id: string; final: boolean }[]): Map<string, number> {
  return new Map(frames.filter((frame) => frame.final).map((frame, index) => [frame.id, index % LOOPS.length]));
}
