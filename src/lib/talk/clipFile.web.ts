export function clipFile(base64: string): { uri: string; remove: () => void } {
  const uri = URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' }));
  return { uri, remove: () => URL.revokeObjectURL(uri) };
}
