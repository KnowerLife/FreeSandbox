#!/usr/bin/env node
// Write a short delivery chime as a 16-bit mono WAV. Our own sound, no samples.
// Usage: node tools/make-chime.mjs example/web/chime.wav
import { writeFileSync } from "node:fs";

const out = process.argv[2] ?? "chime.wav";
const rate = 22050;
const notes = [784, 988, 1175]; // G5 B5 D6, 0.12 s each
const per = Math.round(rate * 0.12);
const n = per * notes.length;
const buf = Buffer.alloc(44 + n * 2);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8);
buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) {
  const k = Math.floor(i / per), j = i % per;
  const env = Math.min(1, j / 80) * (1 - j / per);
  const sq = Math.sign(Math.sin((2 * Math.PI * notes[k] * j) / rate)) || 1; // square wave
  buf.writeInt16LE(Math.round(sq * env * 0.3 * 32767), 44 + i * 2);
}
writeFileSync(out, buf);
console.log(`wrote ${out} (${buf.length} bytes)`);
