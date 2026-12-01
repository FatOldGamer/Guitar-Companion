export async function fileByteArray(file) {
  const raw = typeof file?.bytes === 'function' ? await file.bytes() : file?.bytes ?? await file?.arrayBuffer?.();
  if (raw instanceof Uint8Array) return raw;
  return raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
}
