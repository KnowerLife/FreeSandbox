// Lantern Courier: Kaplay draws, runs the game and plays the chime; ink writes the briefing.
// Arrow keys or A/D walk; reach the pier to deliver.
import kaplay from "../../node_modules/kaplay/dist/kaplay.mjs";

const TRACK = 5; // steps from dock to pier
const state = { started: false, x: 0, promised: 1, delivered: 0, chimes: 0, log: [] };


// ---- ink briefing ----
const storyJson = await (await fetch("story.json")).json();
const story = new inkjs.Story(storyJson);
story.ChoosePathString("dock");
const talk = document.getElementById("talk");
function showTalk() {
  talk.textContent = "";
  while (story.canContinue) {
    const line = story.Continue().trim();
    state.log.push(line);
    const p = document.createElement("div");
    p.textContent = line;
    talk.append(p);
    if (story.currentTags.includes("start")) {
      state.started = true;
      state.promised = Number(story.variablesState.lanterns_promised);
    }
  }
  story.currentChoices.forEach((c) => {
    const b = document.createElement("button");
    b.textContent = c.text;
    b.onclick = () => { story.ChooseChoiceIndex(c.index); showTalk(); };
    talk.append(b);
  });
}

// ---- Kaplay scene ----
const k = kaplay({ canvas: document.getElementById("game"), width: 640, height: 300,
  background: [16, 20, 31], global: false, crisp: true, debug: false });
k.loadSound("chime", "chime.wav");
const chime = () => { k.play("chime", { volume: 0.5 }); state.chimes += 1; };
const slot = (i) => 80 + i * 96;
k.add([k.rect(560, 10), k.pos(40, 236), k.color(84, 64, 46)]); // boardwalk
for (let i = 0; i <= TRACK; i++) k.add([k.rect(6, 50), k.pos(slot(i) - 3, 236), k.color(60, 46, 34)]);
k.add([k.rect(40, 70), k.pos(slot(TRACK) - 20, 166), k.color(46, 58, 88)]); // pier hut
const lamp = k.add([k.circle(9), k.pos(slot(TRACK), 152), k.color(60, 60, 70)]);
const courier = k.add([k.rect(22, 34), k.pos(slot(0), 202), k.anchor("center"), k.color(232, 226, 207)]);
const carried = k.add([k.circle(6), k.pos(slot(0) + 14, 196), k.color(242, 184, 75)]);
const hud = k.add([k.text("", { size: 16 }), k.pos(16, 14), k.color(232, 226, 207)]);

function step(dx) {
  if (!state.started || state.delivered >= state.promised) return;
  state.x = Math.max(0, Math.min(TRACK, state.x + Math.sign(dx)));
  if (state.x === TRACK) {
    state.delivered += 1;
    chime();
    if (state.delivered < state.promised) state.x = 0;
  }
}
k.onKeyPress(["right", "d"], () => step(1));
k.onKeyPress(["left", "a"], () => step(-1));
k.onUpdate(() => {
  courier.pos.x = slot(state.x);
  carried.pos.x = slot(state.x) + 14;
  carried.hidden = state.delivered >= state.promised;
  lamp.color = state.delivered > 0 ? k.rgb(242, 184, 75) : k.rgb(60, 60, 70);
  hud.text = !state.started ? "Talk to the dock keeper"
    : state.delivered >= state.promised ? `All ${state.promised} delivered. The pier is lit.`
    : `Lanterns ${state.delivered}/${state.promised}  (arrow keys)`;
});

showTalk();
// Hooks for the headless test: same code paths as the buttons and keys.
window.__courier = {
  state,
  choose: (text) => { const c = story.currentChoices.find((x) => x.text === text); if (!c) return false; story.ChooseChoiceIndex(c.index); showTalk(); return true; },
  step,
  soundLoaded: () => Boolean(k.getSound("chime")),
  ready: true,
};
