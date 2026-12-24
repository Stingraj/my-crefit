import { shareFile } from './shareFile';

/** Hands the export to the phone's share sheet. */
export const shareExport = (data: unknown): Promise<void> =>
  shareFile('motion-export.json', JSON.stringify(data, null, 2), {}, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Export my data' });
