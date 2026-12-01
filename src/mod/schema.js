export function validateDataPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['Pack must be an object'] };
  if (pack.version !== undefined && pack.version !== 1) errors.push('Unsupported pack.version; expected 1');
  if (pack.blocks !== undefined && !Array.isArray(pack.blocks)) errors.push('blocks must be array');
  if (pack.recipes !== undefined && !Array.isArray(pack.recipes)) errors.push('recipes must be array');
  for (const b of pack.blocks || []) {
    if (!b?.id || typeof b.id !== 'string') errors.push('block.id required');
    if (b && b.solid !== undefined && typeof b.solid !== 'boolean') errors.push(`block.${b.id}.solid must be boolean`);
  }
  for (const r of pack.recipes || []) {
    if (!r?.id || typeof r.id !== 'string') errors.push('recipe.id required');
    if (!r?.from || typeof r.from !== 'object') errors.push(`recipe.${r?.id}.from required`);
    if (!r?.to || typeof r.to !== 'object') errors.push(`recipe.${r?.id}.to required`);
  }
  return { ok: errors.length === 0, errors };
}
