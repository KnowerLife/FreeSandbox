/** Minimal RFC 6455 framing used by the dependency-free WebSocket transport. */
import crypto from 'node:crypto';

export function wsAccept(key) {
  return crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}

export function encodeFrame(data) {
  const buf = Buffer.from(data);
  const len = buf.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0]=0x81; head[1]=126; head.writeUInt16BE(len,2); }
  else { head = Buffer.alloc(10); head[0]=0x81; head[1]=127; head.writeBigUInt64BE(BigInt(len),2); }
  return Buffer.concat([head, buf]);
}

export function decodeFrames(buffer, onMessage) {
  let off = 0;
  while (off + 2 <= buffer.length) {
    const b0 = buffer[off], b1 = buffer[off+1];
    const fin = b0 & 0x80; const opcode = b0 & 0x0f; const masked = b1 & 0x80;
    let len = b1 & 0x7f; let pos = off + 2;
    if (len === 126) { if (pos + 2 > buffer.length) break; len = buffer.readUInt16BE(pos); pos += 2; }
    else if (len === 127) { if (pos + 8 > buffer.length) break; len = Number(buffer.readBigUInt64BE(pos)); pos += 8; }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + len > buffer.length) break;
    let mask; if (masked) { mask = buffer.slice(pos, pos+4); pos += 4; }
    let payload = Buffer.from(buffer.slice(pos, pos + len));
    if (masked) for (let i=0;i<payload.length;i++) payload[i] ^= mask[i % 4];
    off = pos + len;
    if (opcode === 0x8) { onMessage({ type: 'close' }); continue; }
    if (opcode === 0x9) { onMessage({ type: 'ping', payload }); continue; }
    if (opcode === 0x1) onMessage({ type: 'text', data: payload.toString('utf8') });
  }
  return buffer.slice(off);
}
