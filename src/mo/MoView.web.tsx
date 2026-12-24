import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';

import { play, type Player } from './player';
import type { ViewProps } from './Mo';

export function MoView({ stage, running, width, height, onFail, onReady }: ViewProps) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const player = useRef<Player | null>(null);

  useEffect(() => {
    const parent = holder.current as unknown as HTMLElement | null;
    if (!parent) return;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none';
    canvas.setAttribute('aria-hidden', 'true');
    parent.append(canvas);
    try {
      let first = true;
      player.current = play(stage, { canvas, width, height, pixelRatio: Math.min(2, window.devicePixelRatio || 1), shown: () => { if (first) { first = false; onReady(); } } });
    } catch { onFail(); }
    const follow = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      stage.watch((e.clientX - box.left - box.width / 2) / (window.innerWidth / 2), -(e.clientY - box.top - box.height * 0.35) / (window.innerHeight / 2));
    };
    window.addEventListener('pointermove', follow);
    return () => { window.removeEventListener('pointermove', follow); player.current?.stop(); player.current = null; canvas.remove(); };
    // The size is handled below, so a new size does not start Mo again.
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { player.current?.resize(width, height); }, [width, height]);
  useEffect(() => { player.current?.run(running); }, [running, stage]);

  return <View ref={holder} style={{ width, height }} />;
}
