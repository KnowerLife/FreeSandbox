/**
 * Optional compact wire codec for a small message subset. Big-endian DataView
 * framing: [version:u8][type:u8][seq:u32][t:u32][payload...].
 * The JSON protocol remains the default; this codec is drop-in opt-in only.
 */

import { PROTOCOL_VERSION, LEGACY_PROTOCOL_VERSION } from '../protocol.js';

// New frames use protocol 2. Version 1 frames are accepted on decode so a
// mixed LAN cannot hard-fail during the upgrade; encode never emits v1.
const VERSION = PROTOCOL_VERSION;
const HEADER = 10;
const CODES = Object.freeze({ ping: 1, pong: 2, input: 3, snapshot: 4 });
const TYPES = Object.freeze({ 1: 'ping', 2: 'pong', 3: 'input', 4: 'snapshot' });

function u32(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n >>> 0 : 0;
}

function finiteOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

function header(msg, code) {
  const bytes = new Uint8Array(HEADER);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, VERSION);
  view.setUint8(1, code);
  view.setUint32(2, u32(msg.seq));
  view.setUint32(6, u32(msg.t));
  return { bytes, view };
}

function decodeHeader(view) {
  if (view.byteLength < HEADER) return null;
  const version = view.getUint8(0);
  if (version !== VERSION && version !== LEGACY_PROTOCOL_VERSION) return null;
  const type = TYPES[view.getUint8(1)];
  if (!type) return null;
  return { version, type, seq: view.getUint32(2), t: view.getUint32(6) };
}

export function encodeBinary(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const code = CODES[msg.type];
  if (!code) return null;
  const { bytes, view } = header(msg, code);

  if (code === CODES.ping || code === CODES.pong) {
    const out = new Uint8Array(HEADER + 8);
    out.set(bytes);
    const dv = new DataView(out.buffer);
    dv.setUint32(HEADER, u32(msg.now));
    dv.setUint32(HEADER + 4, u32(msg.tick));
    return out;
  }

  if (code === CODES.input) {
    const out = new Uint8Array(HEADER + 17);
    out.set(bytes);
    const dv = new DataView(out.buffer);
    dv.setFloat32(HEADER, Number(msg.forward) || 0);
    dv.setFloat32(HEADER + 4, Number(msg.strafe) || 0);
    dv.setFloat32(HEADER + 8, Number(msg.yaw) || 0);
    dv.setFloat32(HEADER + 12, Number(msg.pitch) || 0);
    dv.setUint8(HEADER + 16, msg.jump ? 1 : 0);
    return out;
  }

  const player = msg.player;
  const hasPlayer = player && typeof player === 'object';
  const out = new Uint8Array(HEADER + 11 + (hasPlayer ? 64 : 0));
  out.set(bytes);
  const dv = new DataView(out.buffer);
  dv.setUint16(HEADER, u32(msg.players) & 0xffff);
  dv.setUint32(HEADER + 2, u32(msg.ackInputSeq));
  dv.setUint32(HEADER + 6, u32(msg.tick));
  dv.setUint8(HEADER + 10, hasPlayer ? 1 : 0);
  if (hasPlayer) {
    let off = HEADER + 11;
    for (const field of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) {
      dv.setFloat64(off, Number(player[field]) || 0);
      off += 8;
    }
  }
  return out;
}

export function decodeBinary(data) {
  let view;
  if (data instanceof DataView) view = data;
  else if (ArrayBuffer.isView(data)) view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  else if (data instanceof ArrayBuffer) view = new DataView(data);
  else return null;
  const head = decodeHeader(view);
  if (!head) return null;
  const base = { v: head.version, type: head.type, seq: head.seq, t: head.t };

  if (head.type === 'ping' || head.type === 'pong') {
    if (view.byteLength !== HEADER + 8) return null;
    return { ...base, now: view.getUint32(HEADER), tick: view.getUint32(HEADER + 4) };
  }

  if (head.type === 'input') {
    if (view.byteLength !== HEADER + 17) return null;
    const forward = finiteOrNull(view.getFloat32(HEADER));
    const strafe = finiteOrNull(view.getFloat32(HEADER + 4));
    const yaw = finiteOrNull(view.getFloat32(HEADER + 8));
    const pitch = finiteOrNull(view.getFloat32(HEADER + 12));
    if (forward === null || strafe === null || yaw === null || pitch === null) return null;
    return {
      ...base, forward, strafe, yaw, pitch,
      jump: view.getUint8(HEADER + 16) === 1,
    };
  }

  if (view.byteLength < HEADER + 11) return null;
  const players = view.getUint16(HEADER);
  const ackInputSeq = view.getUint32(HEADER + 2);
  const tick = view.getUint32(HEADER + 6);
  const present = view.getUint8(HEADER + 10);
  if (present > 1 || view.byteLength !== HEADER + 11 + present * 64) return null;
  const snapshot = { ...base, tick, players, ackInputSeq };
  if (present) {
    const player = {};
    let off = HEADER + 11;
    for (const field of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) {
      const value = finiteOrNull(view.getFloat64(off));
      if (value === null) return null;
      player[field] = value;
      off += 8;
    }
    snapshot.player = player;
  }
  return snapshot;
}
