/**
 * Deterministic-ish fixed-step simulation shell.
 * Runs same logic shape on client and server; rendering is separate.
 */
export class Simulation {
  constructor({ world, tickRate = 20 } = {}) {
    this.world = world;
    this.tickRate = tickRate;
    this.dt = 1 / tickRate;
    this.acc = 0;
    this.inputQueue = [];
  }

  enqueueInput(input) { this.inputQueue.push(input); }

  step(dt) {
    this.acc += dt;
    let steps = 0;
    while (this.acc >= this.dt && steps < 5) {
      this.tick();
      this.acc -= this.dt;
      steps++;
    }
    return steps;
  }

  tick() {
    this.world.tick++;
    // Drain inputs; real implementation should validate and apply movement/actions.
    while (this.inputQueue.length) {
      const cmd = this.inputQueue.shift();
      if (cmd?.type === 'set_block') this.world.applyCommand(cmd);
    }
    // Entity simulation hook (mobs/drops/projectiles) goes here on server.
  }
}
