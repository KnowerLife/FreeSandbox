// Steam launch rules as data. gameskill.dev original, MIT.
// Checked against Steam's own pages on 2026-10-28. Steam changes them: re-check before you plan.
export const RULES_CHECKED = '2026-10-28';

export const RULES = {
  appFeeWaitDays: { value: 21, unit: 'calendar days', text: 'Wait between paying the app fee and releasing (first titles)', url: 'https://partner.steamgames.com/doc/gettingstarted/onboarding' },
  taxCheckDays: { value: 30, unit: 'calendar days', text: 'Tax information check can take up to 30 days', url: 'https://partner.steamgames.com/doc/gettingstarted/onboarding' },
  comingSoonDays: { value: 14, unit: 'calendar days', text: 'Coming Soon page live at least two weeks before release', url: 'https://partner.steamgames.com/doc/store/coming_soon' },
  storeReviewBusinessDays: { value: 7, unit: 'business days', text: 'Submit the store page for review at least 7 business days before you want it live (review takes 3-5)', url: 'https://partner.steamgames.com/doc/store/review_process' },
  buildReviewBusinessDays: { value: 7, unit: 'business days', text: 'Plan at least 7 business days for build review before release (review takes 3-5)', url: 'https://partner.steamgames.com/doc/store/review_process' },
  refundWindow: { days: 14, minutes: 120, text: 'Refund for any reason within 14 days of purchase and under 2 hours played', url: 'https://store.steampowered.com/steam_refunds/' },
  aiDisclosure: { text: 'Content Survey: describe AI-made content that ships with the game (pre-generated) and content made while it runs (live-generated, plus your guardrails)', url: 'https://partner.steamgames.com/doc/gettingstarted/contentsurvey' },
  screenshots: { text: 'Screenshots only show gameplay: no concept art, awards or marketing copy', url: 'https://partner.steamgames.com/doc/store/review_process' },
};
