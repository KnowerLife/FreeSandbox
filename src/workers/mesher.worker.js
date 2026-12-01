// Worker meshing scaffold for future off-main-thread greedy meshing.
// Not wired into no-build runtime yet (would require bundler/worker module setup).
self.onmessage = (e) => {
  const { id } = e.data || {};
  self.postMessage({ id, ok: false, error: 'Mesher worker scaffold only' });
};
