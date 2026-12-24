import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type Svg from 'react-native-svg';

/** Turns a drawing into a PNG and hands it to the phone's share sheet. */
export async function shareImage(drawing: Svg, size: { width: number; height: number }, name: string) {
  // iPhones always draw at the size on the screen, times three. Another size there would leave a part empty.
  const png = await new Promise<string>((resolve) => drawing.toDataURL(resolve, Platform.OS === 'ios' ? undefined : size));
  if (!png) throw new Error('The drawing could not be turned into a picture.');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(png, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share this run' });
}
