/** Plain HTTP surface: health/metrics JSON plus the legacy text fallback. */
import http from 'node:http';

export function createHttpServer({ game }) {
  return http.createServer((req, res) => {
    const path = new URL(req.url || '/', 'http://localhost').pathname;
    if (path === '/health' || path === '/metrics') {
      const body = path === '/health' ? game.getHealth() : game.getMetrics();
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify(body));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('FreeSandbox authoritative WS server. Connect via WebSocket.\n');
  });
}
