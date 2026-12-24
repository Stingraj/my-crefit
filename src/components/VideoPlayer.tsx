import { useVideoPlayer, VideoView } from 'expo-video';

/** Plays one saved video. It starts paused, with the phone's own controls. */
export function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; });
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }} />;
}
