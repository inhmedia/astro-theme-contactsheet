/** Finds the files and folders in src/content/series/ that would be left out without a word, so the build can name them. */
import { existsSync, readdirSync } from 'node:fs';

const USABLE = /\.(jpe?g|png|webp|avif)$/i;
const UNUSABLE = /\.(hei[cf]|hif|tiff?|gif|jfif|jpe|bmp|jxl|jp2|psd|thm|mpo|3fr|ari|arw|bay|cap|cr2|cr3|crw|dcr|dcs|dng|drf|eip|erf|fff|gpr|iiq|k25|kdc|mdc|mef|mos|mrw|nef|nrw|orf|ori|pef|ptx|pxn|r3d|raf|raw|rw2|rwl|rwz|sr2|srf|srw|x3f)$/i;

export const ADVICE = 'Save it as a JPEG, with a name that ends in .jpg.';

export const isPicture = (file: string): boolean => USABLE.test(file) || UNUSABLE.test(file);

export const warn = (problem: string): void => console.warn(`[contactsheet] ${problem}`);

/** Pictures in a format the theme can't use. */
export const unusable = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).filter((file) => UNUSABLE.test(file)) : []);

/** A line about each folder that has photos and isn't a series, and each photo outside a folder. */
export function strays(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap((item) => {
    const { name } = item;
    if (!item.isDirectory()) return isPicture(name) ? `${root}/${name} isn't in the folder of a series, so it isn't on the site.` : [];
    const files = readdirSync(`${root}/${name}`);
    if (files.includes('index.md') || !files.some(isPicture)) return [];
    const text = files.find((file) => /^index\.\w+$/i.test(file));
    return text
      ? `${root}/${name}/ has photos but isn't on the site, because its text is in ${text}. Rename that file to index.md.`
      : `${root}/${name}/ has photos but no index.md, so it isn't on the site.`;
  });
}
