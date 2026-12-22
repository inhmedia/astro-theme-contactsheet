/** Completes src/site.config.ts, so deleting an optional setting is the same as leaving it empty. */
import type { SiteConfig } from '../site.config.ts';

export function complete(settings: SiteConfig) {
  const { author, defaultImage, film, home, contact } = settings;
  const needed = {
    title: settings.title,
    description: settings.description,
    url: settings.url,
    locale: settings.locale,
    'author.name': author?.name,
    copyright: settings.copyright,
    'defaultImage.src': defaultImage?.src,
    'defaultImage.alt': defaultImage?.alt,
  };
  for (const [name, value] of Object.entries(needed)) {
    if (!value) throw new Error(`src/site.config.ts has no ${name}. Every site needs one.`);
  }
  return {
    ...settings,
    tagline: settings.tagline ?? '',
    author: { name: author.name, roles: author.roles ?? [] },
    nav: settings.nav ?? [],
    film: { edgeText: film?.edgeText ?? '', key: film?.key ?? '' },
    home: { lead: home?.lead ?? '', notes: home?.notes ?? [] },
    contact: { email: contact?.email ?? '', form: contact?.form ?? '' },
    licensePage: settings.licensePage ?? null,
    social: settings.social ?? [],
    credit: settings.credit ?? false,
  };
}
