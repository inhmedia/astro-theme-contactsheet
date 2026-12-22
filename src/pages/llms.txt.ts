/**
 * llms.txt: a plain-text map of the site for language models
 * (https://llmstxt.org). The series with their descriptions, then the pages.
 */
import type { APIRoute } from 'astro';
import { getPages, getSeries } from '../lib/series';
import { list } from '../lib/text';
import { absolute, paths } from '../lib/urls';
import { site } from '../site.config';

export const GET: APIRoute = async ({ site: origin }) => {
  const url = (path: string) => absolute(path, origin ?? site.url);
  const series = (await getSeries()).filter((item) => !item.noindex);
  const pages = (await getPages()).filter((page) => !page.data.noindex).sort((a, b) => a.id.localeCompare(b.id));
  const role = list(site.author.roles).toLowerCase();

  const lines = [`# ${site.title}`, '', `> ${site.description}`, ''];
  if (role) lines.push(`${site.author.name}, ${role}.`, '');
  if (series.length) {
    lines.push('## Series', '');
    for (const item of series) lines.push(`- [${item.title}](${url(item.path)}): ${item.description} ${item.years}, ${item.photos.length} ${item.photos.length === 1 ? 'photo' : 'photos'}.`);
    lines.push('');
  }
  lines.push('## Optional', '');
  for (const page of pages) lines.push(`- [${page.data.title}](${url(paths.page(page.id))})${page.data.description ? `: ${page.data.description}` : ''}`);
  lines.push(`- [RSS feed](${url(paths.feed())}): new series`, '');

  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
