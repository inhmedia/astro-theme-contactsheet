/** One item per series, newest first, with its first final as a picture. */
import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getSeries } from '../lib/series';
import { absolute, paths } from '../lib/urls';
import { site } from '../site.config';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async ({ site: base }) => {
  const origin = base ?? site.url;
  const series = await getSeries();
  return rss({
    title: site.title,
    description: site.description,
    site: absolute(paths.home(), origin),
    // The feed's own address, and picture tags that feed readers know.
    xmlns: { atom: 'http://www.w3.org/2005/Atom', media: 'http://search.yahoo.com/mrss/' },
    customData: `<language>${site.locale}</language><atom:link href="${absolute(paths.feed(), origin)}" rel="self" type="application/rss+xml"/>`,
    items: await Promise.all(
      series.map(async ({ title, description, date, path, cover }) => {
        const width = Math.min(1200, cover.image.width);
        const height = Math.round((width * cover.image.height) / cover.image.width);
        // Some feed readers still can't show WebP.
        const picture = await getImage({ src: cover.image, width, format: 'jpg', quality: 82 });
        const src = new URL(picture.src, origin).toString();
        return {
          title,
          description,
          pubDate: date,
          link: absolute(path, origin),
          content: `<p><img src="${escape(src)}" width="${width}" height="${height}" alt="${escape(cover.alt)}"></p><p>${escape(description)}</p>`,
          customData: `<media:content url="${escape(src)}" medium="image" type="image/jpeg" width="${width}" height="${height}"/><media:description>${escape(cover.alt)}</media:description>`,
        };
      }),
    ),
  });
};
