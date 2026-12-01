// Minimal MCP stdio client (newline-delimited JSON-RPC) for the bundled godot-mcp server.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'godot-mcp.mjs');

export class Client {
  constructor(godot) {
    this.proc = spawn(process.execPath, [SERVER], {
      env: { ...process.env, GODOT_PATH: godot, DEBUG: 'false' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.buf = '';
    this.next = 1;
    this.waiting = new Map();
    this.stderr = '';
    this.proc.stderr.on('data', (d) => {
      this.stderr += d;
    });
    this.proc.stdout.on('data', (d) => {
      this.buf += d;
      let i = this.buf.indexOf('\n');
      while (i >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (line) {
          const msg = JSON.parse(line);
          const w = this.waiting.get(msg.id);
          if (w) {
            this.waiting.delete(msg.id);
            w(msg);
          }
        }
        i = this.buf.indexOf('\n');
      }
    });
  }
  request(method, params = {}, timeout = 60000) {
    const id = this.next++;
    this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${method} timed out`)), timeout);
      this.waiting.set(id, (m) => {
        clearTimeout(t);
        resolve(m);
      });
    });
  }
  notify(method, params = {}) {
    this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  }
  async call(name, args = {}) {
    const m = await this.request('tools/call', { name, arguments: args }, 120000);
    if (m.error) return { isError: true, text: m.error.message };
    const text = (m.result.content ?? []).map((c) => c.text ?? '').join('\n');
    return { isError: Boolean(m.result.isError), text };
  }
}


export async function connect(godot) {
  const c = new Client(godot);
  await c.request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'gameskill', version: '1.0.0' },
  });
  c.notify('notifications/initialized');
  return c;
}
