// The Lantern Ferry: an original cutscene for the cutscene-script example (GameSkill, MIT).
// Beats run in order; `at` is seconds from the start, `after: 'prev'` starts when the previous beat ends,
// `after: N` starts when beat N ends (used to run two beats side by side).
export default {
  id: 'lantern-ferry',
  size: [320, 180],
  actors: {
    ferry: { x: -70, y: 128 },
    keeper: { x: 236, y: 120, pose: 'idle' },
    traveller: { x: -50, y: 124 },
  },
  camera: { x: 0, y: 0, zoom: 1 },
  beats: [
    /* 0 */ { at: 0, do: 'fade', from: 1, to: 0, dur: 1.5 },
    /* 1 */ { at: 1.0, do: 'move', actor: 'ferry', to: [150, 128], dur: 4, ease: 'inOut' },
    /* 2 */ { at: 1.0, do: 'move', actor: 'traveller', to: [170, 124], dur: 4, ease: 'inOut' },   // rides the ferry
    /* 3 */ { after: 'prev', do: 'set', actor: 'keeper', key: 'pose', value: 'lamp' },
    /* 4 */ { after: 'prev', do: 'say', actor: 'keeper', text: 'Late tide. The lamps were lit for you.', dur: 'auto' },
    /* 5 */ { after: 'prev', do: 'say', actor: 'traveller', text: 'I brought the last of the oil.', dur: 'auto' },
    /* 6 */ { after: 'prev', do: 'camera', to: { x: 40, zoom: 1.4 }, dur: 1.5, ease: 'inOut' },
    /* 7 */ { after: 5, do: 'move', actor: 'traveller', to: [214, 120], dur: 1.2, ease: 'out' },    // steps onto the dock as the camera moves
    /* 8 */ { after: 6, do: 'wait', dur: 0.4 },
    /* 9 */ { after: 'prev', do: 'cue', name: 'bell' },
    /* 10 */ { after: 'prev', do: 'say', actor: 'keeper', text: 'Then the island keeps its light.', dur: 'auto' },
    /* 11 */ { after: 'prev', do: 'wait', dur: 0.8 },
    /* 12 */ { after: 'prev', do: 'fade', from: 0, to: 1, dur: 1.2 },
  ],
};
