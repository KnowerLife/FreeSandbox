// Sandboxed script execution is intentionally limited in no-build browser MVP.
// We only allow declarative data packs through loadDataPack; arbitrary JS mods are not executed.
export function runSandboxedMod() {
  throw new Error('Sandboxed script mods are disabled in MVP. Use data packs (blocks/recipes) via CubeCraftModAPI.loadDataPack.');
}
