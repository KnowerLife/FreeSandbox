# Audio design: forest biome

_Sample output written by GameSkill to show the format; not produced by a live agent run._

## Active set

Active set (team.size: individual): sound-designer. Not spawned this run: audio-director, accessibility-specialist, technical-artist, engine specialist, gameplay-programmer — consulted through sound-designer.

## Direction

Lantern Keep is a quiet, damp, exploratory game: a lantern-carrying explorer wades through a flooded forest. The audio direction leans on close, intimate detail — water, wood, breath, and the lantern's own small voice — rather than a large score. The lantern is the emotional and mechanical center: its glow is the player's light, and its oil level is the player's clock. Sound should make the player feel the lantern's warmth and its slow dying, and should never carry information that is not also visible. The palette is organic and low-mid: wet footsteps, dripping canopy, distant frog chorus, and a soft, humming lantern tone that thins as oil runs low.

## Audio events

| Event | Category | Gameplay-critical | Visual cue | Volume | Pitch var | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Lantern flicker low-oil warning | SFX | Yes | Lantern glow pulses amber | -6 dB | ±2% | Loops while oil < 20%; intensity rises as oil falls; never the only signal |
| Water rising | Ambience | No | Waterline visibly climbs on banks | -18 dB | ±1% | Slow swell loop; crossfades with depth zones |
| Frog chorus ambience | Ambience | No | None (ambient) | -24 dB | ±3% | Day/night variation; ducks under dialogue |
| Footsteps in shallow water | SFX | No | Ripple rings at feet | -12 dB | ±8% | Surface-aware: shallow, deep, mud |
| UI menu click | UI | No | Button press highlight | -10 dB | 0% | Short, dry, consistent |
| Spirit whisper near secret | Voice | Yes | Glyph shimmer + subtitle | -8 dB | ±1% | One-shot on proximity; subtitle always shown |
| Lantern relight | SFX | No | Flame flare and glow restore | -6 dB | ±2% | Plays on successful relight |
| Distant tree fall | Ambience | No | Canopy shake in distance | -20 dB | ±2% | Rare one-shot; capped peak level |

## Accessibility

- All gameplay-critical audio events have a visual cue (see table) and are never audio-only.
- Subtitles are shown for all voice and spirit-whisper lines, with speaker labels.
- Sudden loud events are capped at -6 dB peak and have no sharp transients above that ceiling.
- The low-oil warning combines a looping tone with a pulsing amber glow so it is readable with sound off.
- No audio-only states: every state the player must react to is also visible.

## Integration plan

Engine-neutral bus layout:

- Master
  - Music
  - SFX
  - Ambience
  - UI
  - Voice

Ducking rules:

- Voice ducks Ambience by -6 dB and Music by -4 dB while a line plays.
- UI does not duck anything.
- The low-oil warning sits on SFX and is exempt from ducking so it stays audible.

Streaming vs preload:

- Preload: UI clicks, lantern relight, footsteps (short, frequently used).
- Stream: Ambience beds (water rising, frog chorus) and Music.
- One-shots (spirit whisper, distant tree fall) are preloaded and pooled.

## Engine notes

Engine validation: NOT ASSESSED — no engine configured (`engine.name` unset in `project.yaml`). The bus layout and ducking rules above are engine-neutral and must be re-checked by the engine specialist once an engine is chosen.

## Summary

- Events: 8
- Estimated assets: 14 (loops and one-shots counted separately; footsteps split by surface)
- Tasks: author lantern low-oil loop, author water-rise ambience, author frog chorus day/night variants, record shallow-water footsteps, author UI click, record spirit whisper, author relight, author distant tree fall, wire bus layout, wire ducking, wire streaming/preload split.

## Open questions

- Should the low-oil warning escalate in pitch or only in volume and glow?
- Is the frog chorus allowed to include a rare "silence" beat for tension, or does that risk reading as a bug?
- Do we need a separate underwater bus for fully submerged sections?
- Should spirit whispers be voiced or purely tonal?

Verdict: **COMPLETE — engine validation NOT ASSESSED (no engine configured)** — audio design document produced; the engine specialist never reviewed the integration plan.
