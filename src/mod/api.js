import { loadDataPack } from './dataPack.js?v=148a';
import { runSandboxedMod } from './sandbox.js?v=148a';

export function createEventBus() {
  const listeners = new Map();
  return {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event)?.delete(fn);
    },
    emit(event, payload) {
      for (const fn of listeners.get(event) || []) {
        try { fn(payload); } catch (e) { console.error('[mod event]', event, e); }
      }
    },
  };
}

export function createBlockRegistry(initial = [], events) {
  const blocks = new Map(initial.map((b) => [b.id, { ...b }]));
  return {
    register(block) {
      if (!block?.id) throw new Error('Block id required');
      blocks.set(block.id, { solid: true, roughness: 0.8, metalness: 0.05, ...block });
      events?.emit?.('registry:block', { block: blocks.get(block.id) });
      return blocks.get(block.id);
    },
    get(id) { return blocks.get(id); },
    has(id) { return blocks.has(id); },
    all() { return Array.from(blocks.values()); },
  };
}

export function createRecipeRegistry(initial = [], events) {
  const recipes = new Map(initial.map((r) => [r.id, { ...r }]));
  return {
    register(recipe) {
      if (!recipe?.id || !recipe.from || !recipe.to) throw new Error('Invalid recipe');
      recipes.set(recipe.id, { ...recipe });
      events?.emit?.('registry:recipe', { recipe: recipes.get(recipe.id) });
      return recipes.get(recipe.id);
    },
    get(id) { return recipes.get(id); },
    has(id) { return recipes.has(id); },
    all() { return Array.from(recipes.values()); },
  };
}

export function createModAPI({ blockRegistry, recipeRegistry, events, getGame }) {
  const api = {
    version: 1,
    ready: true,
    events,
    blocks: blockRegistry,
    recipes: recipeRegistry,
    game: {
      getState: () => { const g = getGame?.(); return g ? { seed: g.seed, selected: g.selected, blocks: g.world?.blocks?.size ?? 0, inventory: { ...g.inventory } } : null; },
      setStatus: (text) => { const g = getGame?.(); if (g) import('../ui/dom.js?v=148a').then(({ setHud }) => setHud({ status: String(text) })); },
      give: (id, n = 1) => { const g = getGame?.(); if (g?.inventory && id) { g.inventory[id] = (g.inventory[id] ?? 0) + Math.max(0, n|0); g.refreshHotbar?.(); g.scheduleSave?.(); return true; } return false; },
    },
    registerBlock(block) { return blockRegistry.register(block); },
    registerRecipe(recipe) { return recipeRegistry.register(recipe); },
    loadDataPack(pack) { return loadDataPack(getGame?.(), pack); },
    runScript() { return runSandboxedMod(); },
  };
  return api;
}