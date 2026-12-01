/**
 * Client-side prediction/reconciliation. Pure JS: no DOM, no engine imports.
 * applyInput(state, input) must be a pure fixed-step sim returning a new state.
 */

function statesEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const key of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    const av = a[key], bv = b[key];
    if (typeof av === 'number' && typeof bv === 'number') {
      // Deterministic sims should match exactly; tolerate trivial FP drift.
      if (Math.abs(av - bv) > 1e-6) return false;
    } else if (av && bv && typeof av === 'object' && typeof bv === 'object') {
      if (!statesEqual(av, bv)) return false;
    } else if (av !== bv) return false;
  }
  return true;
}

export function createReconciler({ applyInput } = {}) {
  if (typeof applyInput !== 'function') throw new TypeError('applyInput must be a function');
  const pending = new Map(); // seq -> { input, predictedState }
  let serverState = null;
  let ackedSeq = -Infinity;

  const bySeq = () => [...pending.entries()].sort((a, b) => a[0] - b[0]);

  return {
    get pendingCount() { return pending.size; },
    getPendingCount() { return pending.size; },

    recordInput(seq, input, predictedState) {
      const n = Number(seq);
      if (!Number.isFinite(n) || pending.has(n) || n <= ackedSeq) return false;
      pending.set(n, { input, predictedState });
      return true;
    },

    recordServerState(seq, authoritativeState) {
      const n = Number(seq);
      if (!Number.isFinite(n) || !authoritativeState || typeof authoritativeState !== 'object') return false;
      // Older acks and duplicate acks must not rewind or overwrite a newer authority.
      if (n < ackedSeq || (n === ackedSeq && serverState)) return false;
      ackedSeq = n;
      serverState = authoritativeState;
      return true;
    },

    reconcile(currentState) {
      if (!serverState) return { state: currentState, replayedCount: 0, corrected: false };

      let lastAckedPrediction = null;
      for (const [seq, entry] of bySeq()) {
        if (seq > ackedSeq) break;
        lastAckedPrediction = entry.predictedState;
        pending.delete(seq);
      }
      const corrected = lastAckedPrediction ? !statesEqual(lastAckedPrediction, serverState) : false;

      const replay = bySeq();
      let state = serverState;
      for (const [, entry] of replay) state = applyInput(state, entry.input);
      return { state, replayedCount: replay.length, corrected };
    },

    reset() {
      pending.clear();
      serverState = null;
      ackedSeq = -Infinity;
    },
  };
}
