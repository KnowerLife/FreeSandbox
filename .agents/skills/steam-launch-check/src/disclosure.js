// AI disclosure draft for Steam's Content Survey, item by item, with a linter for vague wording.
// gameskill.dev original, MIT. Steam's survey asks you to describe AI use "in detail"; a
// one-line "we used some AI tools" is the kind of answer that gets a page sent back.

const VAGUE = [/\bsome\b/i, /\bcertain\b/i, /\bvarious\b/i, /\bminor\b/i, /\bsmall amount\b/i, /\bAI tools? (were|was) used\b/i, /\betc\.?/i, /部分/, /一些/, /少量/, /若干/, /等等/];
export const KINDS = { pre: 'Pre-Generated', live: 'Live-Generated' };

/**
 * items: [{ what, where, tool, kind: 'pre'|'live', human, guardrails? }]
 *   what: the exact content ("all 14 enemy portraits"), where: in game | store page | trailer,
 *   tool: tool and version, human: what a person did to it, guardrails: required for live.
 * game: { en, zh, rest?: { en, zh } } where rest says what was made without AI (only if true).
 * Returns { ok, errors, en, zh }.
 */
export function buildDisclosure(game, items) {
  const errors = [];
  if (!items.length) errors.push('no items: if nothing was AI-made, answer "No" in the survey instead');
  items.forEach((it, i) => {
    const n = `item ${i + 1}`;
    for (const k of ['what', 'where', 'tool', 'kind', 'human']) if (!it[k] || (typeof it[k] === 'object' && (!it[k].en || !it[k].zh))) errors.push(`${n}: missing ${k}${typeof it[k] === 'object' ? ' (en and zh)' : ''}`);
    if (it.kind && !KINDS[it.kind]) errors.push(`${n}: kind must be pre or live`);
    if (it.kind === 'live' && !it.guardrails) errors.push(`${n}: live-generated content needs guardrails (Steam asks how you stop illegal output)`);
    const text = JSON.stringify([it.what, it.human, it.guardrails]);
    for (const re of VAGUE) if (re.test(text)) { errors.push(`${n}: vague wording ${re} — name the exact assets and count`); break; }
    const w = JSON.stringify(it.what || '');
    if (it.what && !/\d|\ball\b|全部|所有/.test(w)) errors.push(`${n}: say how many (a number) or "all"`);
  });
  const line = (lang) => (it) => `- [${KINDS[it.kind] || it.kind}] ${pick(it.what, lang)}${lang === 'zh' ? '（' : ' ('}${pick(it.where, lang)}${lang === 'zh' ? '）：使用 ' : '): made with '}${it.tool}${lang === 'zh' ? '；' : '; '}${pick(it.human, lang)}${it.guardrails ? `${lang === 'zh' ? '；防护措施：' : '; guardrails: '}${pick(it.guardrails, lang)}` : ''}${lang === 'zh' ? '。' : '.'}`;
  const en = [`${game.en} uses AI-generated content as follows:`, ...items.map(line('en')), ...(game.rest ? [game.rest.en] : [])].join('\n');
  const zh = [`《${game.zh}》中使用 AI 生成的内容如下：`, ...items.map(line('zh')), ...(game.rest ? [game.rest.zh] : [])].join('\n');
  return { ok: errors.length === 0, errors, en, zh };
}
const pick = (v, lang) => (typeof v === 'object' ? v[lang] : v);
