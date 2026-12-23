import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes the export to a temporary file and hands it to the phone's share sheet. */
export async function shareExport(data: unknown) {
  const file = new File(Paths.cache, 'motion-export.json');
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Export my data' });
}
