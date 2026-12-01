// CCW3 binary container: header + compressed JSON payload.
// Header: 'CCW3'(4) + version(1) + format(1:0 raw,1 gzip) + reserved(2)
export const CCW_MAGIC = [0x43, 0x43, 0x57, 0x33];

export function encodeCCW3(jsonBytes, format = 0) {
  const header = new Uint8Array(8);
  header.set(CCW_MAGIC, 0);
  header[4] = 3;
  header[5] = format;
  header[6] = 0; header[7] = 0;
  const out = new Uint8Array(header.length + jsonBytes.length);
  out.set(header, 0);
  out.set(jsonBytes, header.length);
  return out;
}

export function decodeCCW3(bytes) {
  const magic = String.fromCharCode(...bytes.slice(0, 4));
  if (magic !== 'CCW3') throw new Error('Bad magic');
  return { version: bytes[4], format: bytes[5] === 1 ? 'gzip' : 'raw', payload: bytes.slice(8) };
}
