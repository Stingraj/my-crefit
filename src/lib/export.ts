import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const file = () => new File(Paths.cache, 'motion-export.json');

/** Writes the export to a temporary file and hands it to the phone's share sheet. */
export async function shareExport(data: unknown) {
  file().create({ overwrite: true });
  await file().write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file().uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Export my data' });
}

/** The temporary copy stays after sharing, because the other app may still be reading it. It goes with the data it was made from. */
export function removeExport() {
  if (file().exists) file().delete();
}
