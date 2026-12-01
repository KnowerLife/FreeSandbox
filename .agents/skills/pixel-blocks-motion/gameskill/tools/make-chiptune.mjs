// GameSkill's own chiptune for the Pixel Blocks examples: 24 s at 120 BPM (12 bars of 4/4),
// square lead and arpeggio, triangle bass, noise drums, synthesised from scratch. Every bar
// line is a downbeat, so music.from = 0, 8 or 16 starts a scene on one.
//   node make-chiptune.mjs out.wav        (then: ffmpeg -i out.wav -b:a 128k out.mp3)
import fs from 'node:fs';

const RATE = 44100;
const BPM = 120;
const BEAT = 60 / BPM;
const BARS = 12;
const out = new Float32Array(Math.ceil(BARS * 4 * BEAT * RATE));
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function tone(t, dur, hz, { wave = 'square', duty = 0.5, vol = 0.1, slideTo = hz, decay = true } = {}) {
  const start = Math.round(t * RATE);
  const len = Math.round(dur * RATE);
  let phase = 0;
  let level = 0;
  let seed = 1234 + start;
  for (let i = 0; i < len && start + i < out.length; i++) {
    const p = i / len;
    const f = hz * (slideTo / hz) ** p;
    const before = phase;
    phase = (phase + f / RATE) % 1;
    let s;
    if (wave === 'square') s = phase < duty ? 1 : -1;
    else if (wave === 'triangle') s = 4 * Math.abs(phase - 0.5) - 1;
    else {
      if (phase < before) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        level = (seed / 0x7fffffff) * 2 - 1;
      }
      s = level;
    }
    const env = (decay ? 1 - p : p < 0.9 ? 1 : (1 - p) / 0.1) * Math.min(1, i / 60);
    out[start + i] += s * vol * env;
  }
}

// vi - IV - I - V in C major, as MIDI chord tones (root, third, fifth)
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
// an original 8-bar melody (MIDI note, length in eighths); 0 = rest
const MELODY = [
  [76, 2], [74, 1], [72, 1], [74, 2], [76, 2], [72, 4], [69, 2], [72, 2],
  [72, 2], [74, 1], [76, 1], [79, 3], [76, 1], [74, 4], [71, 2], [74, 2],
  [76, 2], [79, 1], [81, 1], [79, 2], [76, 2], [72, 4], [74, 2], [76, 2],
  [77, 2], [76, 1], [74, 1], [72, 2], [71, 2], [72, 6], [0, 2],
];

for (let bar = 0; bar < BARS; bar++) {
  const t0 = bar * 4 * BEAT;
  const chord = CHORDS[bar % 4];
  for (let e = 0; e < 8; e++) {
    const t = t0 + e * BEAT / 2;
    tone(t, BEAT / 2 * 0.9, midi(chord[0] - 12 + (e % 2 ? 12 : 0)), { wave: 'triangle', vol: 0.28, decay: false });
    tone(t, 0.03, 9000, { wave: 'noise', vol: e % 2 ? 0.05 : 0.07 });
  }
  for (let s = 0; s < 16; s++) {
    const note = chord[s % 3] + 12 * (Math.floor(s / 3) % 2);
    tone(t0 + s * BEAT / 4, BEAT / 4 * 0.8, midi(note), { duty: 0.125, vol: bar < 4 ? 0.06 : 0.035 });
  }
  for (const beat of [0, 2]) tone(t0 + beat * BEAT, 0.12, 150, { wave: 'triangle', vol: 0.4, slideTo: 45 });
  for (const beat of [1, 3]) tone(t0 + beat * BEAT, 0.14, 3000, { wave: 'noise', vol: 0.14, slideTo: 800 });
}
let t = 4 * 4 * BEAT; // the melody enters on bar 5 and runs to the end
for (let pass = 0; pass < 1; pass++) {
  for (const [note, eighths] of MELODY) {
    const dur = eighths * BEAT / 2;
    if (note) tone(t, dur * 0.92, midi(note), { duty: 0.25, vol: 0.09, decay: false });
    t += dur;
  }
}

const data = Buffer.alloc(out.length * 2);
out.forEach((s, i) => data.writeInt16LE(Math.round(Math.tanh(s * 1.1) * 30000), i * 2));
const header = Buffer.alloc(44);
header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(data.length, 40);
fs.writeFileSync(process.argv[2] ?? 'lantern-chiptune-120bpm.wav', Buffer.concat([header, data]));
