// Type-check every ```ts block in the PixiJS skills against pixi.js 8.22.0 (see package.json).
// Each block becomes its own module. Errors are sorted into:
//   context  - the block uses a name an earlier block or the reader's app defines (TS2304/TS2552 etc.)
//   api      - pixi.js does not have what the block uses, or takes other arguments (TS2339, TS2305, TS2345 ...)
//   other    - anything else
// Writes out/typecheck.json; prints PASS/FAIL lines.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '..');
const SKILLS = path.resolve(ROOT, '../../upstream');
const OUT = path.join(ROOT, 'out', 'snips');
rmSync(path.join(ROOT, 'out'), { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const CONTEXT = new Set([2304, 2552, 2582, 2307, 1375, 1378, 2448, 2454, 7006, 7005, 18004, 2451, 2300, 2393]);
const API = new Set([2339, 2305, 2724, 2345, 2554, 2353, 2551, 2322, 2769, 2559, 2740, 2741, 2349, 2351, 2694]);
// Blocks the skill itself labels as wrong or as v7 code (a // ❌, "before", "v7" or "Wrong" marker)
const MARKED = /(❌|\/\/\s*(wrong|bad|before|v7|old|don't|do not|avoid|incorrect))/i;
// The prose line right before the block labels it wrong ("Wrong:", "❌ ...", "v7:")
const MARKED_BEFORE = /(^|\n)\s*(\*\*)?(wrong|❌|v7|before|incorrect|bad)\b[^\n]*$/i;
// Syntax-only errors: the block is an excerpt (an object literal, a class member, a signature list)
const SYNTAX = new Set([1005, 1109, 1128, 2695, 1068, 1434]);

// pixi.js exports, so a block that leaves out its import still sees PixiJS names (not the DOM's Text, etc.)
const probe = ts.createProgram([path.join(ROOT, 'node_modules/pixi.js/lib/index.d.ts')], { skipLibCheck: true, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext });
const checker = probe.getTypeChecker();
const modSym = checker.getSymbolAtLocation(probe.getSourceFile(path.join(ROOT, 'node_modules/pixi.js/lib/index.d.ts')));
const PIXI = new Set(checker.getExportsOfModule(modSym).map((s) => s.getName()));
// Window properties a block may use as its own variable (parent, name ...) without declaring it
const SHADOW = ['parent', 'name', 'status', 'top', 'self', 'event', 'screen', 'origin', 'length', 'frames', 'close', 'open', 'stop', 'print', 'scroll', 'focus', 'blur', 'find', 'history', 'location', 'closed', 'opener', 'external'];
function prelude(code) {
  const imported = new Set();
  for (const m of code.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"][^'"]+['"]/g)) for (const n of m[1].split(',')) imported.add(n.trim().split(/\s+as\s+/).pop());
  const declared = (n) => new RegExp(`(const|let|var|class|function)\\s+${n}\\b|[(,]\\s*${n}\\s*[:,)]`).test(code);
  const usedPixi = [...PIXI].filter((n) => /^[A-Z]/.test(n) && !imported.has(n) && new RegExp(`\\b${n}\\b`).test(code) && !declared(n));
  const usedShadow = SHADOW.filter((n) => new RegExp(`(^|[^.\\w])${n}\\s*[.\\[]`, 'm').test(code) && !declared(n));
  return { usedPixi, usedShadow, text: (usedPixi.length ? `import { ${usedPixi.join(', ')} } from 'pixi.js';\n` : '') + (usedShadow.length ? `declare const ${usedShadow.map((n) => `${n}: any`).join(', ')};\n` : '') };
}
const files = [];
for (const skill of readdirSync(SKILLS).sort()) {
  const dir = path.join(SKILLS, skill);
  if (!existsSync(path.join(dir, 'SKILL.md'))) continue;
  const mds = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.md')) mds.push(p); } };
  walk(dir);
  for (const md of mds.sort()) {
    const text = readFileSync(md, 'utf8');
    let i = 0;
    for (const m of text.matchAll(/```ts\n([\s\S]*?)```/g)) {
      const code = m[1];
      const name = `${skill}__${path.basename(md, '.md')}__${String(i).padStart(2, '0')}.ts`;
      const pre = prelude(code);
      writeFileSync(path.join(OUT, name), `${pre.text}${code}\nexport {};\n`);
      const before = text.slice(0, m.index).trimEnd().split('\n').slice(-2).join('\n');
      files.push({ skill, md: path.relative(SKILLS, md), block: i, file: path.join(OUT, name), marked: MARKED.test(code) || MARKED_BEFORE.test(before), lines: code.split('\n').length, addedImports: pre.usedPixi, shadowed: pre.usedShadow });
      i++;
    }
  }
}
const program = ts.createProgram(files.map((f) => f.file), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], strict: false, noEmit: true, skipLibCheck: true,
  types: [], typeRoots: [path.join(ROOT, 'node_modules', '@types')], baseUrl: ROOT,
  paths: { 'pixi.js': [path.join(ROOT, 'node_modules/pixi.js')] },
});
const diags = ts.getPreEmitDiagnostics(program);
const byFile = new Map();
for (const d of diags) {
  if (!d.file) continue;
  const list = byFile.get(d.file.fileName) ?? [];
  list.push({ code: d.code, msg: ts.flattenDiagnosticMessageText(d.messageText, ' ').slice(0, 200) });
  byFile.set(d.file.fileName, list);
}
for (const f of files) {
  const errs = byFile.get(f.file) ?? [];
  f.errors = errs;
  f.kind = !errs.length ? 'ok' : errs.every((e) => CONTEXT.has(e.code)) ? 'context' : f.marked ? 'marked' : errs.some((e) => SYNTAX.has(e.code)) ? 'excerpt' : errs.some((e) => API.has(e.code) && !CONTEXT.has(e.code)) ? 'api' : 'other';
  delete f.file;
}
const count = (k) => files.filter((f) => f.kind === k).length;
writeFileSync(path.join(ROOT, 'out', 'typecheck.json'), JSON.stringify(files, null, 1));
console.log(`INFO ${files.length} ts blocks: ${count('ok')} type-check clean, ${count('context')} only miss names from earlier blocks, ${count('marked')} labelled wrong/v7 by the skill, ${count('excerpt')} excerpts, ${count('api')} API errors, ${count('other')} other`);
let passed = 0, failed = 0;
const say = (ok, name, detail) => { ok ? passed++ : failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };
const skills = [...new Set(files.map((f) => f.skill))];
say(files.length > 700 && skills.length >= 25, 'ts blocks extracted', `${files.length} from ${skills.length} skills`);
for (const sk of skills) {
  const fs_ = files.filter((f) => f.skill === sk);
  const bad = fs_.filter((f) => f.kind === 'api' || f.kind === 'other');
  say(!bad.length, `${sk}: every block type-checks against pixi.js 8.22.0 or only lacks names from earlier blocks`,
    `${fs_.filter((f) => f.kind === 'ok').length}/${fs_.length} clean` + (bad.length ? '; ' + bad.map((f) => `${f.md}#${f.block} TS${f.errors.find((e) => !CONTEXT.has(e.code)).code} ${f.errors.find((e) => !CONTEXT.has(e.code)).msg.slice(0, 110)}`).join(' | ') : ''));
}
console.log(`RESULT ${passed}/${passed + failed}`);
process.exitCode = failed ? 1 : 0;
const codes = {};
for (const f of files) for (const e of f.errors) if (f.kind === 'api' || f.kind === 'other') codes[e.code] = (codes[e.code] ?? 0) + 1;
console.log('INFO error codes in api/other blocks: ' + JSON.stringify(codes));
for (const f of files.filter((x) => x.kind === 'api' || x.kind === 'other').slice(0, 80)) console.log(`DETAIL ${f.md}#${f.block}: ${f.errors.filter((e) => !CONTEXT.has(e.code)).map((e) => `TS${e.code} ${e.msg}`).join(' | ').slice(0, 300)}`);
