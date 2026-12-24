import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useEffect, useRef } from 'react';

import { play, type Player } from './player';
import type { ViewProps } from './Mo';

/** three.js asks a canvas for its size and listens for events on it. A phone has no canvas, so this answers instead. */
const standIn = (gl: ExpoWebGLRenderingContext) => ({
  width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, clientWidth: gl.drawingBufferWidth, clientHeight: gl.drawingBufferHeight,
  style: {}, addEventListener: () => {}, removeEventListener: () => {}, getContext: () => gl,
}) as unknown as HTMLCanvasElement;

export function MoView({ stage, running, width, height, onFail, onReady }: ViewProps) {
  const player = useRef<Player | null>(null);
  const wanted = useRef(running);

  useEffect(() => { wanted.current = running; player.current?.run(running); }, [running]);
  useEffect(() => () => { player.current?.stop(); player.current = null; }, []);

  const start = (gl: ExpoWebGLRenderingContext) => {
    try {
      let first = true;
      player.current = play(stage, {
        canvas: standIn(gl), gl, width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, pixelRatio: 1,
        shown: () => { gl.endFrameEXP(); if (first) { first = false; onReady(); } },
      });
      player.current.run(wanted.current);
    } catch { onFail(); }
  };

  return <GLView key={`${width}x${height}`} style={{ width, height }} msaaSamples={4} onContextCreate={start} pointerEvents="none" />;
}
