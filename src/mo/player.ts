import { WebGLRenderer } from 'three';

import type { Stage } from './stage';

export type Player = { stop: () => void; resize: (width: number, height: number) => void; run: (running: boolean) => void };

/**
 * Draws the stage again and again on a canvas.
 * On a phone `gl` comes from expo-gl and `canvas` is only a stand-in with a size.
 */
export function play(stage: Stage, { canvas, gl, width, height, pixelRatio, shown }: {
  canvas: HTMLCanvasElement; gl?: WebGL2RenderingContext; width: number; height: number; pixelRatio: number;
  /** Called after every picture. */
  shown?: () => void;
}): Player {
  const renderer = new WebGLRenderer({ canvas, ...(gl ? { context: gl } : {}), alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.debug.checkShaderErrors = false;
  renderer.setClearColor(0x000000, 0);
  const size = (w: number, h: number) => { renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false); stage.setSize(w, h); };
  size(width, height);

  let frame = 0, last = 0, cost = 4, running = false;
  const next = () => { if (running && !frame) frame = requestAnimationFrame(draw); };
  const draw = (now: number) => {
    frame = 0;
    if (!stage.still) next();
    // A slow phone gets fewer pictures, so most of its time stays free for the rest of the app.
    if (!stage.still && now - last < cost * 2.5 - 4) return;
    const dt = last ? (now - last) / 1000 : 0.016;
    last = now;
    const start = performance.now();
    stage.update(dt);
    renderer.render(stage.scene, stage.camera);
    shown?.();
    cost += (performance.now() - start - cost) * 0.05;
  };
  stage.changed = next;
  return {
    run(on) { if (on === running) return; running = on; last = 0; if (on) next(); else { cancelAnimationFrame(frame); frame = 0; } },
    resize(w, h) { size(w, h); if (!frame) draw(performance.now()); },
    stop() { running = false; stage.changed = () => {}; cancelAnimationFrame(frame); renderer.dispose(); },
  };
}
