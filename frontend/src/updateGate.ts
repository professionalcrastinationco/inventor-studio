/**
 * When may a new deploy reload the page? (offline.ts wires this to the service worker.)
 *
 * Only when nothing is lost: the board is not connected (nor connecting or being
 * set up), nothing is uploading, and he is not on a Code tab (its Output panel
 * and error banner would be wiped). Otherwise the update waits for the next
 * navigation that is safe, or simply the next time the page is opened.
 *
 * One exception: the new service worker has already removed the old version's
 * files, so if this page then fails to load one of its lazy parts (the code
 * editor, or esptool-js for Set Up My Board), reload at once. That part could
 * not work anyway, and edits are saved on pagehide.
 */

export interface BoardLike {
  phase: string
  upload: string
}

const CODE_TAB = /^#\/project\/[^/?#]+\/code(?:$|[/?#])/

export function safeToReload(board: BoardLike, hash: string): boolean {
  return board.phase === 'idle' && board.upload !== 'uploading' && !CODE_TAB.test(hash)
}

export interface UpdateGateDeps {
  getBoard: () => BoardLike
  getHash: () => string
  reload: () => void
  /** Where hashchange and vite:preloadError arrive (window). */
  events: EventTarget
}

export function createUpdateGate({ getBoard, getHash, reload, events }: UpdateGateDeps) {
  let ready = false
  let reloading = false
  const go = () => {
    reloading = true
    reload()
  }
  const trySafe = () => {
    if (ready && !reloading && safeToReload(getBoard(), getHash())) go()
  }
  events.addEventListener('hashchange', trySafe)
  // Vite fires this when a lazy chunk fails to load. Only after an update, so it never loops.
  events.addEventListener('vite:preloadError', () => {
    if (ready && !reloading) go()
  })
  return {
    /** The new version has taken over: reload now if safe, else at the next safe moment. */
    updateReady(): void {
      ready = true
      trySafe()
    },
  }
}
