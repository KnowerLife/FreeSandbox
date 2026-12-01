# Voxel Engine Architecture (Migration Target)

This document defines the target architecture for CubeCraft World: voxel-native simulation, cross-platform runtime, and authoritative multiplayer server.

## Goals

- **Voxel-first data model**: chunks store block IDs in dense typed arrays, not DOM/renderer objects.
- **Cross-platform engine core**: deterministic simulation with no browser/Three.js dependencies.
- **Thin platform adapters**: browser, desktop/mobile wrapper, dedicated Node/server runtime.
- **Authoritative multiplayer**: server owns world state; clients send inputs/commands and reconcile.
- **Scalable world streaming**: chunk subscriptions, delta replication, interest management.

## Layers

```text
src/
  engine/                 # platform-agnostic
    voxel/
      coords.js           # chunk/block indexing
      VoxelChunk.js       # dense Uint16Array + palette + RLE
    world/
      WorldState.js       # authoritative block/entity state, command application
    sim/
      Simulation.js       # fixed-step tick, input queue, future physics/entities
    net/
      ClientTransport.js  # WS/loopback transports
    protocol.js           # message types, encode/decode, input cmd shape

  platform/
    browser/              # Three.js renderer, DOM UI, audio, PWA, input
    node/                 # headless server adapters, persistence, metrics

  server/
    index.js              # dedicated server skeleton

  game.js                 # legacy browser gameplay (migration source)
```

## Data Model

- **Block**: string ID in palette (`grass`, `stone`), runtime numeric index `uint16` in chunk arrays.
- **Chunk**: `size*size*height` (`16x16xH`) dense array. O(1) get/set by local index.
- **WorldState**: map `chunkKey -> VoxelChunk`, sparse `changes` overlay for edits/deltas.
- **Entity**: separate ECS/component objects; never bake mobs/players into voxel arrays.

## Tick Model

- Server runs fixed tick (20 TPS target). Simulation advances in fixed `dt`; rendering interpolates.
- Client sends input commands with sequence numbers. Server acknowledges applied seq for reconciliation.
- Block edits are commands: client may predict, server validates and broadcasts authoritative delta.

## Networking (Target)

- Transport: WebSocket (browser) / TCP-WS/QUIC later. Protocol messages in `src/engine/protocol.js`.
- **Client -> Server**: `hello/join`, `input`, `cmd(set_block/craft/interact)`, `chunk_unsub`, `ping`.
- **Server -> Client**: `welcome`, `snapshot`, `chunk_data`, `event`, `pong`, `error`.
- Interest management: send chunks/entities within view/sim distance; delta-compress block/entity updates.

## Cross-Platform Strategy

- Engine modules must not import `window`, `document`, `THREE`, `localStorage`, or browser-only APIs.
- Platform adapters implement: rendering, audio, input, filesystem/IDB persistence, networking socket.
- Same world generator and command validation run on client and server for prediction and anti-cheat parity.

## Migration Plan

1. **Adapter phase (now)**: keep legacy `game.js` playable; introduce engine modules and docs.
2. **WorldState integration**: make `ChunkManager`/block ops delegate to `WorldState`/`VoxelChunk`.
3. **Render decouple**: renderer consumes chunk snapshots/meshes; no direct world mutation from UI.
4. **Simulation split**: move player physics/mobs/drops to engine sim with fixed tick.
5. **Local loopback multiplayer**: client uses transport interface; loopback server authoritative.
6. **Dedicated server**: Node process hosts `WorldState+Simulation`, persists deltas, serves WS clients.
7. **Binary protocol & compression**: RLE/bit-pack chunk palettes, delta blocks, quantized entity snapshots.

## Performance/Scale Notes

- Dense chunk arrays + palette IDs for memory/cache efficiency.
- Chunk meshing in workers; mesh only dirty chunks/sections.
- Separate view distance and simulation distance.
- Entity culling/interest management; cap drops/mobs per region.
- Server-side chunk generation/persistence, optional pregen around spawn/player hubs.
