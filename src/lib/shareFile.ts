import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Copies made for the share sheet. They hold runs, so deleting data deletes them too. */
const folder = () => new Directory(Paths.cache, 'shared');

/** Writes a temporary file and hands it to the phone's share sheet once it is complete. */
export async function shareFile(name: string, content: string, writing: { encoding?: 'utf8' | 'base64' }, sharing: Sharing.SharingOptions) {
  folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), name);
  file.create({ overwrite: true });
  await file.write(content, writing);
  await Sharing.shareAsync(file.uri, sharing);
}

/** Part of deleting a run, or everything on this phone. */
export function removeSharedFiles(): void {
  if (folder().exists) folder().delete();
}
