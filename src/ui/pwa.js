// v148a PWA wiring extracted from main.js: install prompts, localized update
// bar and service-worker lifecycle. All user-facing text resolves via i18n.

import { t, applyI18nToDom } from '../i18n/index.js?v=148a';
import { log } from '../core/log.js?v=148a';

export function setupPwa({ getGame, notify }) {
  let deferredInstall = null;
  const installBtn = document.getElementById('installBtn');
  const game = () => getGame?.();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstall = event;
    installBtn?.classList.remove('hidden');
    notify('status.installAvailable');
  });
  installBtn?.addEventListener('click', async () => {
    if (!deferredInstall) { notify('status.installUseBrowserMenu'); return; }
    deferredInstall.prompt();
    try {
      const choice = await deferredInstall.userChoice;
      notify(choice?.outcome === 'accepted' ? 'status.installing' : 'status.installDismissed');
    } catch {}
    deferredInstall = null;
    installBtn.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    installBtn?.classList.add('hidden');
    notify('status.appInstalled', {}, 'success');
  });

  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      registration.update().catch(() => {});
      setInterval(() => registration.update().catch(() => {}), 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });

      const notifyUpdate = (worker) => {
        if (!worker) return;
        if (document.getElementById('pwa-update-bar')) return;
        log.info('pwa.update_available');
        const bar = document.createElement('div');
        bar.id = 'pwa-update-bar';
        bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:99998;padding:12px 14px;border-radius:12px;background:#1f2937;color:#fff;font:14px/1.4 system-ui;display:flex;gap:10px;align-items:center;justify-content:space-between;box-shadow:0 10px 30px rgba(0,0,0,.35)';

        const label = document.createElement('span');
        label.setAttribute('data-i18n', 'pwa.updateAvailable');
        label.textContent = t('pwa.updateAvailable');
        bar.appendChild(label);

        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('data-i18n', 'pwa.updateButton');
        button.textContent = t('pwa.updateButton');
        button.style.cssText = 'padding:8px 12px;border-radius:8px;border:0;background:#7c3aed;color:#fff;font:inherit;cursor:pointer';
        button.addEventListener('click', async () => {
          log.action('pwa.update_click');
          button.disabled = true;
          button.removeAttribute('data-i18n');
          button.textContent = t('pwa.updatingButton');
          try { await game()?.save?.(); } catch (e) { log.warn('pwa.save_before_update_failed', { message: String(e?.message || e) }); }
          try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { log.error('pwa.skip_waiting_failed', { message: String(e?.message || e) }); }
        });
        bar.appendChild(button);
        document.body.appendChild(bar);
        applyI18nToDom(bar);
      };

      if (registration.waiting) notifyUpdate(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) notifyUpdate(worker);
        });
      });
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        log.info('pwa.controllerchange_reload');
        window.location.reload();
      });
    } catch {}
  });
}
