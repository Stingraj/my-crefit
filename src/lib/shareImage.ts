import { Platform } from 'react-native';
import type Svg from 'react-native-svg';

import { shareFile } from './shareFile';

/** Turns a drawing into a PNG and hands it to the phone's share sheet. */
export async function shareImage(drawing: Svg, size: { width: number; height: number }, name: string) {
  // iPhones always draw at the size and sharpness of the screen. Another size there would leave a part empty.
  const png = await new Promise<string>((resolve) => drawing.toDataURL(resolve, Platform.OS === 'ios' ? undefined : size));
  if (!png) throw new Error('The drawing could not be turned into a picture.');
  await shareFile(name, png, { encoding: 'base64' }, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share this run' });
}
