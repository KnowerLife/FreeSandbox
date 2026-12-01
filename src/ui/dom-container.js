import { BLOCK_BY_ID } from '../core/constants.js?v=148a';
import { blockSwatchUrl } from '../render/textures.js?v=148a';
import { contentName } from '../i18n/index.js?v=148a';
import { CMD } from '../engine/protocol.js?v=148a';

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

export function createContainerUI({ getGame, onOpen, onClose } = {}) {
  const modal = document.getElementById('containerModal');
  if (!modal) return null;
  const grid = document.getElementById('containerGrid');
  const closeBtn = document.getElementById('containerCloseBtn');
  const takeAllBtn = document.getElementById('containerTakeAllBtn');
  let currentKey = null;

  function isNet(game) { return !!game?.net?.client; }

  function close(returnToPause = false) {
    if (modal.classList.contains('hidden')) return;
    currentKey = null;
    modal.classList.add('hidden');
    modal.removeEventListener('keydown', onKey);
    onClose?.(returnToPause);
  }

  function open(key) {
    const game = getGame?.();
    if (!game || !key) return;
    currentKey = key;
    if (isNet(game)) {
      const [x,y,z] = key.split(',').map(Number);
      game.net.client.sendCmd({ type: CMD.CONTAINER_OPEN, x, y, z });
      // Show immediately with local/empty state; server response refreshes.
      game.containers = game.containers || {};
      if (!game.containers[key]) game.containers[key] = { slots: Array.from({length:9},()=>null) };
    } else {
      game.ensureContainer?.(key);
    }
    render();
    modal.classList.remove('hidden');
    modal.addEventListener('keydown', onKey);
    onOpen?.();
    closeBtn?.focus?.();
  }

  function render() {
    const game = getGame?.();
    if (!game || !currentKey) return;
    const cont = game.containers?.[currentKey];
    const slots = Array.isArray(cont?.slots) ? cont.slots : [];
    grid.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const it = slots[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-slot';
      btn.dataset.containerSlot = String(i);
      if (it && it.id) {
        const def = BLOCK_BY_ID[it.id];
        const name = contentName('block', it.id);
        const url = blockSwatchUrl(it.id);
        const sw = url ? `background-image:url('${url}');background-size:contain;background-repeat:no-repeat` : `background:${def?.top || def?.color || '#888'}`;
        btn.innerHTML = `<span class="inv-slot-swatch" style="${escapeHtml(sw)}"></span><span class="inv-slot-name">${escapeHtml(name)}</span><span class="inv-slot-count">x${escapeHtml(String(it.count || 1))}</span>`;
        btn.title = `Take ${name}`;
      } else {
        btn.innerHTML = `<span class="inv-slot-swatch" style="background:transparent;border:1px dashed var(--panel-border)"></span><span class="inv-slot-name">Empty</span><span class="inv-slot-count"></span>`;
        btn.disabled = true;
      }
      grid.appendChild(btn);
    }
  }

  function takeSlot(index) {
    const game = getGame?.();
    if (!game || !currentKey) return;
    const [x,y,z] = currentKey.split(',').map(Number);
    if (isNet(game)) {
      game.net.client.sendCmd({ type: CMD.CONTAINER_TAKE, x, y, z, slot: index|0 });
      return; // server responds with CONTAINER + granted
    }
    const cont = game.containers?.[currentKey];
    const it = cont?.slots?.[index];
    if (!it || !it.id) return;
    const count = Math.max(1, Math.floor(it.count || 1));
    game.inventory[it.id] = (game.inventory[it.id] || 0) + count;
    cont.slots[index] = null;
    game.refreshHotbar?.();
    game.scheduleSave?.();
    render();
  }

  function takeAll() {
    const game = getGame?.();
    if (!game || !currentKey) return;
    const [x,y,z] = currentKey.split(',').map(Number);
    if (isNet(game)) {
      game.net.client.sendCmd({ type: CMD.CONTAINER_TAKE_ALL, x, y, z });
      return;
    }
    const cont = game.containers?.[currentKey];
    const slots = Array.isArray(cont?.slots) ? cont.slots : [];
    let taken = 0;
    for (let i = 0; i < slots.length; i++) {
      const it = slots[i];
      if (!it || !it.id) continue;
      game.inventory[it.id] = (game.inventory[it.id] || 0) + Math.max(1, Math.floor(it.count || 1));
      slots[i] = null;
      taken++;
    }
    if (taken) {
      game.refreshHotbar?.();
      game.scheduleSave?.();
      render();
    }
  }

  function refresh(key) {
    if (key && currentKey && key !== currentKey) return;
    if (modal.classList.contains('hidden')) return;
    const game = getGame?.();
    if (key && !game?.containers?.[key]) { close(true); return; }
    render();
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
  }

  closeBtn?.addEventListener('click', () => close(true));
  takeAllBtn?.addEventListener('click', takeAll);
  grid?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-container-slot]');
    if (!btn) return;
    takeSlot(Number(btn.dataset.containerSlot));
  });
  modal?.addEventListener('click', (e) => { if (e.target === modal) close(true); });

  return { open, close, refresh, isOpen: () => !modal.classList.contains('hidden'), currentKey: () => currentKey };
}
