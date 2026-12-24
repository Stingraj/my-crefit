/** In a browser the export is a normal download. */
export async function shareExport(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'motion-export.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A download belongs to the browser. There is no copy inside the app. */
export function removeExport() {}
