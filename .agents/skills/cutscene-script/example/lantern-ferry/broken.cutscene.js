// Deliberately broken script for the self-test: each beat after 0 breaks one lint rule.
export default {
  id: 'broken', size: [320, 180],
  actors: { a: { x: 10, y: 100 }, b: { x: 300, y: 100 } },
  beats: [
    /* 0 */ { at: 0, do: 'move', actor: 'a', to: [100, 100], dur: 2 },
    /* 1 */ { at: 1, do: 'move', actor: 'a', to: [150, 100], dur: 2 },          // overlaps beat 0 on the same actor
    /* 2 */ { at: 3, do: 'say', actor: 'ghost', text: 'Who is there?', dur: 'auto' }, // unknown actor
    /* 3 */ { at: 6, do: 'say', actor: 'b', text: 'This line is far too long to read in half a second.', dur: 0.5 }, // too short to read
    /* 4 */ { at: 6.2, do: 'say', actor: 'a', text: 'Me too.', dur: 'auto' },  // overlaps beat 3
    /* 5 */ { at: 8, do: 'teleport', actor: 'b' },                               // unknown do
    /* 6 */ { at: 9, do: 'move', actor: 'b', to: [900, 100], dur: 1 },          // far off stage
    /* 7 */ { after: 'prev', do: 'cue', name: 'boom' },                          // ends abruptly
  ],
};
