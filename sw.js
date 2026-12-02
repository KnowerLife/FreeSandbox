const VERSION = '148b';
const CACHE = `freesandbox-shell-v${VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './src/styles/base.css',
  './src/styles/hud.css',
  'src/audio/AudioEngine.js',
  'src/audio/sfx.js',
  'src/core/constants.js',
  'src/core/log.js',
  'src/engine/net/AuthoritativeServer.js',
  'src/engine/net/BinaryProtocol.js',
  'src/engine/net/ClientTransport.js',
  'src/engine/net/Interest.js',
  'src/engine/net/LocalLoopback.js',
  'src/engine/net/NetworkClient.js',
  'src/engine/net/Reconciliation.js',
  'src/engine/net/SessionStore.js',
  'src/engine/net/Validation.js',
  'src/engine/net/WsBrowserTransport.js',
  'src/engine/protocol.js',
  'src/engine/sim/FixedStepLoop.js',
  'src/engine/sim/LocalPlayerSim.js',
  'src/engine/sim/Simulation.js',
  'src/engine/sim/Survival.js',
  'src/engine/voxel/ChunkCompat.js',
  'src/engine/voxel/VoxelChunk.js',
  'src/engine/voxel/coords.js',
  'src/engine/world/WorldState.js',
  'src/entities/mobDefs.js',
  'src/entities/mobMesh.js',
  'src/features/avatar/camera.js',
  'src/features/avatar/rig.js',
  'src/features/avatar/viewmodel.js',
  'src/features/context.js',
  'src/features/equipment/items.js',
  'src/features/equipment/rules.js',
  'src/features/mobs/bosses.js',
  'src/features/mobs/defs.js',
  'src/features/mobs/fsm.js',
  'src/features/mobs/spawner.js',
  'src/features/registry.js',
  'src/features/settlements/buildings.js',
  'src/features/settlements/layout.js',
  'src/features/settlements/residents.js',
  'src/features/underground/blocks.js',
  'src/features/underground/layers.js',
  'src/game.js',
  'src/game/Game.js',
  'src/game/systems/actions.js',
  'src/game/systems/chunks.js',
  'src/game/systems/mobs.js',
  'src/game/systems/net.js',
  'src/game/systems/render-loop.js',
  'src/i18n/catalogs.js',
  'src/i18n/detect.js',
  'src/i18n/format.js',
  'src/i18n/index.js',
  'src/i18n/registry.js',
  'src/input/controller.js',
  'src/main.js',
  'src/mod/api.js',
  'src/mod/dataPack.js',
  'src/mod/sandbox.js',
  'src/mod/schema.js',
  'src/net/chunkDecode.js',
  'src/render/chunkMesher.js',
  'src/render/blockGeometry.js',
  'src/render/meshWorker.js',
  'src/render/textureAtlas.js',
  'src/render/textures.js',
  'src/render/visibility.js',
  'src/ui/dom-hotbar.js',
  'src/ui/dom-hud.js',
  'src/ui/dom-inventory.js',
  'src/ui/dom-preview.js',
  'src/ui/dom-shared.js',
  'src/ui/dom.js',
  'src/ui/language.js',
  'src/ui/pwa.js',
  'src/ui/settings.js',
  'src/workers/mesher.worker.js',
  'src/world/biomes.js',
  'src/world/chunkWorker.js',
  'src/world/chunks.js',
  'src/world/generate.js',
  'src/world/ores.js',
  'src/world/saveFormat.js',
  'src/world/storage.js',
  'src/world/structures.js',
  'src/world/waterFlow.js',
  'locales/en.js',
  'locales/ru.js',
  './src/styles/inventory.css',
  './manifest.webmanifest',
  './manifest.en.webmanifest',
  './manifest.ru.webmanifest',
  './src/vendor/three.module.js',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  // Precache with an explicit version query and bypass the browser HTTP cache.
  // addAll() used unversioned URLs, so a new SW could still cache stale JS and
  // then serve it to every ?v=N import through ignoreSearch matching.
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(ASSETS.map(async (path) => {
    const url = path + (path.includes('?') ? '&' : '?') + 'v=' + VERSION;
    try {
      const res = await fetch(url, { cache: 'reload' });
      if (res.ok) await cache.put(url, res.clone());
    } catch (_) { /* offline install: runtime cache/fetch fallback still applies */ }
  }))));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.origin !== location.origin) return; // CDN/runtime requests: network

  const isNav = event.request.mode === 'navigate';
  const isSW = url.pathname.endsWith('/sw.js');
  // Network-first for navigation and service worker script so updates are discoverable.
  if (isNav || isSW) {
    event.respondWith(
      fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    // Imports are cache-busted with ?v=N; precache entries are unversioned.
    // Match ignoring the query so a precached file serves the versioned request.
    caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || fetch(event.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
      return res;
    }).catch(() => cached))
  );
});
