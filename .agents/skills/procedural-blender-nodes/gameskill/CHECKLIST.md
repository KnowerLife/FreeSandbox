# Video to Blender (procedural-blender-nodes): self-check / 自检清单

- [ ] 节点组按它做的东西命名，每个组和每个输入都写描述 / Name groups for what they make, describe every group and input
- [ ] 修改器输入用 set_modifier_inputs，不要用 mod["Socket_2"] / Set modifier inputs with set_modifier_inputs, never mod["Socket_2"]
- [ ] 共享节点组只建一次，别在原地重建 / Build shared groups once, never rebuild them in place
- [ ] 动画组接收秒为单位的 Time 输入，只有顶层修改器组读 Scene Time / Animated groups take Time in seconds; only the top modifier group reads Scene Time
- [ ] 交付前重开文件验证、换输入试、重建两次比对图 dump / Reopen and validate, try other inputs, rebuild twice and diff graph dumps
