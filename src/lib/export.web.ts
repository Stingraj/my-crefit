import { download } from './download';

/** In a browser the export is a normal download. */
export async function shareExport(data: unknown) {
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'motion-export.json');
}

/** A download belongs to the browser. There is no copy inside the app. */
export function removeExport() {}
