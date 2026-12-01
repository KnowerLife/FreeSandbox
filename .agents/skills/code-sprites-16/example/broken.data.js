// Deliberately broken sprite data for the self-test: each sprite breaks one rule.
export default {
  palette: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179',
    '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57', '#ff00ff'],
  sprites: {
    ragged: { frames: [['.00.', '0110', '011', '.00.']] },
    badchar: { frames: [['.00.', '0g10', '0110', '.00.']] },
    empty: { frames: [['....', '....']] },
    resized: { frames: [['00', '00'], ['000', '000', '000']] },
  },
};
