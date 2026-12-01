export class FixedStepLoop {
  constructor({ step, dt = 1/20, maxSteps = 5 }) {
    this.step = step;
    this.dt = dt;
    this.maxSteps = maxSteps;
    this.acc = 0;
  }
  update(dt) {
    this.acc += Math.min(dt, 0.25);
    let n = 0;
    while (this.acc >= this.dt && n < this.maxSteps) {
      this.step(this.dt);
      this.acc -= this.dt;
      n++;
    }
    return n;
  }
  alpha() { return this.acc / this.dt; }
}
