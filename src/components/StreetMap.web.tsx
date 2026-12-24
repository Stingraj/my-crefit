import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';

import { STREETS, type StreetMapProps } from './streets';

/** The same streets in a browser. The map library is large, so it loads only when a map is on the screen. */
export function StreetMap({ lon, lat, zoom, dark, onState }: StreetMapProps) {
  const frame = useRef<HTMLDivElement>(null);
  const report = useRef(onState);
  useEffect(() => { report.current = onState; });

  useEffect(() => {
    let gone = false;
    let remove = () => {};
    void import('maplibre-gl').then(({ Map }) => {
      if (gone || !frame.current) return;
      const map = new Map({ container: frame.current, style: dark ? STREETS.dark : STREETS.light, center: [lon, lat], zoom, interactive: false, attributionControl: false });
      remove = () => map.remove();
      let shown = false;
      map.on('sourcedata', (e) => { if (!shown && e.tile) { shown = true; report.current('streets'); } });
      map.on('error', () => { if (!shown) report.current('none'); });
    }).catch(() => { if (!gone) report.current('none'); }); // Offline, or a browser without WebGL.
    return () => { gone = true; remove(); };
  }, [lon, lat, zoom, dark]);

  return <div ref={frame} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />;
}
