// Trailer soundtrack from code: a short music bed plus sound cues synced to game events.
// No audio files, no outside music. gameskill.dev original, MIT. Pure JS (works in Node and browsers).

export const RATE = 48000;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Add one voice into a stereo buffer. env: attack/decay seconds; wave: sine|triangle|square|noise */
function voice(L, R, { at, dur, f0, f1 = f0, wave = 'sine', gain = 0.2, attack = 0.005, pan = 0, lp = 0 }, rand) {
  const start = Math.floor(at * RATE), n = Math.floor(dur * RATE);
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  let ph = 0, y = 0; const a = lp ? 1 - Math.exp(-2 * Math.PI * lp / RATE) : 1;
  for (let i = 0; i < n && start + i < L.length; i++) {
    if (start + i < 0) continue;
    const t = i / RATE, f = f0 * (f1 / f0) ** (t / dur);
    ph += f / RATE;
    const p = ph % 1;
    let s = wave === 'sine' ? Math.sin(2 * Math.PI * p) : wave === 'triangle' ? 4 * Math.abs(p - 0.5) - 1 : wave === 'square' ? (p < 0.5 ? 1 : -1) : rand() * 2 - 1;
    y += a * (s - y); s = y;                                   // one-pole low-pass (lp = 0: off)
    const env = Math.min(1, t / attack) * Math.exp(-4.6 * t / dur); // to -40 dB at the end
    L[start + i] += s * env * gl; R[start + i] += s * env * gr;
  }
}

export const CUES = {
  flap: (at) => [{ at, dur: 0.12, f0: 300, f1: 700, wave: 'triangle', gain: 0.10 }, { at, dur: 0.08, f0: 1, wave: 'noise', gain: 0.05, lp: 3000 }],
  score: (at) => [{ at, dur: 0.09, f0: hz(84), wave: 'square', gain: 0.07, lp: 6000 }, { at: at + 0.07, dur: 0.22, f0: hz(91), wave: 'square', gain: 0.07, lp: 6000 }],
  crash: (at) => [{ at, dur: 0.5, f0: 1, wave: 'noise', gain: 0.35, lp: 1400 }, { at, dur: 0.45, f0: 120, f1: 40, wave: 'sine', gain: 0.5 }],
  card: (at) => [57, 64, 69, 72].map((m, i) => ({ at: at + i * 0.04, dur: 1.9, f0: hz(m), wave: 'triangle', gain: 0.09, attack: 0.05, pan: (i - 1.5) * 0.3 })),
};

/** Music bed: four-chord arpeggio at `bpm`, quiet so cues read on top */
export function bed(length, bpm = 112) {
  const out = []; const beat = 60 / bpm;
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
  for (let i = 0; i * beat / 2 < length; i++) {
    const at = i * beat / 2, ch = chords[Math.floor(i / 8) % 4];
    out.push({ at, dur: beat * 0.9, f0: hz(ch[i % 3] + 12), wave: 'triangle', gain: 0.05, pan: (i % 2 ? 0.25 : -0.25) });
    if (i % 4 === 0) out.push({ at, dur: beat * 2, f0: hz(ch[0] - 12), wave: 'sine', gain: 0.16, attack: 0.02 });
    if (i % 2 === 0) out.push({ at, dur: 0.05, f0: 1, wave: 'noise', gain: 0.03, lp: 8000 });
  }
  return out;
}

/** Render cue list [{ type, at }] + bed into stereo Float32 arrays; soft-clips at the end */
export function renderMix(length, events, { seed = 3, bpm = 112, cardAt = null } = {}) {
  const n = Math.ceil(length * RATE), L = new Float32Array(n), R = new Float32Array(n), rand = rng(seed);
  for (const v of bed(cardAt ?? length, bpm)) voice(L, R, v, rand);
  for (const e of events) for (const v of (CUES[e.type] ? CUES[e.type](e.at) : [])) voice(L, R, v, rand);
  if (cardAt != null) for (const v of CUES.card(cardAt)) voice(L, R, v, rand);
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]); R[i] = Math.tanh(R[i]); }
  const fade = Math.floor(0.25 * RATE);                       // fade the last 250 ms: no click at the end
  for (let i = 0; i < fade; i++) { const g = i / fade; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  return { L, R };
}

export function peak({ L, R }) { let p = 0; for (let i = 0; i < L.length; i++) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); return p; }

/** 16-bit PCM stereo WAV bytes */
export function wavBytes({ L, R }) {
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return new Uint8Array(buf);
}

/**
 * Turn per-frame game state samples [{ t, ...numbers/strings }] into cues with a rule map,
 * e.g. { flaps: 'flap', score: 'score', 'state=dead': 'crash' }: a numeric field that goes up
 * fires its cue; 'field=value' fires when the field becomes that value.
 */
export function eventsFromSamples(samples, rules) {
  const out = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    for (const [rule, type] of Object.entries(rules)) {
      const [field, value] = rule.split('=');
      if (value === undefined ? b[field] > a[field] : (String(b[field]) === value && String(a[field]) !== value)) out.push({ type, t: b.t });
    }
  }
  return out;
}
