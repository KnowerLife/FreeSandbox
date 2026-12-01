// Game UI lint rules, run inside the page (a browser or headless Chrome). gameskill.dev original, MIT.
// window.uiLint(scope?) returns [{ id, ok, detail }]. Each rule measures computed styles, not class names,
// so it works on any framework's output. Thresholds are deliberate: change them per project, on purpose.
(function (root) {
  const CLICHES = ['embark', 'unleash', 'epic journey', 'adventure awaits', 'immersive', 'seamless', 'elevate', 'unlock your', 'level up your', 'next-level', 'legendary experience'];
  const EMOJI = /\p{Extended_Pictographic}/u;
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
  const rgb = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; };
  const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function backdrop(el) {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' || s.backdropFilter !== 'none') return null;   // over a gradient, image or glass: not measurable
      const c = rgb(s.backgroundColor); if (c && c.a > 0.95) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  function lint(scope = document.body) {
    const all = [scope, ...scope.querySelectorAll('*')].filter(visible);
    const texts = all.filter((el) => ownText(el).length > 0);
    const out = [];
    const add = (id, ok, detail) => out.push({ id, ok: !!ok, detail });

    const grads = all.filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage));
    add('no-gradient-panels', grads.length <= 1, `${grads.length} elements with gradient backgrounds (at most 1, for the world behind the UI)`);
    const glass = all.filter((el) => getComputedStyle(el).backdropFilter !== 'none');
    add('no-glass', glass.length === 0, `${glass.length} elements with backdrop-filter`);
    const blurOf = (v) => v === 'none' ? [] : v.split(/,(?![^(]*\))/).map((one) => { const l = [...one.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((m) => +m[1]); return l[2] || 0; });
    const glow = all.filter((el) => { const s = getComputedStyle(el); return [...blurOf(s.boxShadow), ...blurOf(s.textShadow)].some((b) => b >= 12); });
    add('no-glow', glow.length === 0, `${glow.length} elements with a shadow or glow blurred 12 px or more`);
    const emo = texts.filter((el) => EMOJI.test(ownText(el)));
    add('no-emoji-icons', emo.length === 0, emo.length ? `emoji in: ${emo.slice(0, 3).map((e) => JSON.stringify(ownText(e).slice(0, 24))).join(', ')}` : 'none');
    const fams = new Set(texts.map((el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase()));
    add('two-or-three-typefaces', fams.size >= 2 && fams.size <= 3, `${fams.size}: ${[...fams].join(', ')} (a display face and a text face; a third for numbers at most)`);
    const words = texts.map((el) => ownText(el).toLowerCase()).join(' \n ');
    const hits = CLICHES.filter((c) => words.includes(c));
    add('no-cliche-copy', hits.length === 0, hits.length ? hits.join(', ') : 'none');
    const centered = texts.filter((el) => getComputedStyle(el).textAlign === 'center');
    add('not-everything-centred', centered.length / Math.max(1, texts.length) <= 0.6, `${centered.length} of ${texts.length} text blocks centred`);
    const boxes = all.filter((el) => { const s = getComputedStyle(el); return s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || s.borderTopWidth !== '0px'; });
    const radii = boxes.filter((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) >= 12);
    add('not-one-big-radius', radii.length / Math.max(1, boxes.length) <= 0.5, `${radii.length} of ${boxes.length} boxes rounded 12 px or more`);
    const btns = all.filter((el) => el.matches('button, [role="button"], a.button'));
    const sig = (el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.backgroundImage, s.color, s.fontWeight, s.borderTopColor].join('|'); };
    const kinds = new Set(btns.map(sig));
    const primaries = btns.filter((el) => el.matches('[data-primary]'));
    add('one-primary-action', btns.length < 3 || (kinds.size >= 2 && primaries.length === 1 && [...btns].filter((b) => sig(b) === sig(primaries[0])).length === 1),
      `${btns.length} buttons, ${kinds.size} looks, ${primaries.length} marked data-primary`);
    const nums = texts.filter((el) => /^[\s\d.,:%x×/+-]+$/.test(ownText(el)) && /\d/.test(ownText(el)));
    const prop = nums.filter((el) => !/tabular-nums/.test(getComputedStyle(el).fontVariantNumeric));
    add('tabular-numbers', prop.length === 0, `${nums.length - prop.length} of ${nums.length} numbers use tabular-nums`);
    let low = [], unknown = 0;
    for (const el of texts) {
      const s = getComputedStyle(el), bg = backdrop(el), fg = rgb(s.color);
      if (!bg || !fg) { unknown++; continue; }
      const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
      const r = ratio(fg, bg); if (r < (big ? 3 : 4.5)) low.push(`${JSON.stringify(ownText(el).slice(0, 18))} ${r.toFixed(1)}`);
    }
    add('readable-contrast', low.length === 0 && unknown <= texts.length * 0.2, `${low.length} below WCAG AA${low.length ? ': ' + low.slice(0, 3).join(', ') : ''}; ${unknown} over gradient/glass (not measurable)`);
    return out;
  }
  root.uiLint = lint;
})(typeof window !== 'undefined' ? window : globalThis);
