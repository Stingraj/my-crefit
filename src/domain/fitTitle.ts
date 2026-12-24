/** Width of a letter compared with the text size. Rather too wide than too narrow, because a picture can't scroll. */
function widthOf(letter: string): number {
  if (/[\sijlIt.,:;!'’|()]/.test(letter)) return 0.4;
  if (/[mwMW@%&]/.test(letter)) return 1;
  if (/[A-Z0-9]/.test(letter)) return 0.72;
  return letter.charCodeAt(0) < 0x250 ? 0.6 : 1.1;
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
