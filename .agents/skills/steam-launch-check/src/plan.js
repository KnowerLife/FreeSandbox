// Launch countdown: work back from a release date to every Steam deadline. gameskill.dev original, MIT.
import { RULES } from './rules.js';

const DAY = 86400000;
/** 'YYYY-MM-DD' -> UTC midnight Date */
export const day = (s) => { const d = new Date(s + 'T00:00:00Z'); if (Number.isNaN(+d)) throw new Error(`bad date ${s}`); return d; };
export const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(+d + n * DAY);
export const daysBetween = (a, b) => Math.round((+b - +a) / DAY);
const isBusiness = (d, holidays) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !holidays.has(iso(d));

/** The date n business days before d (skips Sat, Sun and listed holidays) */
export function businessDaysBefore(d, n, holidays = new Set()) {
  let x = d, left = n;
  while (left > 0) { x = addDays(x, -1); if (isBusiness(x, holidays)) left--; }
  return x;
}

/**
 * plan({ launch, today, appFeePaid?, holidays?: [], buffer?: business days of our own slack })
 * Returns milestones sorted by date: { id, date, rule, ours, daysLeft, status: done|late|soon|ok }.
 * ours = our recommendation, not a Steam rule.
 */
export function plan({ launch, today, appFeePaid = null, holidays = [], buffer = 3, done = [] }) {
  const H = new Set(holidays), L = day(launch), T = day(today);
  const comingSoon = addDays(L, -RULES.comingSoonDays.value);
  const storeSubmit = businessDaysBefore(comingSoon, RULES.storeReviewBusinessDays.value, H);
  const m = [
    { id: 'app-fee', date: addDays(L, -RULES.appFeeWaitDays.value), rule: RULES.appFeeWaitDays, label: { en: 'Pay the app fee (latest)', zh: '最晚支付上架费' } },
    { id: 'tax', date: addDays(L, -RULES.appFeeWaitDays.value - RULES.taxCheckDays.value), rule: RULES.taxCheckDays, label: { en: 'Submit tax and bank info (it can take 30 days to check)', zh: '提交税务和银行信息（审核最长 30 天）' } },
    { id: 'store-assets', date: businessDaysBefore(storeSubmit, buffer, H), ours: true, label: { en: 'Trailer, capsules, 5+ screenshots and AI disclosure final', zh: '预告片、capsule、5 张以上截图和 AI 披露定稿' } },
    { id: 'store-review', date: storeSubmit, rule: RULES.storeReviewBusinessDays, label: { en: 'Submit store page for review', zh: '提交商店页审核' } },
    { id: 'coming-soon', date: comingSoon, rule: RULES.comingSoonDays, label: { en: 'Coming Soon page live', zh: '“即将推出”页面上线' } },
    { id: 'build-review', date: businessDaysBefore(L, RULES.buildReviewBusinessDays.value, H), rule: RULES.buildReviewBusinessDays, label: { en: 'Submit the release build for review', zh: '提交正式版构建审核' } },
    { id: 'refund-check', date: businessDaysBefore(L, RULES.buildReviewBusinessDays.value + buffer, H), ours: true, label: { en: 'Refund-window check on playtest times (median vs 2 h)', zh: '用试玩时长做退款窗口检查（中位数对比 2 小时）' } },
    { id: 'launch', date: L, label: { en: 'Release', zh: '正式发售' } },
    { id: 'retro', date: addDays(L, 14), ours: true, label: { en: 'Retro: refund window closed for launch-day buyers', zh: '复盘：首日买家的退款期已过' } },
  ];
  if (appFeePaid) m[0].paid = appFeePaid;
  const doneSet = new Set(done);
  for (const x of m) {
    x.daysLeft = daysBetween(T, x.date);
    x.status = doneSet.has(x.id) || (x.id === 'app-fee' && appFeePaid && daysBetween(day(appFeePaid), L) >= RULES.appFeeWaitDays.value) ? 'done'
      : x.daysLeft < 0 ? 'late' : x.daysLeft <= 7 ? 'soon' : 'ok';
  }
  m.sort((a, b) => +a.date - +b.date);
  const late = m.filter((x) => x.status === 'late' && x.id !== 'retro');
  return { launch, today, milestones: m.map((x) => ({ ...x, date: iso(x.date) })), late: late.map((x) => x.id), earliestLaunch: earliestLaunch({ today, appFeePaid, holidays }) };
}

/** Earliest release date that still meets every Steam rule if you start today */
export function earliestLaunch({ today, appFeePaid = null, holidays = [] }) {
  const H = new Set(holidays), T = day(today);
  const feeReady = addDays(appFeePaid ? day(appFeePaid) : T, RULES.appFeeWaitDays.value);
  for (let L = addDays(T, 1); ; L = addDays(L, 1)) {
    const storeSubmit = businessDaysBefore(addDays(L, -RULES.comingSoonDays.value), RULES.storeReviewBusinessDays.value, H);
    const buildSubmit = businessDaysBefore(L, RULES.buildReviewBusinessDays.value, H);
    if (+storeSubmit >= +T && +buildSubmit >= +T && +L >= +feeReady) return iso(L);
  }
}

