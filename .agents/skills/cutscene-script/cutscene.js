// cutscene.js - scripted cutscenes as data: schedule, lint, pure stateAt, player (GameSkill cutscene-script, MIT)

const EASES = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inOut: (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)),
};

const INSTANT = new Set(['cue', 'set']);
const KNOWN = new Set(['fade', 'move', 'say', 'camera', 'wait', 'cue', 'set']);

function ease(name) {
  return EASES[name] || EASES.linear;
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function readingTime(text) {
  const words = String(text == null ? '' : text).split(/\s+/).filter(Boolean).length;
  return Math.max(1.2, words * 0.32 + 0.6);
}

function beatDur(beat) {
  if (INSTANT.has(beat.do)) return 0;
  if (beat.do === 'say' && beat.dur === 'auto') return readingTime(beat.text);
  if (beat.do === 'wait') return typeof beat.dur === 'number' ? beat.dur : 0;
  return typeof beat.dur === 'number' ? beat.dur : 0;
}

function schedule(script) {
  const beats = (script && script.beats) || [];
  const out = [];
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    let start;
    if (b.after === 'prev') {
      if (i === 0) throw new Error(`beat ${i}: 'after: prev' has no previous beat`);
      start = out[i - 1].end;
    } else if (typeof b.after === 'number') {
      if (!Number.isInteger(b.after) || b.after < 0 || b.after >= i) {
        throw new Error(`beat ${i}: 'after' references beat ${b.after} which is not earlier`);
      }
      start = out[b.after].end;
    } else if (typeof b.at === 'number') {
      start = b.at;
    } else {
      start = i === 0 ? 0 : out[i - 1].end;
    }
    const dur = beatDur(b);
    out.push({ ...b, i, start, end: start + dur, dur });
  }
  return out;
}

function duration(script) {
  const s = schedule(script);
  let end = 0;
  for (const b of s) if (b.end > end) end = b.end;
  return end;
}

function stateAt(script, t) {
  const sched = schedule(script);
  const actors = {};
  const startActors = (script && script.actors) || {};
  for (const name of Object.keys(startActors)) {
    actors[name] = { ...startActors[name] };
  }
  const camStart = (script && script.camera) || {};
  const camera = { x: camStart.x || 0, y: camStart.y || 0, zoom: camStart.zoom == null ? 1 : camStart.zoom };
  let fade = 0;
  let line = null;
  const cues = [];

  const ordered = sched.slice().sort((a, b) => a.start - b.start || a.i - b.i);

  for (const b of ordered) {
    if (b.start > t) break;
    // at or past the end (with float slack, e.g. 16.22 + 1.2) a beat has its final value
    const u = b.dur > 0 && t < b.end - 1e-9 ? Math.min(1, Math.max(0, (t - b.start) / b.dur)) : 1;
    const e = ease(b.ease)(u);
    switch (b.do) {
      case 'fade': {
        const from = typeof b.from === 'number' ? b.from : fade;
        const to = typeof b.to === 'number' ? b.to : from;
        fade = u >= 1 ? to : lerp(from, to, e);
        break;
      }
      case 'move': {
        const a = actors[b.actor];
        if (a && Array.isArray(b.to)) {
          const fx = a.x, fy = a.y;
          a.x = u >= 1 ? b.to[0] : lerp(fx, b.to[0], e);
          a.y = u >= 1 ? b.to[1] : lerp(fy, b.to[1], e);
        }
        break;
      }
      case 'camera': {
        const to = b.to || {};
        const from = { x: camera.x, y: camera.y, zoom: camera.zoom };
        for (const k of ['x', 'y', 'zoom']) {
          if (typeof to[k] === 'number') {
            camera[k] = u >= 1 ? to[k] : lerp(from[k], to[k], e);
          }
        }
        break;
      }
      case 'set': {
        const a = actors[b.actor];
        if (a) a[b.key] = b.value;
        break;
      }
      case 'cue': {
        cues.push(b.name);
        break;
      }
      case 'say': {
        if (t >= b.start && t < b.end) {
          line = { actor: b.actor, text: b.text, progress: b.dur > 0 ? u : 1 };
        } else if (t >= b.end && b.end > b.start) {
          // keep last line only if it's the most recent say
        }
        break;
      }
      default:
        break;
    }
  }

  // determine active say line (last say whose [start,end) contains t)
  line = null;
  for (const b of ordered) {
    if (b.do !== 'say') continue;
    if (t >= b.start && t < b.end) {
      const u = b.dur > 0 ? (t - b.start) / b.dur : 1;
      line = { actor: b.actor, text: b.text, progress: Math.min(1, Math.max(0, u)) };
    }
  }

  return {
    t,
    actors,
    camera,
    fade,
    line,
    cues,
    done: t >= duration(script),
  };
}

function lint(script, opts = {}) {
  const maxLength = opts.maxLength == null ? 60 : opts.maxLength;
  const readingSpeed = opts.readingSpeed == null ? 1 : opts.readingSpeed;
  const issues = [];
  const beats = (script && script.beats) || [];
  const actors = (script && script.actors) || {};
  const size = (script && script.size) || [0, 0];

  let sched;
  try {
    sched = schedule(script);
  } catch (e) {
    issues.push({ level: 'error', beat: null, msg: e.message });
    return issues;
  }

  const hasActor = (n) => Object.prototype.hasOwnProperty.call(actors, n);

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const sb = sched[i];
    if (!KNOWN.has(b.do)) {
      issues.push({ level: 'error', beat: i, msg: `unknown do '${b.do}'; use one of ${[...KNOWN].join(', ')}` });
      continue;
    }
    if (b.after !== undefined && b.after !== 'prev' && typeof b.after !== 'number') {
      issues.push({ level: 'error', beat: i, msg: `'after' must be 'prev' or a beat index; got ${JSON.stringify(b.after)}` });
    }
    if (typeof b.after === 'number' && (b.after < 0 || b.after >= i)) {
      issues.push({ level: 'error', beat: i, msg: `'after' references beat ${b.after} which is not earlier; use an index < ${i}` });
    }
    if (b.dur !== undefined && b.dur !== 'auto') {
      if (typeof b.dur !== 'number' || !isFinite(b.dur) || b.dur < 0) {
        issues.push({ level: 'error', beat: i, msg: `dur must be a non-negative number or 'auto'; got ${JSON.stringify(b.dur)}` });
      }
    }
    if (b.do === 'move') {
      if (!Array.isArray(b.to) || b.to.length < 2) issues.push({ level: 'error', beat: i, msg: `move needs 'to: [x, y]'` });
      if (b.dur === undefined) issues.push({ level: 'error', beat: i, msg: `move needs 'dur'` });
      if (!hasActor(b.actor)) issues.push({ level: 'error', beat: i, msg: `move references unknown actor '${b.actor}'; add it to actors` });
    }
    if (b.do === 'say') {
      if (b.text === undefined) issues.push({ level: 'error', beat: i, msg: `say needs 'text'` });
      if (!hasActor(b.actor)) issues.push({ level: 'error', beat: i, msg: `say references unknown actor '${b.actor}'; add it to actors` });
      if (typeof b.dur === 'number') {
        const need = readingTime(b.text) / (readingSpeed || 1);
        if (b.dur < need) {
          issues.push({ level: 'warn', beat: i, msg: `say dur ${b.dur}s is shorter than reading time ${need.toFixed(2)}s; players cannot read it (raise dur or use 'auto')` });
        }
      }
    }
    if (b.do === 'set') {
      if (!hasActor(b.actor)) issues.push({ level: 'error', beat: i, msg: `set references unknown actor '${b.actor}'; add it to actors` });
      if (b.key === undefined) issues.push({ level: 'error', beat: i, msg: `set needs 'key'` });
    }
    if (b.do === 'camera') {
      if (!b.to || typeof b.to !== 'object') issues.push({ level: 'error', beat: i, msg: `camera needs 'to: {x?, y?, zoom?}'` });
    }
    if (b.do === 'fade') {
      if (b.to === undefined) issues.push({ level: 'error', beat: i, msg: `fade needs 'to'` });
    }
    if (b.do === 'move' && Array.isArray(b.to) && size.length >= 2) {
      const [w, h] = size;
      const [x, y] = b.to;
      if (x < -64 || y < -64 || x > w + 64 || y > h + 64) {
        issues.push({ level: 'warn', beat: i, msg: `move target [${x}, ${y}] is more than 64px outside stage [${w}, ${h}]; check coordinates` });
      }
    }
  }

  // overlapping moves on same actor
  for (let i = 0; i < sched.length; i++) {
    const a = sched[i];
    if (a.do !== 'move') continue;
    for (let j = i + 1; j < sched.length; j++) {
      const b = sched[j];
      if (b.do !== 'move' || b.actor !== a.actor) continue;
      if (a.start < b.end && b.start < a.end) {
        issues.push({ level: 'error', beat: j, msg: `move on actor '${a.actor}' overlaps beat ${i}; stagger them or use 'after'` });
      }
    }
  }

  // overlapping says
  for (let i = 0; i < sched.length; i++) {
    const a = sched[i];
    if (a.do !== 'say') continue;
    for (let j = i + 1; j < sched.length; j++) {
      const b = sched[j];
      if (b.do !== 'say') continue;
      if (a.start < b.end && b.start < a.end) {
        issues.push({ level: 'warn', beat: j, msg: `say overlaps beat ${i}; stagger them so players can read both` });
      }
    }
  }

  const total = duration(script);
  if (total > maxLength) {
    issues.push({ level: 'warn', beat: null, msg: `total duration ${total.toFixed(2)}s exceeds maxLength ${maxLength}s; trim beats or raise maxLength` });
  }

  if (beats.length > 0) {
    const last = beats[beats.length - 1];
    if (!['fade', 'wait', 'say'].includes(last.do)) {
      issues.push({ level: 'warn', beat: beats.length - 1, msg: `script ends abruptly on '${last.do}'; end with a 'fade', 'wait', or 'say'` });
    }
  }

  return issues;
}

function createPlayer(script, opts = {}) {
  const onCue = opts.onCue;
  const sched = schedule(script);
  const total = duration(script);
  const cueBeats = sched.filter((b) => b.do === 'cue').sort((a, b) => a.start - b.start || a.i - b.i);
  let t = 0;
  const fired = new Set();

  function fireCuesUpTo(prevT, newT) {
    for (const b of cueBeats) {
      if (b.start <= newT && !fired.has(b.i)) {      // a cue at t = 0 fires on the first update
        fired.add(b.i);
        if (onCue) onCue(b.name);
      }
    }
  }

  function rearm(newT) {
    for (const b of cueBeats) {
      if (b.start > newT) fired.delete(b.i);
    }
  }

  return {
    update(dt) {
      if (!(dt >= 0)) return;
      const prev = t;
      t = Math.min(total, t + dt);
      fireCuesUpTo(prev, t);
    },
    seek(newT) {
      const prev = t;
      t = Math.max(0, Math.min(total, newT));
      if (t >= prev) {
        fireCuesUpTo(prev, t);
      } else {
        rearm(t);
      }
    },
    skip() {
      const prev = t;
      t = total;
      fireCuesUpTo(prev, t);
    },
    get t() {
      return t;
    },
    get done() {
      return t >= total;
    },
    get state() {
      return stateAt(script, t);
    },
  };
}

export { schedule, duration, stateAt, lint, createPlayer };
