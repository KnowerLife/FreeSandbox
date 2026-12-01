// Lantern Moth title sting score: a soft night pad and a plucked motif that waits for the flare,
// then a warm hit, letter ticks and a shimmer on the tagline. Built with the skill's synth (audio.mjs build).
import { DUR, BPM, CUES } from './timeline.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  const pad = S.bus('pad', { gain: 0.5, reverb: 0.45, duck: 0.6, highpass: 140 });
  const pluck = S.bus('pluck', { gain: 0.42, reverb: 0.35, duck: 0.7 });
  const low = S.bus('low', { gain: 0.6, duck: 0.5 });
  const sfx = S.bus('sfx', { gain: 0.8, reverb: 0.25 });
  const prog = [['D3', 'sus2'], ['B2', 'min7'], ['G2', 'maj7']];
  const hit = CUES.find(c => c.sfx === 'impact').t;
  for (let bar = 0; bar < 3; bar++) {
    const [root, q] = prog[bar], t = S.bar(bar), after = t >= hit - 1e-6;
    pad.add(S.pad(S.chord(S.midi(root) + 12, q), S.bar(1) * 0.98, { cutoff: after ? 2400 : 1100 }), t);
    if (after || bar === 1) low.add(S.bass(root, S.bar(1) * 0.9, { cutoff: 380, sub: 0.5 }), t);
  }
  const motif = ['F#5', 'A5', 'D6', 'E6', 'A5', 'F#5'];
  motif.forEach((n, i) => pluck.add(S.pluck(n, S.beat(0.9)), S.beat(i), { gain: 0.5, pan: (i % 2 ? 0.25 : -0.25) }));
  sfx.add(S.riser(S.bar(1)), hit - S.bar(1), { gain: 0.35 });
  for (const c of CUES) {
    if (c.sfx === 'pop') sfx.add(S.pop('A5'), c.t, { gain: 0.45 });
    if (c.sfx === 'flap') sfx.add(S.whoosh(0.18), c.t - 0.1, { gain: 0.25, pan: Math.sin(c.t * 3) * 0.5 });
    if (c.sfx === 'impact') { sfx.add(S.impact(), c.t, { gain: 0.7 }); S.duck(c.t, 1); }
    if (c.sfx === 'tick') sfx.add(S.tick(), c.t, { gain: 0.3, pan: Math.sin(c.t * 9) * 0.4 });
    if (c.sfx === 'shimmer') sfx.add(S.shimmer(1.2), c.t, { gain: 0.45 });
  }
}
