import type { Video } from '@/db';

/** Browsers can't keep private files reliably, so videos are only in the phone app. */
export const VIDEOS_WORK = false;
export type VideoResult = 'saved' | 'canceled' | 'no-permission' | 'failed';

export const videoUri = (_video: Pick<Video, 'file'>) => '';
export const videoExists = (_video: Pick<Video, 'file'>) => false;
export const addVideo = async (_from: 'camera' | 'library', _stepId: string): Promise<VideoResult> => 'failed';
export const recoverVideo = async (_stepId: string): Promise<void> => undefined;
export const removeVideo = async (_video: Video): Promise<void> => undefined;
export const shareVideo = async (_video: Video): Promise<void> => undefined;
export const removeAllVideoFiles = async (): Promise<void> => undefined;
