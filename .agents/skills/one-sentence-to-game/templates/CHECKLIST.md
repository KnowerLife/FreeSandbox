# First-round checklist (tick in order; stop at the first "no" and make that the next round)

- [ ] `node tools/check-game.mjs <folder>` says PASS (no console or network errors, first frame not blank, input changes the screen)
- [ ] The same with `--mobile`
- [ ] I played it for 2 minutes: I understood what to do without reading anything
- [ ] Losing (or winning) happens, is clear, and restart works
- [ ] There is feedback for hits, points and failure (motion, colour, sound)
- [ ] It runs smoothly; nothing piles up over time (objects, sounds, listeners)
- [ ] No request leaves the page (check `problems` and the Network panel)
