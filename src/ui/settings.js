// v148a settings-panel wiring extracted from main.js. The boot module supplies
// the live game accessor; this module owns only DOM listeners and UI sync.

export function syncSettingsUI(s) {
  if (!s) return;
  const value = (id) => document.getElementById(id);
  const byId = (id, v) => { const el = value(id); if (el) el.value = String(v); };

  byId('setFov', s.fov);
  byId('setFovVal', s.fov);
  byId('setSens', Math.round(s.sensitivity * 100));
  byId('setSensVal', s.sensitivity.toFixed(1));
  byId('setFog', s.fog);
  byId('setFogVal', s.fog);
  byId('setDay', Math.round(s.daySpeed * 100));
  byId('setDayVal', s.daySpeed.toFixed(1) + 'x');
  byId('setShake', Math.round((s.shake ?? 1) * 100));
  byId('setShakeVal', Math.round((s.shake ?? 1) * 100) + '%');

  const reduce = value('setReduceMotion'); if (reduce) reduce.checked = !!s.reduceMotion;
  const quality = value('setQuality'); if (quality) quality.value = s.quality || 'auto';
  const lod = value('setLod'); if (lod) lod.value = s.lod || 'auto';
  const studs = value('setStuds'); if (studs) studs.value = s.studs || 'auto';
  const density = value('densitySelect'); if (density) density.value = s.uiDensity || 'normal';

  for (const bus of ['master', 'music', 'sfx', 'ambient']) {
    const id = bus === 'sfx' ? 'sfxVolume' : `${bus}Volume`;
    const pct = Math.round((s[`${bus}Volume`] ?? 0.8) * 100);
    byId(id, pct);
    byId(`${id}Val`, `${pct}%`);
  }
  const mute = value('muteAudio'); if (mute) mute.checked = !!s.muted;
  const hud = s.hud || {};
  for (const [id, key] of [
    ['setHudStatusPills', 'statusPills'], ['setHudSurvival', 'survival'], ['setHudMinimap', 'minimap'],
    ['setHudHotbar', 'hotbar'], ['setHudHelp', 'help'], ['setHudCrosshair', 'crosshair'], ['setHudReticle', 'reticle'],
  ]) { const el = value(id); if (el) el.checked = hud[key] !== false; }
}

export function bindSettings({ getGame, setUiDensity }) {
  const game = () => getGame?.();
  const sync = () => syncSettingsUI(game()?.settings);

  const bind = (id, fn) => value(id)?.addEventListener('input', (e) => {
    const g = game(); if (!g) return;
    fn(Number(e.target.value), g);
    sync();
    g.scheduleSave();
  });
  const value = (id) => document.getElementById(id);

  bind('setFov', (v, g) => { g.settings.fov = v; g.camera.fov = v; g.camera.updateProjectionMatrix(); });
  bind('setSens', (v, g) => { g.settings.sensitivity = v / 100; });
  bind('setFog', (v, g) => { g.settings.fog = v; g.scene.fog.far = v; });
  bind('setDay', (v, g) => { g.settings.daySpeed = v / 100; });
  bind('setShake', (v, g) => { g.settings.shake = v / 100; });
  bind('setViewDist', (v, g) => { g.settings.viewDistance = Math.max(1, Math.min(8, v | 0)); });
  bind('setSimDist', (v, g) => { g.settings.simDistance = Math.max(1, Math.min(6, v | 0)); });
  bind('setPregen', (v, g) => { g.settings.pregenRadius = Math.max(1, Math.min(16, v | 0)); });

  value('setReduceMotion')?.addEventListener('change', (e) => {
    const g = game(); if (!g) return;
    g.settings.reduceMotion = e.target.checked;
    if (g.settings.reduceMotion) { g.trauma = 0; g.hitStop = 0; g.settings.shake = 0; }
    sync();
    g.scheduleSave();
  });
  for (const [id, key, refresh] of [
    ['setLod', 'lod', 'updateLOD'],
    ['setStuds', 'studs', 'updateStudMode'],
    ['setQuality', 'quality', 'updateLOD'],
  ]) {
    value(id)?.addEventListener('change', (e) => {
      const g = game(); if (!g) return;
      g.settings[key] = e.target.value;
      if (id === 'setQuality') {
        g.settings.qualityResolved = e.target.value === 'auto' ? g.settings.qualityResolved : e.target.value;
        g._applyQualitySettings?.();
      }
      g[refresh]?.();
      sync();
      g.scheduleSave();
    });
  }
  value('densitySelect')?.addEventListener('change', (e) => {
    const g = game(); if (!g) return;
    g.settings.uiDensity = setUiDensity(e.target.value);
    sync();
    g.scheduleSave();
  });
  for (const bus of ['master', 'music', 'sfx', 'ambient']) {
    const id = bus === 'sfx' ? 'sfxVolume' : `${bus}Volume`;
    value(id)?.addEventListener('input', (e) => {
      const g = game(); if (!g) return;
      g.settings[`${bus}Volume`] = Math.max(0, Math.min(1, Number(e.target.value) / 100));
      g.applyAudioSettings?.();
      sync();
      g.scheduleSave();
    });
  }
  value('muteAudio')?.addEventListener('change', (e) => {
    const g = game(); if (!g) return;
    g.settings.muted = !!e.target.checked;
    g.applyAudioSettings?.();
    sync();
    g.scheduleSave();
  });
  for (const [id, key] of [
    ['setHudStatusPills', 'statusPills'], ['setHudSurvival', 'survival'], ['setHudMinimap', 'minimap'],
    ['setHudHotbar', 'hotbar'], ['setHudHelp', 'help'], ['setHudCrosshair', 'crosshair'], ['setHudReticle', 'reticle'],
  ]) {
    value(id)?.addEventListener('change', (e) => {
      const g = game(); if (!g) return;
      g.settings.hud = g.settings.hud || {};
      g.settings.hud[key] = !!e.target.checked;
      g.applyHudVisibility?.();
      sync();
      g.scheduleSave();
    });
  }
  value('pregenBtn')?.addEventListener('click', async () => {
    const g = game(); if (!g) return;
    await g.pregenAroundPlayer(g.settings.pregenRadius);
  });
}
