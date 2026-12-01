// Triage Steam reviews (the public appreviews JSON) by playtime, topic, Steam Deck and version.
// gameskill.dev original, MIT. Idea of grouping by version/topic/Deck/playtime from glitchless
// game-dev-skills (MIT); code and topic lists are ours. Use it on your own game's reviews.

export const TOPICS = {
  length: [/short/i, /too long/i, /beat it in/i, /under an hour/i, /hours? (of|to) (beat|finish)/i, /finished in/i, /refund/i, /太短/, /通关/, /退款/],
  performance: [/fps/i, /lag/i, /stutter/i, /performance/i, /frame ?rate/i, /卡顿/, /掉帧/, /帧数/],
  crash: [/crash/i, /won'?t (start|launch)/i, /black screen/i, /freez/i, /闪退/, /崩溃/, /黑屏/],
  controls: [/control/i, /input/i, /controller/i, /keybind/i, /操作/, /手柄/, /按键/],
  price: [/price/i, /worth/i, /expensive/i, /\$\d/, /价格/, /不值/, /太贵/],
  ai: [/\bAI\b/, /generated/i, /AI ?art/i, /生成/],
  bugs: [/bug/i, /glitch/i, /broken/i, /soft ?lock/i, /stuck/i, /卡关/, /卡住/],
};
const bucket = (min) => (min < 30 ? '<30m' : min < 120 ? '30m-2h' : min < 600 ? '2h-10h' : '10h+');

/**
 * data: Steam appreviews JSON ({ reviews: [...] }). versions: [{ name, from: 'YYYY-MM-DD' }]
 * sorted by date. Returns totals, groups and the biggest negative topics.
 */
export function triage(data, { versions = [] } = {}) {
  const rs = data.reviews || [];
  const version = (ts) => { let v = versions.length ? 'before ' + versions[0].name : 'all'; for (const x of versions) if (ts * 1000 >= Date.parse(x.from + 'T00:00:00Z')) v = x.name; return v; };
  const g = { byPlaytime: {}, byVersion: {}, byLanguage: {}, deck: { up: 0, down: 0 }, topics: {} };
  const inc = (o, k, up) => { o[k] ??= { up: 0, down: 0 }; o[k][up ? 'up' : 'down']++; };
  let refundWindowNegatives = 0;
  for (const r of rs) {
    const up = !!r.voted_up, mins = r.author?.playtime_at_review ?? 0;
    inc(g.byPlaytime, bucket(mins), up); inc(g.byVersion, version(r.timestamp_created), up); inc(g.byLanguage, r.language || 'unknown', up);
    if (r.primarily_steam_deck) g.deck[up ? 'up' : 'down']++;
    if (!up && mins < 120) refundWindowNegatives++;
    for (const [t, res] of Object.entries(TOPICS)) if (res.some((re) => re.test(r.review || ''))) inc(g.topics, t, up);
  }
  const up = rs.filter((r) => r.voted_up).length;
  const negTopics = Object.entries(g.topics).map(([t, v]) => ({ topic: t, down: v.down, up: v.up })).filter((x) => x.down).sort((a, b) => b.down - a.down || a.topic.localeCompare(b.topic));
  return { total: rs.length, positive: up, positiveShare: rs.length ? +(up / rs.length).toFixed(3) : 0, refundWindowNegatives, ...g, negTopics };
}

/** URL for one page of a game's public reviews (cursor starts at '*') */
export const reviewsUrl = (appId, cursor = '*', lang = 'all') => `https://store.steampowered.com/appreviews/${appId}?json=1&filter=recent&language=${lang}&num_per_page=100&purchase_type=all&cursor=${encodeURIComponent(cursor)}`;
