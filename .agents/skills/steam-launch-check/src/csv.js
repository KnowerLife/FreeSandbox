// Tiny CSV reader (header row, commas, optional quotes). gameskill.dev original, MIT.
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  const [head, ...body] = rows.filter((r) => !r[0].startsWith('#'));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), isNaN(+r[i]) || r[i] === '' ? (r[i] ?? '').trim() : +r[i]])));
}
