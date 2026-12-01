// Refund-window check: will players finish (or decide) inside Steam's 2-hour refund window?
// gameskill.dev original, MIT. Thresholds are reference values, not Steam rules.
import { RULES } from './rules.js';

export const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
export const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };

/**
 * sessions: playtest rows { player, minutes_to_finish } (blank or 0 = did not finish) plus
 * optional total_minutes. Returns { median, p75, finishedUnder2h, level: high|watch|ok, advice }.
 */
export function refundRisk(rows, { windowMinutes = RULES.refundWindow.minutes } = {}) {
  const fin = rows.map((r) => +r.minutes_to_finish).filter((m) => m > 0);
  if (!fin.length) return { level: 'unknown', advice: { en: 'No finished runs in the playtest data.', zh: '试玩数据里没有通关记录。' } };
  const med = median(fin), p75 = quantile(fin, 0.75), under = fin.filter((m) => m < windowMinutes).length / fin.length;
  const level = med < windowMinutes ? 'high' : med < windowMinutes * 1.5 || under > 0.25 ? 'watch' : 'ok';
  const advice = {
    high: { en: `Half your testers finish in ${Math.round(med)} min, inside the ${windowMinutes}-min refund window. Add replay value (modes, unlocks, harder tiers), lengthen the main path, or price it as a short game and say the length on the store page.`, zh: `一半测试玩家 ${Math.round(med)} 分钟就通关，在 ${windowMinutes} 分钟退款窗口之内。加重玩价值（模式、解锁、更难的难度）、延长主线，或者按短篇定价并在商店页写明时长。` },
    watch: { en: `Median finish ${Math.round(med)} min; ${Math.round(under * 100)}% finish inside the refund window. Make the last third and the post-game strong.`, zh: `通关中位数 ${Math.round(med)} 分钟，${Math.round(under * 100)}% 的人在退款窗口内通关。把最后三分之一和通关后的内容做扎实。` },
    ok: { en: `Median finish ${Math.round(med)} min, well past the refund window.`, zh: `通关中位数 ${Math.round(med)} 分钟，明显超过退款窗口。` },
  }[level];
  return { finished: fin.length, testers: rows.length, median: med, p75: +p75.toFixed(1), finishedUnder2h: +under.toFixed(3), level, advice };
}
