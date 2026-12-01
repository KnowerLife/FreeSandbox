#!/usr/bin/env node
/**
 * Dedicated authoritative WebSocket server (Node 22+, no external deps).
 * Thin composition root: see server/config.mjs, server/app.mjs and server/ws/*.
 */
import { createApp } from './app.mjs';
import { loadConfig } from './config.mjs';

const config = loadConfig();
const { game, server } = createApp(config);

// 8787 is occupied by Docker on the dev LAN; 8788 is the active WS port.
server.listen(config.port, () => console.log(
  `[ws-server] listening ws://localhost:${config.port} seed=${game.world.seed} pvp=${config.pvp ? 'on' : 'off'} maxClients=${config.maxClients}`,
));

// Compatibility re-exports: the legacy entry point was side-effect-only, but
// tools/tests may import it to reach these helpers.
export { createApp } from './app.mjs';
export { loadConfig } from './config.mjs';
export { makeChunk } from './ws/chunks.mjs';
export { wsAccept, encodeFrame, decodeFrames } from './ws/frames.mjs';
