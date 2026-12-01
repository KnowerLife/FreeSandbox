import { validateDataPack } from './schema.js?v=148a';

export function loadDataPack(game, pack) {
  const v = validateDataPack(pack);
  if (!v.ok) throw new Error('Invalid data pack: ' + v.errors.join('; '));
  const result = { blocks: 0, recipes: 0, errors: [] };
  for (const b of pack.blocks || []) {
    try { game.blockRegistry?.register?.(b); result.blocks++; } catch (e) { result.errors.push(String(e.message || e)); }
  }
  for (const r of pack.recipes || []) {
    try { game.recipeRegistry?.register?.(r); result.recipes++; } catch (e) { result.errors.push(String(e.message || e)); }
  }
  return result;
}
