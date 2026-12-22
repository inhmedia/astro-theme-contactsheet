# Contactsheet

A free Astro theme for photographers. Every series is shown as a strip of film with its
frame numbers on the edge, the photos you picked are circled in red, and any frame opens in
one large frame at the top of the page. Photos are never cropped: a portrait or square
picture sits whole on the black of the film. The text is set in Host Grotesk, and the film
edge in Sometype Mono.

The demo is the portfolio of **Juno Aldaine**, a fictional photographer. Replace it with
your own work.

Made by [PixelRaider](https://pixelraider.com/themes/contactsheet/).

## Features

- Home page with one enlarged frame and a strip for each series. A series with more than
  six photos shows the six frames in a row with the most circled ones, and links to the rest.
- Series pages with every frame, a caption for each photo, your text, and links to the
  previous and next series
- Previous and Next, the arrow keys, and an address for every frame, such as
  `/work/arcade/#arcade-9`, that you can send to someone
- Works without JavaScript: each frame links to its photo on the series page, which then
  shows every photo at a good size with its caption
- Add a series by adding a folder. Portrait, landscape and square photos mix freely, photos
  turned by a phone come out upright, and `IMG_2` comes before `IMG_10`.
- Pages for prints, about, contact and licensing, with a contact form if you want one
- Image data for Google Images on every photo on the film: creator, credit, copyright and
  license page
- SEO head on every page: title pattern, description fallback, canonical URL, Open Graph,
  Twitter card and a linked JSON-LD graph (WebSite, Person, ImageGallery, ImageObject,
  BreadcrumbList). Each series is shared with its first circled photo, uncropped.
- RSS with a picture for each series, sitemap, `robots.txt`, `llms.txt` and a 404 page
- Fonts self-hosted at build time through Astro's fonts API, and no requests to other sites
- One script of about 2 KB, only on the pages with an enlarged frame

## Quick start

```sh
npm create astro@latest -- --template inhmedia/astro-theme-contactsheet
cd your-project
npm install
npm run dev
```

You need Node 22.23.4 or newer. `.nvmrc` pins Node 24.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server at `http://localhost:4321` |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves `dist/` locally |
| `npm run check` | Type-checks the project with `astro check` |
| `npm run photos` | Makes the demo photos again (see "The demo photos") |

## Adding a series

1. Make a folder in `src/content/series/`. Its name becomes the address: `night-ferry` is
   served at `/work/night-ferry/`.
2. Put your photos in it, as JPEG, PNG, WebP or AVIF.
3. Add an `index.md` with a title, a description and a date:

```yaml
---
title: Night ferry
description: The last crossing of the day, photographed over one winter.
date: 2026-02-14
---
```

That's enough to publish. Every photo in the folder is used, in the order of the file
names. The build then asks you for alt text, which you add with `photos`:

```yaml
---
title: Night ferry                 # required; title tag and H1
heading: The night ferry           # optional; when the H1 should differ from the title
description: The last crossing…    # required; shown on the page and in meta tags
date: 2026-02-14                   # required; newest series come first
years: 2025 to 2026                # optional; shown in place of the year of the date
roll: 412                          # optional; printed on the film edge
firstFrame: 7                      # optional; number of the first frame, 1 without it
edgeText: LUMEN 400                # optional; replaces the film name from site.config.ts
finals: [deck.jpg]                 # optional; the photos to circle
photos:                            # optional; which photos to show, in this order
  - file: deck.jpg
    alt: Two passengers asleep on a bench on the upper deck   # required for a listed photo
    caption: January 11, 11:40 p.m.                           # optional
  - file: ramp.jpg
    alt: Cars waiting on the ramp in the rain
noindex: false                     # optional; keeps it out of search engines and the sitemap
draft: false                       # optional; true shows it only in npm run dev
---

Text about the series goes here. You can leave it out.
```

- An optional field with nothing after the colon counts as left out, and so does an empty
  list item.
- The build stops with the file's name when `finals` or `photos` lists a file that isn't in
  the folder, or when a listed photo has no `alt`.
- A series opens on its first circled photo, or on its first frame when nothing is circled.
  The same photo is used when someone shares the page.
- There are three drawings of the red circle, handed out in page order, so neighbors differ
  and a photo keeps its circle from one build to the next.
- iPhone photos in HEIC format can't be shown on the web. Export them as JPEG.
- The build log has a line for each photo in the folder of a series that's in a format the
  theme can't use, such as HEIC, GIF, TIFF or raw. It also has one for a folder of photos in
  `src/content/series/` without an `index.md`, and for each photo put straight into
  `src/content/series/`. It doesn't look in drafts or in folders inside a series.

### Photo sizes

Save photos about 1,800 to 2,400 pixels on the long side. The theme makes WebP copies in
several sizes, up to 1,800 pixels wide, and never enlarges a small photo. The files you put
in the folder aren't published as they are. The RSS feed and share cards use smaller JPEG
copies.

A photo you leave out of `photos`, or one in a draft, stays off the site unless a page shows
it. The copies don't have the place, the camera or anything else that was stored in the
file. If a picture from `src/` ends up in `dist/` unchanged, the build takes it out and
stops. Vite can also write a picture into a page or a stylesheet as a `data:` address: one
under 4 KB that a page of your own uses through `?url` or CSS `url()`, or one of any size
through `?inline`. A page or stylesheet with a picture from `src/` written into it is taken
out too, and the build stops. It names each picture once, with every file it was found in.
Through `?url` or `url()`, Vite writes a picture with the place or the camera in it, or one
the build can't read, as a file of its own, which the build checks.

A picture from outside `src/`, such as one a page of your own imports from another folder,
gets the same checks as a picture in `public/` (see below). When it has the place or the
camera in it, is a raw camera file or has metadata the build can't read, the build takes it
out of `dist/`, as a file or with the page or stylesheet it was written into, and stops. The
message names the file it came from, or the copy in `dist/` when the build can't tell.

A link to a photo file in `src/`, such as `[Full size](./ferry.jpg)`, doesn't work, and the
build names the page it's on. Export a smaller copy without the place and the camera, put it
in `public/` and write `[Full size](/ferry.jpg)`. A copy made with `sips` on a Mac keeps
both. Files in `public/` are published as they are, symlinked folders in it too, so the
build also stops, and takes the file out of `dist/`, for a picture there that:

- is the same file as one in `src/`;
- has the place, the camera's make or model, or the serial number of the camera or lens in
  its EXIF, XMP or IPTC;
- is a raw camera file, such as `.dng`, `.cr3`, `.nef` or `.pef`;
- has its metadata packed where the build can't read it. GIMP and ImageMagick write EXIF in
  hex into a PNG text chunk, and sharp and libvips compress the XMP in a PNG.

A picture is known by its first bytes, whatever its name or folder, so `IMG_0001.jpg_original`,
`a.jpg.bak`, `.THM`, `.MPO` and a file with no ending count. An XMP sidecar (`.xmp`) counts
as its photo, and the message says to delete it, since the site doesn't use it. Only the
first bytes of other files are read. A copyright, the photographer's name, the camera
owner's name, the software and dates are fine.

Astro publishes an SVG as it is, from `public/`, and from `src/` or another folder when a
page shows it, in Markdown, with `<Image>` or as a component, which writes it into the page.
A page of your own that uses one through `?inline`, or one under 4 KB through `?url` or CSS
`url()`, has it written into the page or its stylesheet as a `data:` address. Illustrator
can keep XMP metadata in an SVG, and Inkscape puts a photo you add into the file itself. So
the build also stops, and takes the file, the page or the stylesheet out of `dist/`, for an
SVG whose metadata has the place or the camera's make, model or serial number, or that holds
a photo that does, or one the build can't read. Through `?url` or `url()`, such an SVG goes
out as a file of its own. The build names each SVG once, by the file it came from when it
finds it, with where Astro wrote it and why. A compressed SVG (`.svgz`) in `public/` can't
be read, so it stops too, and the build says to save it as a plain SVG.

What the build can't see or doesn't check:

- The build reads pictures and SVG files only. PDFs made from photos, videos and archives
  such as `.zip` can hold a phone's position or a whole photo, and the `.json` file Google
  Takeout puts beside each photo holds the place it was taken. Astro publishes those in
  `public/` as they are, so look at them before you put them there.
- A picture from outside `src/` without the place or the camera in it is published as it
  is, since the build compares only the files in `src/` with what it publishes. Keep your
  photos in `src/`: one from there that a page of your own publishes unchanged stops the
  build.
- `npm run dev` doesn't run the checks, and serves the files in `public/` as they are. They
  run with `npm run build`, which writes `dist/`.

The enlarged frame keeps its place on the page. It's landscape when more than half of the
photos on the page are, and taller otherwise.

## Pages

Standalone pages live in `src/content/pages/` and are served at `/<file-name>/`.

```yaml
---
title: Prints                       # required
heading: Prints and prices          # optional; when the H1 should differ from the title
description: Sizes, prices…         # optional; shown under the heading and in meta tags
image: ../series/arcade/arcade-9.jpg   # optional; a photo above the text, never cropped
imageAlt: A row of arches…          # required with image
imageCaption: Arcade, frame 9       # optional
finals: true                        # optional; a strip of every circled photo above the text
contact: true                       # optional; the form and email address after the text
about: true                         # optional; marks the page as an AboutPage for search engines
noindex: false                      # optional
draft: false                        # optional
---
```

## Configuration

Every site-wide setting is in `src/site.config.ts`:

| Field | Used for |
| --- | --- |
| `title` | The large name on the home page, title tags, the feed |
| `tagline` | The line under the name |
| `description` | Meta description for pages that have none of their own |
| `url` | Production URL with no trailing slash. Canonical URLs, RSS and the sitemap use it |
| `locale` | `<html lang>`, e.g. `en-GB` |
| `author` | Your name and roles. Search engines show the name as the creator of every photo |
| `nav` | The links under the name |
| `film.edgeText` | The film name on the edge of every strip. Leave it empty for none |
| `film.key` | The line that explains the red circles. Hidden when nothing is circled |
| `home.lead` | One large sentence after the contact sheet. Leave it empty for none |
| `home.notes` | Short texts beside it, such as prints and commissions |
| `contact.email` | Shown on the contact page and in notes. Leave it empty to hide it |
| `contact.form` | The address your form provider gives you. When set, the contact page has a form |
| `copyright` | The footer line and the notice on every photo. `{year}` becomes the current year |
| `licensePage` | Your licensing terms, linked in the footer and from every photo's data. `null` for none |
| `social` | Footer links to your profiles, also used as `sameAs` |
| `defaultImage` | The picture for shared pages that have none of their own, in `public/`, and its alt text. Shared links show it best at 1200×630. The build warns when the file isn't there |
| `credit` | The footer theme credit (see below) |

A setting you delete counts as empty. The exceptions are `title`, `description`, `url`,
`locale`, `author.name`, `copyright` and `defaultImage`: the build stops when one is missing.

When you change `url`, also update the `Sitemap:` line in `public/robots.txt`.

### Google Images and licensing

Each photo on the film, on the home page, a series page or a strip of finals, carries your
name, credit line, copyright notice and the address of your license page as structured data.
Google can show these next to the photo, with a "Licensable" badge. The photo at the top of
a page such as About has none, because someone else may have taken it.
`src/content/pages/licensing.md` holds demo terms: write your own, or set
`licensePage: null` and delete the page.

## The demo photos

The demo photos aren't photographs. `scripts/render/` holds a small ray tracer in C that
renders all 38, and `npm run photos` runs it. It needs a C compiler and takes about 70
minutes of processor time. **They're for the demo only**, and your own photos don't need the
script. Delete `scripts/`, the `"photos"` line in `package.json` that runs it, and the demo
folders in `src/content/series/` when you start. The about page uses a photo from `kitchen`,
so change its `image` too.

Swap `public/favicon.svg` and `public/og-default.png` for your own as well.

## Customizing tokens

Every color, font, size and space is a token in `src/styles/tokens.css`. Colors are OKLCH:

```css
--color-table: oklch(96.5% 0.004 220);  /* the page */
--color-film: oklch(15.5% 0.008 70);    /* the film and the enlarged frame */
--color-marker: oklch(60% 0.225 28);    /* the circles */
```

- Keep `--color-ink` and `--color-muted` at 4.5:1 or more against `--color-table`, and
  `--color-edge` at 4.5:1 against `--color-film`.
- To change fonts, edit the `fonts` entries in `astro.config.mjs` and point
  `--font-display`, `--font-body` and `--font-edge` at the new CSS variables.
- Share cards have the black of the film around the photo. If you change `--color-film`,
  change `FILM` in `src/pages/og/[slug].jpg.ts` to match.
- Long names and titles are set smaller when their longest word wouldn't fit the column.

Components only use tokens. There are no color values in the other style sheets.

## Deployment

The build is fully static, so `dist/` runs on any static host. Set `url` in
`src/site.config.ts` first, because canonical URLs, the sitemap and RSS all use it.

- **Cloudflare Pages:** build command `npm run build`, output directory `dist`. Set the
  `NODE_VERSION` environment variable to `24`.
- **Netlify:** build command `npm run build`, publish directory `dist`. Netlify reads
  `.nvmrc`.
- **Vercel:** choose the Astro framework preset. It builds to `dist` with no extra
  settings.

All three serve `dist/404.html` for missing pages.

**A site in a subfolder:** for an address like `https://example.com/photos/`, add
`base: '/photos'` to `astro.config.mjs`. Menus, feeds, the sitemap and the links and images
in your Markdown follow it. Links you write as HTML tags don't, so include the folder in
those.

## Removing the credit

Set `credit: false` in `src/site.config.ts` to remove the "Theme: Contactsheet by
PixelRaider" footer link completely.

## License

MIT © 2026 PixelRaider (Ian Howells). See [LICENSE](./LICENSE). The demo copy and demo
photos are yours to replace. Juno Aldaine and everyone else named in the demo are fictional.
