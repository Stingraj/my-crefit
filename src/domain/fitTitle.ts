/** Width of a letter in the title font, compared with the text size. Rather too wide than too narrow, because a picture can't scroll. */
function widthOf(letter: string): number {
  if (/[\sijlIt.,:;!'’|()]/.test(letter)) return 0.42;
  if (/[mwMW@%&ŵŴæÆœŒ]/.test(letter)) return 1.04;
  if (letter.charCodeAt(0) >= 0x250) return 1.1;
  return letter === letter.toLowerCase() && !/\d/.test(letter) ? 0.7 : 0.8;
}
const measure = (text: string) => Array.from(text).reduce((sum, letter) => sum + widthOf(letter), 0);

function wrap(title: string, room: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of title.split(/\s+/)) {
    if (current && measure(`${current} ${word}`) > room) { lines.push(current); current = ''; }
    current = current ? `${current} ` : '';
    for (const letter of Array.from(word)) {
      if (measure(current + letter) > room) { lines.push(current); current = ''; }
      current += letter;
    }
  }
  return [...lines, current];
}

/** Text size and line breaks for a title in a picture. Pictures don't wrap text on their own. */
export function fitTitle(title: string, width: number): { size: number; lines: string[] } {
  for (const [size, most] of [[76, 2], [60, 3]] as const) {
    const lines = wrap(title, width / size);
    if (lines.length <= most) return { size, lines };
  }
  return { size: 46, lines: wrap(title, width / 46) };
}
