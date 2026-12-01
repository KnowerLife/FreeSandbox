// GameSkill test: one asset uses a colour key that is not in the palette
pal({ k: "#1b1630", g: "#8ccf63" })
sprite("good", "gg\ngg")
sprite("broken", `
  gzg
  ggg`)
