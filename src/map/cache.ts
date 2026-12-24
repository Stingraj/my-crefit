import { OfflineManager } from '@maplibre/maplibre-react-native';

/** Pieces of the map stay on the phone for a while and show where someone has been. */
export const clearMapCache = () => OfflineManager.clearAmbientCache();
