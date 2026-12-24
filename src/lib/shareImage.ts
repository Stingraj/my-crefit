import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type Svg from 'react-native-svg';

const file = () => new File(Paths.cache, 'motion-picture.png');

/** Turns a drawing into a PNG and hands it to the phone's share sheet once it is complete. */
export async function shareImage(drawing: Svg, size: { width: number; height: number }) {
  // iPhones always draw at the size and sharpness of the screen. Another size there would leave a part empty.
  const png = await new Promise<string>((resolve) => drawing.toDataURL(resolve, Platform.OS === 'ios' ? undefined : size));
  if (!png) throw new Error('The drawing could not be turned into a picture.');
  file().create({ overwrite: true });
  await file().write(png, { encoding: 'base64' });
  await Sharing.shareAsync(file().uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share as image' });
}

export function removePicture() {
  if (file().exists) file().delete();
}
