// Stitching: a line with slots ("{value} is not a multiple of {n}.") is recorded as fixed phrase pieces and one
// clip for each value a slot can take. At play time the rendered text is cut back into those pieces, found in the
// manifest, and played back to back. This works from the spoken text alone, so no game code changes to use it.

/** One part of a template: fixed words, or a slot. */
export type TemplatePart = { kind: 'text'; text: string } | { kind: 'slot'; name: string };

/** Cut a template at its {slots}. Empty or punctuation-only fixed parts are dropped. */
export function splitTemplate(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  const re = /\{(\w+)\}/g;
  let last = 0;
  const text = (t: string): void => {
    const trimmed = t.replace(/^[\s,.;:!?]+/, '').trim();
    if (/[\p{L}\p{N}]/u.test(trimmed)) parts.push({ kind: 'text', text: trimmed });
  };
  for (let m = re.exec(template); m; m = re.exec(template)) {
    text(template.slice(last, m.index));
    parts.push({ kind: 'slot', name: m[1]! });
    last = m.index + m[0].length;
  }
  text(template.slice(last));
  return parts;
}

/** The words of a text, compared without case or punctuation: "Not that one." and "not that one" are the same. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}'\u2019-]+/gu, '').replace(/\u2019/g, "'"))
    .filter((w) => w !== '');
}

/** The key a piece is kept under: its words, joined. */
export const pieceKey = (text: string): string => wordsOf(text).join(' ');

/** Which pieces are known, by key. The value is whatever the caller keeps for a piece (a file, a length). */
export type PieceIndex<T> = ReadonlyMap<string, T>;

/**
 * Cut a spoken text into known pieces, using as few pieces as it can (so a long phrase wins over its words).
 * Returns null when any part of the text has no piece. Punctuation does not matter.
 */
export function segment<T>(text: string, known: PieceIndex<T>, maxWords = 400): T[] | null {
  const words = wordsOf(text);
  if (words.length === 0) return null;
  // best[i] = the fewest pieces that cover the first i words, with the last cut that got there.
  const best: ({ count: number; from: number; piece: T } | null)[] = new Array(words.length + 1).fill(null);
  const start = { count: 0 } as { count: number; from: number; piece: T };
  best[0] = start;
  for (let i = 0; i < words.length; i++) {
    const here = best[i];
    if (!here) continue;
    for (let j = i + 1; j <= Math.min(words.length, i + maxWords); j++) {
      const piece = known.get(words.slice(i, j).join(' '));
      if (piece === undefined) continue;
      const count = here.count + 1;
      if (!best[j] || count < best[j]!.count) best[j] = { count, from: i, piece };
    }
  }
  if (!best[words.length]) return null;
  const out: T[] = [];
  for (let i = words.length; i > 0; i = best[i]!.from) out.unshift(best[i]!.piece);
  return out;
}

/** The spoken words for a score: said as words, so any score can be told from a small set of recordings. */
export function numberWords(n: number): string {
  const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const v = Math.max(0, Math.min(999_999, Math.round(n)));
  if (v < 20) return ones[v]!;
  if (v < 100) return v % 10 === 0 ? tens[v / 10]! : `${tens[Math.floor(v / 10)]} ${ones[v % 10]}`;
  if (v < 1000) {
    const rest = v % 100;
    return `${ones[Math.floor(v / 100)]} hundred${rest ? ` and ${numberWords(rest)}` : ''}`;
  }
  const rest = v % 1000;
  return `${numberWords(Math.floor(v / 1000))} thousand${rest ? (rest < 100 ? ' and ' : ' ') + numberWords(rest) : ''}`;
}

/** The pieces that make every possible `numberWords`: 0 to 19, the tens, hundred, thousand and "and". */
export const NUMBER_WORD_PIECES: readonly string[] = [
  ...Array.from({ length: 20 }, (_, i) => numberWords(i)),
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'and',
];

