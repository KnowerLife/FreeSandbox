// A crate slides down a ramp and settles on the dock. Matter.js, fixed 60 Hz steps,
// so the same input always gives the same result (needed for replays and tests).
import Matter from "matter-js";

export function dropCrate({ steps = 600, crateX = 120 } = {}) {
  const { Engine, Bodies, Composite } = Matter;
  const engine = Engine.create();
  const ground = Bodies.rectangle(320, 350, 640, 20, { isStatic: true, label: "dock" });
  const ramp = Bodies.rectangle(200, 250, 300, 12, { isStatic: true, angle: 0.35, label: "ramp" });
  const crate = Bodies.rectangle(crateX, 100, 30, 30, { label: "crate", friction: 0.05 });
  Composite.add(engine.world, [ground, ramp, crate]);
  let touchedRamp = false;
  Matter.Events.on(engine, "collisionStart", (e) => {
    for (const p of e.pairs) if ([p.bodyA.label, p.bodyB.label].includes("ramp")) touchedRamp = true;
  });
  for (let i = 0; i < steps; i++) Engine.update(engine, 1000 / 60);
  return { x: crate.position.x, y: crate.position.y, speed: crate.speed, touchedRamp };
}
