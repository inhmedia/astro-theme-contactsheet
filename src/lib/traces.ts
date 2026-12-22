/**
 * Whether a file in public/, or an SVG Astro publishes, says where a photo was
 * taken or which camera took it. Astro publishes public/ and SVGs as they are, so
 * the build reads the bytes, the same way the Hugo version does. A copyright, the
 * photographer's name, the software and dates are fine.
 */

export type Traces = {
  /** "found"; "raw" for a raw camera file, which always names the camera; "unknown" for metadata packed where the build can't read it; or "". */
  verdict: 'found' | 'raw' | 'unknown' | '';
  /** For "unknown", what the file has, such as a compressed PNG text chunk, or for an SVG, what the photo it holds has. */
  what: string;
  /** For an SVG, where it was found: in its metadata or in a photo it holds, which is also where what the build can't read is; or that it's compressed. */
  svg?: 'metadata' | 'photo' | 'compressed';
  /** Whether the file is an XMP sidecar. */
  sidecar?: boolean;
};

/** Endings of raw camera files. */
export const RAW = /\.(3fr|ari|arw|bay|cap|cr2|cr3|crw|dcr|dcs|dng|drf|eip|erf|fff|gpr|iiq|k25|kdc|mdc|mef|mos|mrw|nef|nrw|orf|ori|pef|ptx|pxn|r3d|raf|raw|rw2|rwl|rwz|sr2|srf|srw|x3f)$/i;
/** Endings of files that are never pictures, which aren't read. */
const NOT_PICTURES = /\.(md|markdown|mdown|mkd|mkdn|html?|xml|xsl|json|jsonld|toml|ya?ml|txt|csv|tsv|css|scss|sass|less|m?js|cjs|ts|map|wasm|pdf|woff2?|ttf|otf|eot|mp3|m4a|aac|wav|flac|ogg|oga|opus|mp4|m4v|mov|webm|mkv|avi|zip|gz|tgz|bz2|xz|7z|rar|tar|dmg|iso|epub|docx?|xlsx?|pptx?|odt|ods|rtf|webmanifest|asc|sig|pem|crt|gpx|kml|vtt|srt|ics|vcf)$/i;
/** Endings of pictures, as src/lib/folders.ts knows them. */
const PICTURES = /\.(jpe?g|png|webp|avif|hei[cf]|hif|tiff?|gif|jfif|jpe|bmp|jxl|jp2|psd|thm|mpo)$/i;

const SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

/**
 * Whether a TIFF table of tags, from its header at `start`, says which camera
 * took the photo or where. A TIFF file is one, and JPEG, PNG, WebP, HEIC, AVIF
 * and JPEG XL files keep their EXIF in one. This follows the offsets the header
 * and the tags give, so it reads only the tags, wherever they are:
 * - in the main tables: the make, the model, a DNG's camera model and serial
 *   number (tags 0x010F, 0x0110, 0xC614, 0xC62F), XMP (0x02BC), IPTC (0x83BB)
 *   and Photoshop's blocks (0x8649);
 * - in the EXIF table (0x8769): the serial numbers of the camera and the lens
 *   (0xA431, 0xA435) and the camera maker's own notes (0x927C), which hold its
 *   serial number;
 * - in the GPS table (0x8825): a position (2, 4, 0x14, 0x16) or the name of the area (0x1C).
 */
function tiff(all: Buffer, start: number): boolean {
  const data = all.subarray(start);
  const big = data.toString('latin1', 0, 2) === 'MM';
  const number = (at: number, size: 2 | 4) => (at < 0 || at + size > data.length ? -1 : size === 2 ? (big ? data.readUInt16BE(at) : data.readUInt16LE(at)) : big ? data.readUInt32BE(at) : data.readUInt32LE(at));
  const todo: { at: number; kind: 'main' | 'exif' | 'gps' }[] = [{ at: number(4, 4), kind: 'main' }];
  const seen = new Set<number>();
  // A file has a few tables. A table that points back to one already read would go round for ever.
  for (let turn = 0; turn < 12 && todo.length; turn++) {
    const { at, kind } = todo.shift()!;
    const count = number(at, 2);
    if (at < 8 || seen.has(at) || count <= 0 || count > 1000 || at + 2 + 12 * count > data.length) continue;
    seen.add(at);
    for (let i = 0; i < count; i++) {
      const entry = at + 2 + 12 * i;
      const tag = number(entry, 2);
      const n = number(entry + 4, 4);
      const size = n * (SIZES[number(entry + 2, 2)] ?? 0);
      const where = size > 4 ? number(entry + 8, 4) : entry + 8;
      const value = size > 0 && where >= 0 && where + size <= data.length ? data.subarray(where, where + size) : Buffer.alloc(0);
      const text = value.toString('latin1').replace(/^[\0 ]+|[\0 ]+$/g, '');
      if (kind === 'main') {
        if ([0x010f, 0x0110, 0xc614, 0xc62f].includes(tag) && text) return true;
        if (tag === 0x8769 || tag === 0x8825) todo.push({ at: number(entry + 8, 4), kind: tag === 0x8769 ? 'exif' : 'gps' });
        if (tag === 0x02bc && xmp(value.toString('latin1'))) return true;
        if (tag === 0x83bb && iptc(value)) return true;
        if (tag === 0x8649 && photoshop(value)) return true;
      } else if (kind === 'exif') {
        if ([0xa431, 0xa435].includes(tag) && text) return true;
        if (tag === 0x927c && n > 0) return true;
      } else if (([2, 4, 0x14, 0x16].includes(tag) && n > 0) || (tag === 0x1c && n > 8)) return true;
    }
    if (kind === 'main') todo.push({ at: number(at + 2 + 12 * count, 4), kind: 'main' });
  }
  return false;
}

const NAMESPACES: Record<string, string> = {
  'http://ns.adobe.com/tiff/1.0/': 'Make|Model',
  'http://ns.adobe.com/exif/1.0/': 'GPSLatitude|GPSLongitude|GPSDestLatitude|GPSDestLongitude|GPSAreaInformation',
  'http://ns.adobe.com/exif/1.0/aux/': 'SerialNumber|LensSerialNumber',
  'http://cipa.jp/exif/1.0/': 'BodySerialNumber|LensSerialNumber',
  'http://ns.adobe.com/photoshop/1.0/': 'City|State|Country',
  'http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/': 'Location|CountryCode',
  'http://iptc.org/std/Iptc4xmpExt/2008-02-29/': 'LocationCreated|LocationShown|LocationName|City|ProvinceState|CountryName|CountryCode|Sublocation|WorldRegion|GPSLatitude|GPSLongitude',
};
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ELEMENT = String.raw`(?:\s[^>]*[^/>])?>\s*(?:[^<\s]|<[^/])`;

/**
 * Whether XMP text names the camera's make or model, a serial number, a GPS
 * position, or a city, state, country or place. XMP lets each file choose the
 * prefix of a namespace, so the prefixes are read from the text first. A
 * property counts when it has a value: an attribute in either kind of quotes, or
 * an element with text or more elements in it.
 */
function xmp(text: string): boolean {
  return Object.entries(NAMESPACES).some(([uri, props]) => {
    if (!text.includes(uri)) return false;
    const prefixes = [...text.matchAll(new RegExp(String.raw`xmlns:([A-Za-z_][\w.-]*)\s*=\s*["']${escape(uri)}["']`, 'g'))].map(([, prefix]) => escape(prefix!));
    if (prefixes.some((p) => new RegExp(String.raw`(?:^|[^\w.:-])${p}:(?:${props})\s*=\s*(?:"\s*[^"\s]|'\s*[^'\s])`).test(text) || new RegExp(`<${p}:(?:${props})${ELEMENT}`).test(text))) return true;
    // The namespace can also be the default one, without a prefix, for elements.
    return new RegExp(String.raw`xmlns\s*=\s*["']${escape(uri)}["']`).test(text) && new RegExp(`<(?:${props})${ELEMENT}`).test(text);
  });
}

/**
 * Whether IPTC data names a place: the city, the sublocation, the state, the
 * country or its code, or the location by name or code (record 2, datasets 90,
 * 92, 95, 101, 100, 27 and 26), with a value. Each dataset is 0x1C, the record,
 * the dataset, and its length in two bytes, or in more when the first of them
 * has its top bit set. This reads them in turn, so a value can't pass for one.
 */
function iptc(data: Buffer): boolean {
  let at = 0;
  while (at + 4 < data.length && data[at] === 0x1c) {
    const [record, set] = [data[at + 1], data[at + 2]!];
    let size = data.readUInt16BE(at + 3);
    let start = at + 5;
    if (size >= 0x8000) {
      const bytes = size - 0x8000;
      if (bytes !== 2 && bytes !== 4) return false;
      if (start + bytes > data.length) return false;
      size = bytes === 2 ? data.readUInt16BE(start) : data.readUInt32BE(start);
      start += bytes;
    }
    if (record === 2 && [26, 27, 90, 92, 95, 100, 101].includes(set) && size > 0) return true;
    at = start + size;
  }
  return false;
}

/** Whether Photoshop's blocks hold IPTC that names a place: "8BIM", 0x0404, a name padded to an even length, its size in 4 bytes, and the data. */
function photoshop(data: Buffer): boolean {
  for (let at = data.indexOf('8BIM\x04\x04', 0, 'latin1'); at >= 0; at = data.indexOf('8BIM\x04\x04', at + 6, 'latin1')) {
    const name = data[at + 6];
    if (name === undefined) break;
    const skip = name + 1 + ((name + 1) % 2);
    if (at + 6 + skip + 4 > data.length) break;
    const size = data.readUInt32BE(at + 6 + skip);
    if (size > 0 && iptc(data.subarray(at + 10 + skip, at + 10 + skip + size))) return true;
  }
  return false;
}

/** Whether text starts as an SVG does, after an XML declaration, comments and a doctype. */
export const isSvg = (text: string) => /^(?:\xef\xbb\xbf|\ufeff)?\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--(?:[^-]|-[^-])*-->|<!DOCTYPE[^>]*>)\s*)*<svg\b/.test(text);

/**
 * What a file in public/ or an SVG in the output says. A picture is known by its
 * first bytes as well as its name, so a JPEG named IMG_0001.JPG_original,
 * a.jpg.bak or IMG_0001.THM, or with no ending, is one. An XMP sidecar, a .xmp file
 * or one that starts as XMP does, is judged as its photo is. An SVG is read for
 * its metadata and the photos it holds; a compressed one, .svgz, can't be read.
 * `head` gives the first bytes; the whole file is read only when it's a picture or
 * an SVG, so a large video with another ending isn't.
 */
export function traces(name: string, head: (bytes: number) => Buffer | undefined, read: () => Buffer | undefined): Traces {
  if (RAW.test(name)) return { verdict: 'raw', what: '' };
  if (/\.svgz$/i.test(name)) return { verdict: 'unknown', what: '', svg: 'compressed' };
  if (NOT_PICTURES.test(name)) return { verdict: '', what: '' };
  const first = head(4096);
  if (!first) return { verdict: '', what: '' };
  const begins = (text: string, at = 0) => first.toString('latin1', at, at + text.length) === text;
  const sidecar = /\.xmp$/i.test(name) || /^(?:\xef\xbb\xbf)?\s*<(?:\?xpacket|x:xmpmeta)\b/.test(first.toString('latin1', 0, 64));
  const svg = /\.svg$/i.test(name) || isSvg(first.toString('latin1'));
  const signature = ['II*\0', 'MM\0*', '\x89PNG\r\n\x1a\n', '\0\0\0\x0cJXL \r\n\x87\n', '\xff\x0a', '\xff\xd8\xff', 'GIF8', 'BM', '8BPS', '\0\0\0\x0cjP  ', 'IIRO', 'IIRS', 'IIU\0', 'FUJIFILMCCD-RAW', '\0MRM'].some((mark) => begins(mark)) || begins('ftyp', 4) || (begins('RIFF') && begins('WEBP', 8));
  if (!PICTURES.test(name) && !sidecar && !svg && !signature) return { verdict: '', what: '' };
  const data = read();
  if (!data) return { verdict: '', what: '' };
  return judge(data, { named: PICTURES.test(name), sidecar, svg });
}

/** What the bytes of a file say, for traces(): a photo it holds is judged the same way, so `depth` counts how deep. */
export function judge(data: Buffer, { named = false, sidecar = false, svg = false, depth = 0 } = {}): Traces {
  const starts = (text: string, at = 0) => data.toString('latin1', at, at + text.length) === text;
  const isTiff = starts('II*\0') || starts('MM\0*');
  const png = starts('\x89PNG\r\n\x1a\n');
  const bmff = starts('ftyp', 4);
  const jxl = starts('\0\0\0\x0cJXL \r\n\x87\n') || starts('\xff\x0a');
  if (starts('IIRO') || starts('IIRS') || starts('IIU\0') || starts('FUJIFILMCCD-RAW') || starts('\0MRM') || (bmff && starts('crx ', 8))) return { verdict: 'raw', what: '' };
  const picture = sidecar || named || isTiff || png || bmff || jxl || starts('\xff\xd8\xff') || starts('GIF8') || (starts('RIFF') && starts('WEBP', 8)) || starts('BM') || starts('8BPS') || starts('\0\0\0\x0cjP  ');
  const text = data.toString('latin1');
  if (!picture && (svg || isSvg(text.slice(0, 4096)))) return svgTraces(text, depth);
  if (!picture) return { verdict: '', what: '' };
  // EXIF. A TIFF file is its own table; the other kinds have one after a TIFF header somewhere.
  if (isTiff ? tiff(data, 0) : ['II*\0', 'MM\0*'].some((mark) => {
    for (let at = text.indexOf(mark); at >= 0; at = text.indexOf(mark, at + 4)) if (tiff(data, at)) return true;
    return false;
  })) return { verdict: 'found', what: '', sidecar };
  if (rdf(text) || photoshop(data)) return { verdict: 'found', what: '', sidecar };
  // What the build can't read.
  let what = '';
  if (png) {
    const profile = /(Raw profile type [\x21-\x7e]+)\x00/.exec(text)?.[1];
    const packed = (/zTXt([\x20-\x7e]{1,79})\x00\x00/.exec(text) ?? /iTXt([\x20-\x7e]{1,79})\x00\x01/.exec(text))?.[1];
    if (profile) what = `a PNG text chunk, "${profile}", that holds metadata in hex`;
    else if (packed) what = `a compressed PNG text chunk, "${packed}"`;
  } else if (jxl && (text.includes('brobExif') || text.includes('brobxml '))) what = 'a compressed JPEG XL box of metadata';
  else if (bmff && /application\/rdf\+xml\x00[\x21-\x7e]/.test(text)) what = 'compressed XMP';
  return { verdict: what ? 'unknown' : '', what };
}

/** Whether XMP in text names the place or the camera: from shortly before each RDF namespace to the end of that RDF. */
function rdf(text: string): boolean {
  const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
  for (let at = text.indexOf(RDF); at >= 0; at = text.indexOf(RDF, at + RDF.length)) {
    const end = text.indexOf('RDF>', at);
    if (xmp(text.slice(Math.max(0, at - 4096), end < 0 ? undefined : end))) return true;
  }
  return false;
}

/** What an SVG says, in its metadata or in the photos it holds as data, which Inkscape does with a photo put in it. */
function svgTraces(text: string, depth: number): Traces {
  if (rdf(text)) return { verdict: 'found', what: '', svg: 'metadata' };
  if (depth >= 3) return { verdict: '', what: '' };
  for (const [, coded] of text.matchAll(/data:image\/[a-z0-9.+-]+;base64,((?:[A-Za-z0-9+/=\s]|&#(?:x[0-9a-f]+|[0-9]+);)+)/gi)) {
    const inner = judge(Buffer.from(coded!.replace(/\s+|&#(?:x[0-9a-f]+|[0-9]+);/gi, ''), 'base64'), { depth: depth + 1 });
    if (inner.verdict === 'found' || inner.verdict === 'raw') return { verdict: 'found', what: '', svg: 'photo' };
    if (inner.verdict === 'unknown') return { verdict: 'unknown', what: inner.what, svg: 'photo' };
  }
  return { verdict: '', what: '' };
}
