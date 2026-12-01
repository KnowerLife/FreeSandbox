# Godot Headless Testing: self-check / 自检清单

- [ ] 运行器自己数通过和失败，最后 quit(1 if failed > 0 else 0) / The runner counts results and ends with quit(1 if failed > 0 else 0)
- [ ] 测试里不用裸 assert() / No bare assert() in test runners
- [ ] 每个测试返回 bool，没正常结束的算失败 / Each test returns bool; one that did not finish counts as failed
- [ ] 需要帧或计时器的测试先 await process_frame / Tests that need a frame or timer await process_frame first
- [ ] 新检出先 --import，CI 步骤加超时 / Run --import on a fresh checkout and set a CI step timeout
