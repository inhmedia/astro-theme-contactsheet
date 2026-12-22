// @ts-check
import { readdirSync, readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { baseLinks, pathWithoutBase, readBase } from './src/lib/base-links.mjs';
import { privateOriginals } from './src/lib/originals.ts';
import { scrollableTables } from './src/lib/scrollable-tables.mjs';
import { slug } from './src/lib/slug.ts';
import { site } from './src/site.config.ts';

/**
 * Pages whose frontmatter sets `noindex: true` stay out of the sitemap.
 * The sitemap integration only sees URLs, so we read the frontmatter here.
 */
function noindexPaths() {
  const paths = new Set();
  const scan = (/** @type {string} */ dir, /** @type {(name: string) => { file: string, path: string } | null} */ find) => {
    let names = [];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      const page = find(name);
      if (!page) continue;
      let source = '';
      try {
        source = readFileSync(`${dir}/${page.file}`, 'utf8');
      } catch {
        continue; // A folder without an index.md isn't a series.
      }
      const frontmatter = source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      if (/^noindex:\s*true\s*(#.*)?$/m.test(frontmatter)) paths.add(page.path);
    }
  };
  scan('./src/content/series', (name) => ({ file: `${name}/index.md`, path: `/work/${slug(name)}/` }));
  scan('./src/content/pages', (name) => (/\.mdx?$/.test(name) ? { file: name, path: `/${slug(name.replace(/\.mdx?$/, ''))}/` } : null));
  return paths;
}

const excluded = noindexPaths();

// https://astro.build/config
export default defineConfig({
  site: site.url,
  trailingSlash: 'always',
  markdown: {
    processor: satteri({ hastPlugins: [baseLinks, scrollableTables] }),
  },
  integrations: [
    readBase,
    privateOriginals,
    mdx(),
    sitemap({
      filter: (page) => !excluded.has(decodeURI(pathWithoutBase(page))),
    }),
  ],
  fonts: [
    // The latin-ext files hold letters such as Ł and ő. Browsers fetch them only for a page that has one.
    {
      // One variable file covers every weight the theme uses.
      provider: fontProviders.fontsource(),
      name: 'Host Grotesk',
      cssVariable: '--font-host-grotesk',
      weights: ['300 800'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Helvetica Neue', 'Arial', 'sans-serif'],
    },
    {
      // The numbers and film name on the edge of the film.
      provider: fontProviders.fontsource(),
      name: 'Sometype Mono',
      cssVariable: '--font-sometype-mono',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['ui-monospace', 'Menlo', 'monospace'],
    },
  ],
});
