import { Camera, Map } from '@maplibre/maplibre-react-native';
import { StyleSheet } from 'react-native';

import { STREETS, type StreetMapProps } from './streets';

/** Streets from OpenFreeMap, drawn by MapLibre. It can't be moved, because the route lies on top of it. */
export function StreetMap({ lon, lat, zoom, dark, onState }: StreetMapProps) {
  return (
    <Map
      key={`${lon},${lat},${zoom}`} style={StyleSheet.absoluteFill} pointerEvents="none" mapStyle={dark ? STREETS.dark : STREETS.light}
      // A texture scrolls and rounds its corners with the page. The default surface doesn't.
      androidView="texture"
      dragPan={false} touchZoom={false} doubleTapZoom={false} doubleTapHoldZoom={false} touchRotate={false} touchPitch={false}
      // The page names the makers itself, below the map.
      attribution={false} logo={false} compass={false} scaleBar={false}
      onDidFinishRenderingMapFully={() => onState('streets')} onDidFailLoadingMap={() => onState('none')}>
      <Camera initialViewState={{ center: [lon, lat], zoom }} />
    </Map>
  );
}
