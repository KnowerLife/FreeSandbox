// Post-launch retro from numbers you export from Steamworks (kept local, nothing uploaded).
// gameskill.dev original, MIT. Thresholds are reference values from public indie post-mortems,
// not rules: one game's numbers are not a benchmark for yours.

export const REFERENCE = {
  refundRateHigh: 0.15,        // refunds / units above this: look at length, performance, page honesty
  netShareLow: 0.6,            // net / gross below this: refunds, VAT and regional prices are eating it
  wishlistConversionLow: 0.1,  // first-month units / launch wishlists below this: weak launch push
  medianPlaytimeMinutes: 120,  // Steam's refund window
};

/**
 * m: { gross, net, units (sold, before refunds), refunds (refunded units), wishlists, median_playtime_minutes, ...optional
 *   (visits, impressions, price) }. Returns metrics, flags and likely causes (en/zh).
 */
export function retro(m, R = REFERENCE) {
  const need = ['gross', 'net', 'units', 'refunds', 'wishlists', 'median_playtime_minutes'];
  const missing = need.filter((k) => typeof m[k] !== 'number' || Number.isNaN(m[k]));
  if (missing.length) return { ok: false, errors: missing.map((k) => `missing number: ${k}`) };
  const x = {
    refundRate: m.refunds / m.units,                  // units = units sold before refunds
    netShare: m.net / m.gross,
    wishlistConversion: m.units / m.wishlists,
    medianPlaytime: m.median_playtime_minutes,
    revenuePerUnit: m.net / m.units,
  };
  const causes = [];
  if (x.refundRate > R.refundRateHigh && x.medianPlaytime < R.medianPlaytimeMinutes) causes.push({ id: 'refund-window', en: 'High refunds and a median playtime under 2 hours: many players finish or decide inside the refund window. Add post-game content or replay value, or price and describe it as a short game.', zh: '退款率高，且游玩时长中位数不到 2 小时：很多玩家在退款窗口内就通关或做了决定。加通关后内容或重玩价值，或者按短篇定价并如实写明。' });
  else if (x.refundRate > R.refundRateHigh) causes.push({ id: 'refund-quality', en: 'High refunds despite long sessions: read negative reviews by topic (performance, controls, bugs) and check the page matches the game.', zh: '游玩时间不短但退款率高：按话题看差评（性能、操作、bug），并核对商店页和游戏是否一致。' });
  if (x.netShare < R.netShareLow) causes.push({ id: 'net-share', en: 'Net is a small share of gross: refunds, VAT and regional pricing. Review regional prices before the first discount.', zh: '净收入占总收入比例低：退款、增值税和区域定价。第一次打折前先检查区域定价。' });
  if (x.wishlistConversion < R.wishlistConversionLow) causes.push({ id: 'conversion', en: 'Few wishlists turned into sales: check the launch-day email went out (Coming Soon long enough), the price, and the first trailer seconds.', zh: '愿望单转化低：检查发售邮件有没有发出（即将推出页面时间够不够长）、价格和预告片开头几秒。' });
  if (!causes.length) causes.push({ id: 'healthy', en: 'Nothing stands out against the reference values. Compare with your own next launch, not with other games.', zh: '对照参考值没有明显问题。下次和自己的数据比，而不是和别的游戏比。' });
  const r = (v, d = 3) => +v.toFixed(d);
  return { ok: true, metrics: { refundRate: r(x.refundRate), netShare: r(x.netShare), wishlistConversion: r(x.wishlistConversion), medianPlaytime: x.medianPlaytime, revenuePerUnit: r(x.revenuePerUnit, 2) }, causes };
}
