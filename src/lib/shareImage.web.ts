import type { RefObject } from 'react';
import type Svg from 'react-native-svg';

import { download } from './download';

/** In a browser the picture is a normal download. */
export async function shareImage(drawing: Svg, size: { width: number; height: number }) {
  const svg = (drawing as unknown as { elementRef: RefObject<SVGSVGElement | null> }).elementRef.current;
  if (!svg) throw new Error('The drawing is not on the screen.');
  const lines = svg.cloneNode(true) as SVGSVGElement;
  lines.querySelectorAll('text').forEach((text) => text.remove());
  lines.setAttribute('width', String(size.width));
  lines.setAttribute('height', String(size.height));

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(lines))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, size.width, size.height);
  // An SVG used as an image can't see the page's fonts, but a canvas can. So the words are written here.
  svg.querySelectorAll('text').forEach((text) => {
    const look = getComputedStyle(text);
    context.font = `${look.fontSize} ${look.fontFamily}`;
    context.fillStyle = look.fill;
    context.fillText(text.textContent ?? '', Number(text.getAttribute('x')), Number(text.getAttribute('y')));
  });
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('The drawing could not be turned into a picture.');
  download(png, 'motion-picture.png');
}

/** A download belongs to the browser. There is no copy inside the app. */
export function removePicture() {}
