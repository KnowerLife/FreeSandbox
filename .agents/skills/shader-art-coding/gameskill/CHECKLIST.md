# Shader Art Coding (GLSL / Shadertoy): self-check / 自检清单

- [ ] 先说清画面：主体、镜头、材质、光、动作 / State the image first: subject, camera, materials, light, motion
- [ ] 用 search 找库函数，按名字调用，不手抄 / Find library functions with search and call them by name; never paste them
- [ ] bundle 之后 check 必须 0 错误（装了 glslangValidator 就会编译） / After bundle, check reports 0 errors (and compiles when glslangValidator is installed)
- [ ] 不用 sin 哈希、gl_FragColor、#version 和自定义 uniform / No sine hash, gl_FragColor, #version line or custom uniforms
- [ ] 留 DEBUG_MODE 和顶部命名的美术参数，并真的渲染出来看 / Keep DEBUG_MODE and named art constants at the top, and actually render and look
- [ ] 说明是怎么编译检查的；只写原创画面，不复刻现有游戏 / Say how it was compile-checked; original scenes only, never a remake of an existing game
