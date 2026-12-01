// Iteration triage: sort playtest feedback into gameplay / ui / feel / bug, lint the round, apply the
// changes to a tune, and check each item and every metric before and after (GameSkill, MIT).

export const CLASSES = ['gameplay', 'ui', 'feel', 'bug'];

export const CLASS_HELP = {
  gameplay: 'what the player has to do: rules, level layout, goals, difficulty',
  ui: 'what the screen tells the player: guidance, HUD, menus, readability',
  feel: 'how the controls answer: timing, speed, weight, forgiveness, feedback',
  bug: 'the game does something it was never meant to do',
};

const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);

export function getPath(obj, path) {
  let cur = obj;
  for (const part of String(path).split('.')) {
    if (cur == null || !has(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function hasPath(obj, path) {
  let cur = obj;
  for (const part of String(path).split('.')) {
    if (cur == null || !has(cur, part)) return false;
    cur = cur[part];
  }
  return true;
}

export function applyChanges(tune, items) {
  const out = JSON.parse(JSON.stringify(tune));
  for (const item of items || []) {
    for (const [path, value] of Object.entries(item.change || {})) {
      const parts = String(path).split('.');
      let cur = out;
      for (let i = 0; i < parts.length - 1; i++) {
        if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
    }
  }
  return out;
}

export function checkPasses(check, value) {
  if (!check) return false;
  let any = false;
  if (has(check, 'is')) { any = true; if (value !== check.is) return false; }
  if (has(check, 'between')) {
    any = true;
    const [lo, hi] = check.between;
    if (!(lo <= value && value <= hi)) return false;
  }
  if (has(check, '>=')) { any = true; if (!(value >= check['>='])) return false; }
  if (has(check, '<=')) { any = true; if (!(value <= check['<='])) return false; }
  return any;
}

export function describeCheck(check) {
  if (!check) return '';
  const m = check.metric;
  const parts = [];
  if (has(check, 'is')) parts.push(`is ${JSON.stringify(check.is)}`);
  if (has(check, 'between')) parts.push(`in ${check.between[0]}-${check.between[1]}`);
  if (has(check, '>=')) parts.push(`>= ${check['>=']}`);
  if (has(check, '<=')) parts.push(`<= ${check['<=']}`);
  return `${m} ${parts.join(' and ')}`;
}

function ownerOf(path, game) {
  for (const cls of CLASSES) {
    for (const prefix of game.AREAS[cls] || []) {
      if (String(path).startsWith(prefix)) return cls;
    }
  }
  return null;
}

export function lint(round, game) {
  const errors = [];
  const warnings = [];
  const items = round && round.items;
  if (!Array.isArray(items) || items.length === 0) {
    errors.push({ id: 'round', msg: 'no items' });
    return { errors, warnings };
  }
  if (items.filter((i) => i && !i.from).length > 3) {            // regression fixes (from) do not count
    warnings.push({ id: 'round', msg: 'more than 3 playtest items in one round: fix up to three, then play again' });
  }
  const seenIds = new Set();
  const pathOwner = new Map();
  for (const item of items) {
    const id = item && item.id;
    if (!id) { errors.push({ id: 'round', msg: 'item without id' }); continue; }
    if (seenIds.has(id)) errors.push({ id, msg: `duplicate id '${id}'` });
    seenIds.add(id);
    const cls = item.class;
    if (!CLASSES.includes(cls)) {
      errors.push({ id, msg: `unknown class '${cls}' (use gameplay, ui, feel or bug)` });
    }
    if (!item.said && !item.from) {
      errors.push({ id, msg: 'quote what the player said (said), or name the regression it fixes (from)' });
    }
    const change = item.change;
    if (!change || typeof change !== 'object' || Array.isArray(change)) {
      errors.push({ id, msg: 'change must be an object of tune paths' });
    } else {
      const paths = Object.keys(change);
      if (paths.length > 3) warnings.push({ id, msg: 'one idea per item: split this change' });
      const prefixes = (game.AREAS[cls] || []);
      for (const p of paths) {
        if (!hasPath(game.base, p)) errors.push({ id, msg: `change '${p}' is not in the tune` });
        if (CLASSES.includes(cls) && !prefixes.some((pre) => String(p).startsWith(pre))) {
          const owner = ownerOf(p, game);
          const allowed = prefixes.length ? prefixes.map((x) => x + '*').join(', ') : 'code (no tune keys)';
          errors.push({ id, msg: `${cls} items may only change ${allowed}; '${p}' belongs to ${owner || 'no area'}` });
        }
        if (pathOwner.has(p)) errors.push({ id, msg: `'${p}' is also changed by ${pathOwner.get(p)}` });
        else pathOwner.set(p, id);
      }
    }
    const check = item.check;
    if (!check || !has(check, 'metric')) {
      errors.push({ id, msg: 'every item needs a check: { metric, is | between | >= | <= }' });
    } else if (!has(game.METRICS, check.metric)) {
      errors.push({ id, msg: `unknown metric '${check.metric}'` });
    } else {
      if (!has(check, 'is') && !has(check, 'between') && !has(check, '>=') && !has(check, '<=')) {
        errors.push({ id, msg: 'check needs is, between, >= or <=' });
      }
      const mc = game.METRICS[check.metric].class;
      if (CLASSES.includes(cls) && mc !== cls) {
        warnings.push({ id, msg: `checked by a ${mc} metric: is this really a ${cls} problem?` });
      }
    }
    if (!item.why) warnings.push({ id, msg: 'say why this change answers what the player said (why)' });
  }
  return { errors, warnings };
}

export function evaluate(round, game) {
  const items = (round && round.items) || [];
  const before = {};
  for (const name of Object.keys(game.METRICS)) before[name] = game.METRICS[name].run(game.base);
  const afterTune = applyChanges(game.base, items);
  const after = {};
  for (const name of Object.keys(game.METRICS)) after[name] = game.METRICS[name].run(afterTune);

  const rows = items.map((item) => {
    const metric = item.check && item.check.metric;
    const b = before[metric];
    const a = after[metric];
    // the same check with every other item applied but not this one: does this change make the difference?
    const w = game.METRICS[metric].run(applyChanges(game.base, items.filter((o) => o !== item)));
    return {
      id: item.id,
      class: item.class,
      said: item.said || item.from,
      change: item.change,
      check: describeCheck(item.check),
      before: b,
      after: a,
      without: w,
      passedBefore: checkPasses(item.check, b),
      passedWithout: checkPasses(item.check, w),
      passed: checkPasses(item.check, a),
    };
  });

  const regressions = [];
  for (const name of Object.keys(game.METRICS)) {
    const m = game.METRICS[name];
    if (m.good(before[name]) && !m.good(after[name])) {
      regressions.push({ metric: name, before: before[name], after: after[name], about: m.about });
    }
  }

  const ok = rows.every((r) => r.passed) && regressions.length === 0;
  return { before, after, items: rows, regressions, ok };
}

const fmt = (v) => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v));
const esc = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|');

export function table(evaluation) {
  const lines = [
    '| id | class | player said | change | check | before | after | result |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const r of evaluation.items) {
    const change = Object.entries(r.change || {})
      .map(([p, v]) => `${p}=${typeof v === 'number' || typeof v === 'boolean' ? v : JSON.stringify(v)}`)
      .join(', ');
    lines.push(
      `| ${esc(r.id)} | ${esc(r.class)} | ${esc(r.said)} | ${esc(change)} | ${esc(r.check)} | ${esc(fmt(r.before))} | ${esc(fmt(r.after))} | ${r.passed ? 'PASS' : 'FAIL'} |`
    );
  }
  if (evaluation.regressions.length) {
    lines.push('', '**Regressions**');
    for (const g of evaluation.regressions) {
      lines.push(`- ${g.metric}: ${fmt(g.before)} -> ${fmt(g.after)} (${g.about})`);
    }
  }
  return lines.join('\n');
}
