import { download } from './download';

/** In a browser the export is a normal download. */
export async function shareExport(data: unknown) {
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'motion-export.json');
}
