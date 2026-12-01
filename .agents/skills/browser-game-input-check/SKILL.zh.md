# 网页游戏键盘输入自检

GameSkill 原创（MIT）。模块：界面与输入 · 入门。

网页游戏的键盘代码常从 `keys[e.key] = true` 开始，然后坏在同样的八个地方：AZERTY 键盘上 WASD 不能用、按住键会反复触发、方向键和空格把页面滚走、alt-tab 后键卡住、同一动作的两个键松开一个就停、快速点按丢失、在输入框打名字时角色在动，以及固定步长下帧卡顿时一次按键触发两三次。这个 skill 提供一个避开全部问题的输入模块，以及一个在真实浏览器里证明它的检查器。

![示例游戏 Lantern Moth（灯蛾），检查器跑完后的画面](shots/lantern-moth.png)

## 用法
1. 把 `input.js` 拷进游戏（ES 模块，约 150 行，无依赖）：
   ```js
   import { createInput } from './input.js';
   const input = createInput(window, undefined, { expose: true });   // expose：让检查器能读到
   function step(dt) {            // 你的固定步长更新
     input.update();              // 每个固定步长调用一次，放在最前面——不是每个显示帧一次
     const dx = input.axis('left', 'right');
     if (input.pressed('action')) jump();
   }
   ```
   动作和按键：`left right up down action pause` -> 方向键/WASD、空格/J、Esc/P。第二个参数可传自己的映射，按 `event.code` 写（`{ jump: ['Space', 'KeyK'] }`）。
2. 对游戏运行检查器（URL，或本地 .html 文件/文件夹，脚本会自己起服务）：
   ```bash
   node tools/input_check.mjs path/to/index.html --count "window.__game.state().jumps"
   ```
   `--count` 是"游戏执行了几次这个动作"的 JS 表达式，这样检查的是游戏本身，而不只是输入模块。其他参数：`--focus 选择器`（默认 `canvas`）、`--text 选择器`、`--taps N`（默认 3，不要超过弹药/次数上限）、`--shot 文件.png`、`--json 文件`、`--chrome 路径` 或 `CHROME=`。退出码 0 全过，1 有失败，2 跑不起来。
3. 按每个 FAIL 下面的 `fix:` 修，再跑一次。

不用 input.js、用自己的输入代码？暴露 `window.__gameInput = { debug: () => ({ held: [...动作], presses: {动作: 次数} }) }`，同样的检查都能跑。不暴露时只跑页面级检查（滚动、浏览器快捷键、JS 报错）。

## 15 项检查
| 检查 | 常见 bug | 修法 |
| --- | --- | --- |
| 探针和焦点 | - | 暴露 debug()，点击目标存在 |
| 按住（含系统重复）只算一次；松开即释放 | `keydown` 反复触发 | press 忽略 `event.repeat` |
| AZERTY：W 的物理位置能用，印着 W 的键不能 | 用了 `event.key` | 绑定 `event.code` |
| 上 + 左同时按住 | 只记一个"当前键" | 用按住键的集合 |
| 两个键同一动作 | 松开一个就清掉动作 | 按动作统计按住的键码 |
| 窗口失焦释放按键 | alt-tab 后卡键 | 在 `blur` / `visibilitychange` 时重置 |
| N 次快速点按 = N 次 press、N 次游戏动作 | 只采样"现在按着吗" | 事件里排队边沿，update() 里处理 |
| 70 ms 卡顿中按一次只执行一次 | 固定步长却每显示帧 `update()` | 每个固定步长 `update()` 一次 |
| 在输入框打字 | 游戏对打字有反应 | 忽略 input/textarea/select/contenteditable |
| 方向键和空格不滚动页面 | 没有 `preventDefault` | 只对绑定的键 preventDefault |
| Tab、F5、Ctrl+R、Ctrl+W 不被拦 | 一刀切 preventDefault | 不拦未绑定的键和 Ctrl/Meta 组合 |
| 没有 JavaScript 报错 | - | 先修控制台报错 |

## 规则
- 按 `event.code` 绑定；需要给玩家显示键名时用 `navigator.keyboard?.getLayoutMap()`。
- 每个模拟步长恰好调用一次 `input.update()`，在游戏逻辑读输入之前。
- 不拦游戏没用到的键，永远不拦 Ctrl/Cmd 快捷键。
- 手柄、触屏和改键界面不在本 skill 范围内，放在各自的模块里。

## 自检
- `--count` 指向真实游戏动作时，`input_check.mjs` 输出 `15/15 passed`
- 游戏在固定步长内部调用 `input.update()`
- 页面比窗口高时，用方向键和空格玩不会滚动页面

## 文件
- `input.js` 即插即用的模块；`tools/input_check.mjs` 检查器（通过 Node 22 自带的 WebSocket 走 Chrome DevTools 协议，无需安装包）
- `example/lantern-moth/` 我们自己的小游戏（`index.html` + `input.js`）和故意写坏的副本（`broken.html` + `naive-input.js`），后者会在 8 项上失败
- `test/run_tests.mjs` 18 项检查：input.js 单元测试、游戏 15/15、坏副本正好 8 个 FAIL、没有探针的页面、会报错的页面、不存在的文件
