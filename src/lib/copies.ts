import { removeExport } from './export';
import { removePicture } from './shareImage';

/** The copies made for the share sheet hold routes and names, so they go with the data they were made from. */
export function removeCopies() {
  try { removeExport(); } finally { removePicture(); } // One that can't be deleted must not keep the other.
}
