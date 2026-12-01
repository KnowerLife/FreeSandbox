/** Composition root shared by the CLI facade and any embedders/tests. */
import { AuthoritativeServer } from '../src/engine/net/AuthoritativeServer.js';
import { createSessionStore } from '../src/engine/net/SessionStore.js';
import { createHttpServer } from './http/server.mjs';
import { createUpgradeHandler } from './ws/connection.mjs';

export function createApp(config) {
  const game = new AuthoritativeServer({
    seed: config.seed, height: config.height, chunkSize: config.chunkSize,
    generator: config.generator, tickRate: config.tickRate, allowedBlocks: config.allowedBlocks,
    pvp: config.pvp, maxClients: config.maxClients, maxSubs: config.maxSubs,
    maxEntityUpdates: config.maxEntityUpdates, snapshotHz: config.snapshotHz,
    degradedHz: config.degradedHz, backpressureBytes: config.backpressureBytes,
  });
  game.start();

  const sessions = createSessionStore();
  const server = createHttpServer({ game });
  server.on('upgrade', createUpgradeHandler({ game, sessions, config }));
  return { game, sessions, server };
}
