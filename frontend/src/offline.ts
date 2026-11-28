import { boardStore } from './state/boardSession'
import { createUpdateGate } from './updateGate'

/**
 * Offline support (built site only; never in dev, where it would confuse testing).
 *
 * Updates: the service worker is built with registerType 'autoUpdate', so a new
 * deploy downloads in the background and takes over straight away. This page
 * then reloads itself only when that is safe (see updateGate.ts): board not
 * connected, nothing uploading, not on a Code tab. Otherwise it waits for the
 * next safe page change, or the next visit simply opens the new version.
 */
export function startOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const gate = createUpdateGate({
    getBoard: boardStore.get,
    getHash: () => window.location.hash,
    reload: () => window.location.reload(),
    events: window,
  })
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({
      immediate: true,
      onNeedReload: () => gate.updateReady(),
    })
  })
}
