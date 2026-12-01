// Lantern Moth title sting: shared clock for picture and sound (GameSkill example for motion-showreel).
// Lantern Moth is GameSkill's own one-button flight game (mechanic-one-button-flight).
export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const b = n => n * BEAT;
export const revealOn = (hit, dur, reveal = 0) => hit - reveal * dur;

export const DUR = b(12); // 6 s, three bars

export const SHOTS = [
  { id: 'approach', t0: b(0), t1: b(6) },   // the moth spirals in toward a swinging lantern
  { id: 'title', t0: b(6), t1: b(10) },     // the lantern flares, the title springs up letter by letter
  { id: 'card', t0: b(10), t1: b(12) },     // tagline; the moth keeps circling the light
];

const TITLE = 'LANTERN MOTH';
export const CUES = [
  { t: b(0.5), sfx: 'pop' },
  ...[1, 2, 3, 4, 5].map(i => ({ t: b(i), sfx: 'flap' })),
  { t: b(6), sfx: 'impact' },
  ...[...TITLE].map((ch, i) => ch === ' ' ? null : { t: b(6.5) + i * BEAT / 4, sfx: 'tick' }).filter(Boolean),
  { t: b(10), sfx: 'shimmer' },
];
export const HOLDS = [];
export const DROPS = [b(6)];
