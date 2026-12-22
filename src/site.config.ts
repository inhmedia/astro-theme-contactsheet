/**
 * Contactsheet: site settings.
 *
 * Everything a photographer changes lives here: names, the text on the home
 * page, the film edge, contact details and the footer. Photos live in
 * `src/content/series/`, and pages such as About in `src/content/pages/`.
 * You can delete a setting marked with a question mark in the list below.
 */
import { complete } from './lib/settings.ts';

export interface NavLink {
  label: string;
  /** A path in this site ("/prints/") or a full address. */
  href: string;
}

/** A short block of text beside the introduction on the home page. */
export interface Note {
  title: string;
  text: string;
  /** Makes the title a link. */
  href?: string;
  /** Adds your email address, or a link to the contact form, after the text. */
  contact?: boolean;
}

export interface SiteConfig {
  /** Name of the site, shown large on the home page. Used in title tags and the feed. */
  title: string;
  /** The line under the name. */
  tagline?: string;
  /** Default meta description, 160 characters or fewer. */
  description: string;
  /** Production URL, no trailing slash. */
  url: string;
  /** BCP 47 locale, e.g. "en-US" or "en-GB". */
  locale: string;
  /** The photographer. Search engines and Google Images show this name as the creator of every photo. */
  author: { name: string; roles?: string[] };
  /** Links under the name, in order. */
  nav?: NavLink[];
  film?: {
    /** Printed on the edge of the film. A series can set its own. Leave empty for none. */
    edgeText?: string;
    /** The line above the strips, beside the drawn circle. Leave empty for none. Hidden when no photo is circled. */
    key?: string;
  };
  home?: {
    /** One large sentence after the contact sheet. Leave empty for none. */
    lead?: string;
    notes?: Note[];
  };
  contact?: {
    /** Shown on the contact page and in notes. Leave empty to hide it. */
    email?: string;
    /**
     * Address your form provider gives you (Formspree, Basin and others). When
     * set, the contact page shows a form that posts there.
     */
    form?: string;
  };
  /** Footer line and the notice attached to every photo. {year} becomes the current year. */
  copyright: string;
  /** Your licensing terms. Google Images links to this page from each photo. Set null for none. */
  licensePage?: NavLink | null;
  /** Your profiles elsewhere: footer links, and `sameAs` in structured data. */
  social?: NavLink[];
  /** The picture for shared pages that have none of their own, in `public/`, and its alt text. Shared links show it best at 1200 by 630. */
  defaultImage: { src: string; alt: string };
  /** Footer credit: "Theme: Contactsheet by PixelRaider". Set to false to remove it. */
  credit?: boolean;
}

export const site = complete({
  title: 'Juno Aldaine',
  tagline: 'Mostly black and white photographs of buildings, water and still life.',
  description: 'Photographs of buildings, water and still life by Juno Aldaine, shown as contact sheets with the finals circled. Prints in editions of 15.',
  url: 'https://junoaldaine.example',
  locale: 'en-US',
  author: { name: 'Juno Aldaine', roles: ['Photographer'] },
  nav: [
    { label: 'Work', href: '/#sheet' },
    { label: 'Prints', href: '/prints/' },
    { label: 'About', href: '/about/' },
    { label: 'Contact', href: '/contact/' },
  ],
  film: {
    edgeText: 'LUMEN 400',
    key: 'Circled frames are the finals. Pick any frame to enlarge it.',
  },
  home: {
    lead: 'I show the full strip for each series, including the frames I didn’t pick.',
    notes: [
      {
        title: 'Prints',
        text: 'Silver gelatin and chromogenic, in editions of 15. The price is $240 for 11 by 14 inches and $410 for 16 by 20.',
        href: '/prints/',
      },
      { title: 'Commissions', text: 'I take architecture and still life commissions.', contact: true },
    ],
  },
  contact: {
    email: 'studio@junoaldaine.example',
    form: '',
  },
  copyright: '© {year} Juno Aldaine',
  licensePage: { label: 'Licensing', href: '/licensing/' },
  social: [
    // { label: 'Mastodon', href: 'https://example.social/@juno' },
  ],
  defaultImage: {
    src: '/og-default.png',
    alt: 'Strips of film with five frames circled in red',
  },
  credit: true,
});
