import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';

import { getRepo, type Video } from '@/db';
import { newId } from '@/db/client';
import { getSetting, setSetting } from '@/db/settings';

/**
 * Practice videos live in the app's own folder on this phone. Nothing here uploads
 * them. They leave the phone only when the user presses Share.
 */
export const VIDEOS_WORK = true;
export type VideoResult = 'saved' | 'canceled' | 'no-permission' | 'failed';

const folder = () => new Directory(Paths.document, 'videos');
export const videoUri = (video: Pick<Video, 'file'>) => new File(folder(), video.file).uri;
export const videoExists = (video: Pick<Video, 'file'>) => new File(folder(), video.file).exists;

async function keep(uri: string, stepId: string) {
  const id = newId();
  const name = `${id}${/\.(mp4|mov|webm|3gp|mkv)$/i.exec(uri)?.[0].toLowerCase() ?? '.mp4'}`;
  folder().create({ intermediates: true, idempotent: true });
  const target = new File(folder(), name);
  await new File(uri).copy(target);
  try { await (await getRepo()).addVideo(id, stepId, name); } catch (e) { target.delete(); throw e; }
  // The copy is safe now, so the picker's temporary file is not needed any more.
  if (uri.startsWith(Paths.cache.uri)) try { new File(uri).delete(); } catch { /* The system clears this folder itself. */ }
}

async function take(result: ImagePicker.ImagePickerResult, stepId: string): Promise<VideoResult> {
  await setSetting('video_for', null);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return 'canceled';
  await keep(asset.uri, stepId);
  return 'saved';
}

export async function addVideo(from: 'camera' | 'library', stepId: string): Promise<VideoResult> {
  try {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'no-permission';
    await setSetting('video_for', stepId);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: 120, videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 };
    return await take(from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options), stepId);
  } catch { return 'failed'; }
}

/** Android can close the app while its camera is open. The video is still there afterwards. */
export async function recoverVideo(stepId: string): Promise<void> {
  if (getSetting<string | null>('video_for', null) !== stepId) return;
  const result = await ImagePicker.getPendingResultAsync().catch(() => null);
  if (result && 'canceled' in result) await take(result, stepId);
}

export async function removeVideo(video: Video): Promise<void> {
  const file = new File(folder(), video.file);
  if (file.exists) file.delete();
  await (await getRepo()).deleteVideo(video.id);
}

export async function shareVideo(video: Video): Promise<void> {
  await Sharing.shareAsync(videoUri(video), { mimeType: 'video/*', dialogTitle: 'Share this video' });
}

/** Part of deleting everything on this phone. */
export async function removeAllVideoFiles(): Promise<void> {
  if (folder().exists) folder().delete();
}
