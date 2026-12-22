import { site } from '../site.config';

/** The copyright line, with the current year filled in. */
export const copyright = site.copyright.replace('{year}', String(new Date().getFullYear()));

/** Year of a frontmatter date. Dates parse as midnight UTC, so read them in UTC too. */
export const year = (date: Date): string => String(date.getUTCFullYear());

/** "12", "13 and 17", "13, 15 and 17". */
export function list(items: (string | number)[]): string {
  if (items.length <= 1) return String(items[0] ?? '');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "Roll 412, frame 12", or "Frame 12" for a series without a roll number. */
export const place = (roll: string | undefined, number: number): string => (roll ? `Roll ${roll}, frame ${number}` : `Frame ${number}`);

/** Strip Markdown/MDX down to plain prose paragraphs. */
function paragraphs(body: string): string[] {
  return body
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block && !/^(import|export)\s/.test(block) && !/^[<#>|-]|^\*\s|^\d+\.\s|^!\[|^\[[^\]]+\]:/.test(block))
    .map((block) =>
      block
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
        .replace(/[*_`]/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}

/** Text cut at a word boundary to about `max` characters. */
export function shorten(text: string, max = 155): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

/** First paragraph of a page, for its meta description. */
export function excerpt(body: string | undefined): string | undefined {
  const first = body && paragraphs(body)[0];
  return first ? shorten(first) : undefined;
}
