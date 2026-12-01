// GameSkill test: a 3-frame animation written the way SKILL.md "Animation" describes
pal({ k: "#1b1630", g: "#8ccf63", w: "#fff6e0" })
anim("blob", { outline: "k", fps: 6 }, `
  .gg.
  gwwg
  gggg`, frame(), frame(grid(1, 1, "kk")), frame(grid(0, 2, "....")))
