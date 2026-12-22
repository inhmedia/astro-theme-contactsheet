// Support for `base` in astro.config.mjs, for a site that lives in a subfolder.
// Astro leaves the addresses in Markdown as you wrote them, so a link to
// `/about/` would leave the subfolder. This adds the base to them.

let base = '';

/** Reads the final `base`, including one passed as `astro build --base`. */
export const readBase = {
  name: 'contactsheet:read-base',
  hooks: {
    /** @param {{ config: import('astro').AstroConfig }} options */
    'astro:config:done': ({ config }) => {
      base = config.base.replace(/\/$/, '');
    },
  },
};

/** The path of a page address without the base, e.g. `/about/`. @param {string} address */
export function pathWithoutBase(address) {
  const { pathname } = new URL(address);
  return base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
}

/**
 * A Sätteri plugin (Astro's default Markdown processor) for links and images
 * whose address starts at the site root. Ones that already have the base stay.
 * @type {import('satteri').HastPluginDefinition}
 */
export const baseLinks = {
  name: 'contactsheet:base-links',
  element: {
    filter: ['a', 'img'],
    visit(node, ctx) {
      const key = node.tagName === 'a' ? 'href' : 'src';
      const address = node.properties[key];
      if (!base || typeof address !== 'string' || !/^\/(?!\/)/.test(address)) return;
      if (address === base || address.startsWith(`${base}/`)) return;
      ctx.setProperty(node, key, base + address);
    },
  },
};
