// Lantern Courier relay room: the server owns where each courier stands.
// Clients only send "step" requests; the server clamps and applies them.
import { Room } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";

export const Courier = schema({ name: t.string(), x: t.number(), lanterns: t.number() }, "Courier");
export const RelayState = schema({ couriers: t.map(Courier), track: t.number() }, "RelayState");

export class RelayRoom extends Room {
  maxClients = 4;
  state = new RelayState();
  messages = {
    step: (client, dx) => {
      const c = this.state.couriers.get(client.sessionId);
      if (!c) return;
      const d = Math.max(-1, Math.min(1, Math.trunc(Number(dx) || 0))); // never trust the client
      c.x = Math.max(0, Math.min(this.state.track, c.x + d));
      if (c.x === this.state.track) { c.lanterns += 1; c.x = 0; }
    },
  };
  onCreate(options) { this.state.track = options?.track ?? 5; }
  onJoin(client, options) {
    const c = new Courier();
    c.name = String(options?.name ?? "courier").slice(0, 16);
    c.x = 0; c.lanterns = 0;
    this.state.couriers.set(client.sessionId, c);
  }
  onLeave(client) { this.state.couriers.delete(client.sessionId); }
}
