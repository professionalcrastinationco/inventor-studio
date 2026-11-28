import { describe, expect, it, vi } from 'vitest'
import { createUpdateGate, safeToReload } from '../../frontend/src/updateGate'

const idle = { phase: 'idle', upload: 'idle' }

function make(board = { ...idle }, hash = '#/projects') {
  const state = { board, hash }
  const events = new EventTarget()
  const reload = vi.fn()
  const gate = createUpdateGate({ getBoard: () => state.board, getHash: () => state.hash, reload, events })
  const navigate = (to: string) => {
    state.hash = to
    events.dispatchEvent(new Event('hashchange'))
  }
  return { state, events, reload, gate, navigate }
}

describe('safeToReload', () => {
  it('only when not connected, nothing uploading, and not on a Code tab', () => {
    expect(safeToReload(idle, '#/projects')).toBe(true)
    expect(safeToReload(idle, '#/project/01-hello-blink/build')).toBe(true)
    expect(safeToReload(idle, '#/project/01-hello-blink/code')).toBe(false)
    expect(safeToReload({ phase: 'connected', upload: 'uploaded' }, '#/projects')).toBe(false)
    expect(safeToReload({ phase: 'connecting', upload: 'idle' }, '#/projects')).toBe(false)
    expect(safeToReload({ phase: 'setup', upload: 'idle' }, '#/start/3')).toBe(false)
  })
})

describe('update gate', () => {
  it('reloads at once when safe', () => {
    const t = make()
    t.gate.updateReady()
    expect(t.reload).toHaveBeenCalledOnce()
  })

  it('waits while connected (even after "Uploaded!") and applies on the next safe page change', () => {
    const t = make({ phase: 'connected', upload: 'uploaded' }, '#/project/04-automatic-night-light/code')
    t.gate.updateReady()
    t.navigate('#/project/04-automatic-night-light/test')
    expect(t.reload).not.toHaveBeenCalled()
    // unplugged: phase idle, still on the Code tab -> keep the message and Output
    t.state.board = { ...idle }
    t.navigate('#/project/04-automatic-night-light/code')
    expect(t.reload).not.toHaveBeenCalled()
    t.navigate('#/projects')
    expect(t.reload).toHaveBeenCalledOnce()
    t.navigate('#/parts')
    expect(t.reload).toHaveBeenCalledOnce()
  })

  it('never reloads on navigation without an update', () => {
    const t = make()
    t.navigate('#/parts')
    expect(t.reload).not.toHaveBeenCalled()
  })

  it('a lazy part that fails to load after an update reloads (only after an update)', () => {
    const t = make({ phase: 'connected', upload: 'uploaded' }, '#/project/01-hello-blink/code')
    t.events.dispatchEvent(new Event('vite:preloadError'))
    expect(t.reload).not.toHaveBeenCalled()
    t.gate.updateReady()
    expect(t.reload).not.toHaveBeenCalled()
    t.events.dispatchEvent(new Event('vite:preloadError'))
    expect(t.reload).toHaveBeenCalledOnce()
  })
})
