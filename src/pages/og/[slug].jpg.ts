/**
 * The picture a series is shared with: its first final, whole, on a 1200 by 630
 * card of film black. Sites that show the card would crop the photo itself.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getSeries } from '../../lib/series';

/** --color-film from tokens.css, which code outside the browser can't read. */
const FILM = '#0e0c09';

export const getStaticPaths = (async () => (await getSeries()).map((series) => ({ params: { slug: series.id }, props: { file: series.cover.file } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const card = await sharp(props.file)
    .autoOrient()
    .resize(1200, 630, { fit: 'contain', background: FILM })
    .flatten({ background: FILM })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(card), { headers: { 'Content-Type': 'image/jpeg' } });
};
