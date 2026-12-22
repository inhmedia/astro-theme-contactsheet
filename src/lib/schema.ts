/**
 * JSON-LD helpers. Every node gets a stable `@id` so the graph links up:
 * WebSite → Person → page. A series page is an ImageGallery, and each photo in
 * it an ImageObject that names its creator, credit, copyright and license.
 */
import { site } from '../site.config';
import type { Shown } from './pictures';
import type { Series } from './series';
import { copyright } from './text';
import { absolute, paths } from './urls';

type Node = Record<string, unknown>;

export const ids = {
  website: (origin: URL) => `${absolute('/', origin)}#website`,
  person: (origin: URL) => `${absolute('/', origin)}#person`,
  webpage: (canonical: string) => `${canonical}#webpage`,
  breadcrumb: (canonical: string) => `${canonical}#breadcrumb`,
};

export function websiteNode(origin: URL): Node {
  return {
    '@type': 'WebSite',
    '@id': ids.website(origin),
    url: absolute('/', origin),
    name: site.title,
    description: site.description,
    inLanguage: site.locale,
    publisher: { '@id': ids.person(origin) },
  };
}

export function personNode(origin: URL): Node {
  const { name, roles } = site.author;
  return {
    '@type': 'Person',
    '@id': ids.person(origin),
    name,
    url: absolute('/', origin),
    ...(roles.length ? { jobTitle: roles.join(', ') } : {}),
    ...(site.contact.email ? { email: site.contact.email } : {}),
    ...(site.social.length ? { sameAs: site.social.map((link) => link.href) } : {}),
  };
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbNode(canonical: string, crumbs: Crumb[], origin: URL): Node {
  return {
    '@type': 'BreadcrumbList',
    '@id': ids.breadcrumb(canonical),
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absolute(crumb.path, origin),
    })),
  };
}

/** The photos on a page's film. Each names the file in that photo's `src`, so the data and the picture match. */
export function photoNodes(photos: Shown[], origin: URL): Node[] {
  const license = site.licensePage && absolute(site.licensePage.href, origin);
  return photos.map((photo) => ({
    '@type': 'ImageObject',
    '@id': absolute(photo.path, origin),
    url: absolute(photo.path, origin),
    contentUrl: new URL(photo.large.src, origin).toString(),
    width: photo.large.width,
    height: photo.large.height,
    name: `${photo.title}, frame ${photo.number}`,
    description: photo.alt,
    ...(photo.caption ? { caption: photo.caption } : {}),
    creator: { '@id': ids.person(origin) },
    creditText: site.author.name,
    copyrightNotice: copyright,
    ...(license ? { license, acquireLicensePage: license } : {}),
  }));
}

/** What the home page lists: each series by its page's `@id`. */
export const galleryNode = (series: Series, origin: URL): Node => ({
  '@type': 'ImageGallery',
  '@id': ids.webpage(absolute(paths.series(series.id), origin)),
  url: absolute(paths.series(series.id), origin),
  name: series.title,
});
