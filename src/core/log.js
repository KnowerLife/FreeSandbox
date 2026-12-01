const MAX = 200;
const entries = [];
const listeners = new Set();

function emit(entry) {
  entries.push(entry);
  if (entries.length > MAX) entries.splice(0, entries.length - MAX);
  for (const fn of listeners) try { fn(entry, entries); } catch {}
}

function fmt(level, msg, data) {
  const t = new Date().toISOString().slice(11, 23);
  const base = `[FreeSandbox ${t}] ${level.toUpperCase()} ${msg}`;
  return { t: Date.now(), level, msg, data, text: base };
}

export const log = {
  info(msg, data) { const e = fmt('info', msg, data); console.log(e.text, data ?? ''); emit(e); },
  warn(msg, data) { const e = fmt('warn', msg, data); console.warn(e.text, data ?? ''); emit(e); },
  error(msg, data) { const e = fmt('error', msg, data); console.error(e.text, data ?? ''); emit(e); },
  action(msg, data) { const e = fmt('action', msg, data); console.log(e.text, data ?? ''); emit(e); },
  getEntries() { return entries.slice(); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
