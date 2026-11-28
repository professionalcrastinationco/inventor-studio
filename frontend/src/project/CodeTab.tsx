import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { EditorView } from '@codemirror/view'
import {
  ArrowCounterClockwiseIcon,
  ChartLineIcon,
  CheckCircleIcon,
  InfoIcon,
  StopIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react'
import { ConnectButton } from '../components/BoardStatus'
import { AiPill, Button, DebugDetectiveLink, InlineConfirm, LinkButton, NoSerialNotice } from '../components/ui'
import { href } from '../lib/router'
import type { BoardProfile, Project } from '../lib/types'
import { canUpload, clearBoardError, stopProgram, uploadCode, useBoard } from '../state/boardSession'
import { clearEdits, hasEdits, loadEdits, registerEditsFlusher, saveEdits } from '../state/codeEdits'
import { serialSupported } from '../state/connection'
import { useContentText, useSite } from '../state/content'
import { Graph } from './Graph'
import { OutputPanel } from './OutputPanel'

// CodeMirror is big; load it only when a Code tab opens (precached for offline).
const CodeEditor = lazy(() => import('./CodeEditor').then((m) => ({ default: m.CodeEditor })))

export interface CodeTabProps {
  /** project from the CURRENT profile's projects.json (project.code is the content path) */
  project: Project
  /** current board profile */
  profile: BoardProfile
}

/** The brief's one-line notice when the chip changed and he has edits for the other board. */
export const OTHER_BOARD_NOTICE = "This board uses different pins, so you're seeing the code for it. Your edits for the other board are saved."

/** Code tab: editor + Upload / Stop / Reset Code / Show Graph + Output. */
export function CodeTab({ project, profile }: CodeTabProps) {
  const { text: original, error: loadError } = useContentText(project.code)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="code-tab" data-profile={profile.id}>
      {original === null ? (
        <div className="flex min-h-64 flex-1 items-center justify-center rounded-2xl border border-line bg-white text-xl text-slate-500">
          {loadError ? 'Could not load the code.' : 'Loading…'}
        </div>
      ) : (
        <CodeWorkspace key={`${profile.id}/${project.slug}`} project={project} profile={profile} original={original} />
      )}
    </div>
  )
}

function CodeWorkspace({ project, profile, original }: CodeTabProps & { original: string }) {
  const site = useSite()
  const board = useBoard()
  const viewRef = useRef<EditorView | null>(null)
  const [initialText] = useState(() => loadEdits(profile.id, project.slug) ?? original)
  const [confirmReset, setConfirmReset] = useState(false)
  const [showGraph, setShowGraph] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const pending = useRef<string | null>(null)

  const flush = useCallback(() => {
    window.clearTimeout(saveTimer.current)
    if (pending.current !== null) {
      saveEdits(profile.id, project.slug, pending.current, original)
      pending.current = null
    }
  }, [profile.id, project.slug, original])

  const onChange = useCallback(
    (text: string) => {
      pending.current = text
      window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(flush, 300)
    },
    [flush],
  )
  useEffect(() => flush, [flush])
  // Save typing that is still waiting for the auto-save when the page goes away
  // (closed, reloaded by an update, hidden) or is printed.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHidden)
    const unregister = registerEditsFlusher(flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHidden)
      unregister()
    }
  }, [flush])

  const key = `${profile.id}/${project.slug}`
  const mine = board.uploadKey === key
  const err = mine ? board.error : null
  const supported = serialSupported()
  const connected = board.phase === 'connected'
  const chipMatches = connected && board.chipProfileId === profile.id
  const uploadOk = canUpload(profile.id)
  const sw = board.profileSwitch
  const showSwitchNotice = !!sw && sw.to === profile.id && hasEdits(sw.from, project.slug)

  const upload = () => {
    const view = viewRef.current
    if (!view) return
    flush()
    // Byte for byte: exactly what the editor shows, nothing added.
    void uploadCode(view.state.doc.toString(), project.helpers, profile.id, project.slug)
  }

  const resetCode = () => {
    const view = viewRef.current
    if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: original } })
    pending.current = null
    window.clearTimeout(saveTimer.current)
    clearEdits(profile.id, project.slug)
    if (mine) clearBoardError()
    setConfirmReset(false)
  }

  // Not connected: the row under Upload says what to do (the brief: "Click Connect first").
  const connectionMessage = board.message && board.message.kind !== 'no-serial' ? board.message.text : null
  const wrongChip = connected && !chipMatches ? (connectionMessage ?? null) : null

  let status: ReactNode = null
  if (mine && board.upload === 'uploading') status = <span className="text-lg font-semibold text-slate-600">Uploading…</span>
  else if (mine && board.upload === 'uploaded')
    status = (
      <span className="flex items-center gap-1.5 text-xl font-bold text-emerald-700" data-testid="upload-status">
        <CheckCircleIcon weight="fill" className="size-6" />
        Uploaded!
      </span>
    )

  return (
    <>
      <div className="flex flex-wrap items-center gap-3" data-testid="code-toolbar">
        <Button
          variant="emerald"
          size="lg"
          onClick={upload}
          disabled={!uploadOk}
          title={supported && !connected ? 'Click Connect first' : undefined}
          data-testid="upload"
          className="min-w-40"
        >
          <UploadSimpleIcon weight="bold" className="size-6" />
          Upload
        </Button>
        <Button onClick={() => void stopProgram()} disabled={!connected || board.stopping} data-testid="stop">
          <StopIcon weight="fill" className="size-5" />
          Stop
        </Button>
        <Button onClick={() => setConfirmReset(true)} data-testid="reset-code">
          <ArrowCounterClockwiseIcon weight="bold" className="size-5" />
          Reset Code
        </Button>
        <Button onClick={() => setShowGraph((g) => !g)} aria-pressed={showGraph} data-testid="graph-toggle" className="min-w-44">
          <ChartLineIcon weight="bold" className="size-5" />
          {showGraph ? 'Hide Graph' : 'Show Graph'}
        </Button>
        {status}
      </div>

      <NoSerialNotice />
      {supported && !connected && (
        <div className="flex min-h-13 items-center gap-4 rounded-xl border-2 border-slate-300 bg-white py-0.5 pr-1 pl-5" data-testid="upload-hint">
          <InfoIcon weight="bold" className="size-6 shrink-0 text-slate-500" />
          <p className="min-w-0 flex-1 text-lg font-semibold text-slate-700" data-testid="connection-message">
            {connectionMessage ?? 'Click Connect first'}
          </p>
          {connectionMessage && <DebugDetectiveLink testId="upload-hint-debug-link" className="text-lg text-slate-700" />}
          {board.message?.kind === 'no-micropython' && (
            <LinkButton href={href({ name: 'start', step: 3 })} variant="violet" size="sm">
              Set Up My Board
            </LinkButton>
          )}
          <ConnectButton testId="connect-code" size="sm" />
        </div>
      )}
      {wrongChip && (
        <Banner tone="red" testId="wrong-chip">
          <p className="min-w-0 flex-1 font-semibold">{wrongChip}</p>
          <DebugDetectiveLink testId="wrong-chip-debug-link" className="text-lg text-red-800" />
        </Banner>
      )}
      {board.actionError && mine && (
        <Banner tone="red" testId="action-error">
          <p className="min-w-0 flex-1 font-semibold">{board.actionError}</p>
          <DebugDetectiveLink testId="action-error-debug-link" className="text-lg text-red-800" />
        </Banner>
      )}
      {showSwitchNotice && (
        <Banner tone="sky" testId="other-board-notice">
          <p className="font-semibold">{OTHER_BOARD_NOTICE}</p>
        </Banner>
      )}
      {err && (
        <div role="alert" data-testid="error-banner" className="flex items-start gap-3 rounded-xl border-2 border-red-300 bg-red-50 px-5 py-3 text-red-900">
          <WarningCircleIcon weight="fill" className="mt-0.5 size-7 shrink-0 text-red-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold" data-testid="error-friendly">
              {err.friendly}
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-5 gap-y-1">
              <p className="min-w-0 truncate font-mono text-lg text-red-800" title={err.raw} data-testid="error-raw">
                {err.message ? `${err.type}: ${err.message}` : err.type}
              </p>
              {err.link === 'build' && (
                <a href={href({ name: 'project', slug: project.slug, tab: 'build' })} className="text-lg font-semibold whitespace-nowrap text-red-800 underline underline-offset-4" data-testid="error-build-link">
                  Build Tab
                </a>
              )}
              <a href={href({ name: 'debug' })} className="text-lg font-semibold whitespace-nowrap text-red-800 underline underline-offset-4" data-testid="error-debug-link">
                Debug Detective
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="relative flex min-h-[164px] flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-white">
        <div className="flex h-7 shrink-0 items-center justify-between border-b border-line bg-slate-50 pr-1 pl-4">
          <span data-caption="" className="font-mono text-base font-semibold text-slate-600">main.py</span>
          <AiPill text={site.aiCodeNote} compact />
        </div>
        <div className="min-h-0 flex-1">
          <Suspense fallback={<div className="flex h-full items-center justify-center text-xl text-slate-500">Loading…</div>}>
            <CodeEditor
              initialText={initialText}
              onChange={onChange}
              errorLine={err?.line ?? null}
              onReady={(v) => {
                viewRef.current = v
              }}
            />
          </Suspense>
        </div>
        {confirmReset && (
          <div className="absolute inset-x-3 top-12 z-10 shadow-lg">
            <InlineConfirm
              question={`Bring back the original Project ${project.number} code? Your changes will be lost.`}
              yesLabel="Load Code"
              onYes={resetCode}
              onNo={() => setConfirmReset(false)}
            />
          </div>
        )}
      </div>

      {/* Output keeps about 4 to 5 lines (more on tall screens); the editor gets the rest. */}
      <div className="flex h-[clamp(9.25rem,calc(19vh+0.75rem),22.75rem)] shrink-0 gap-3">
        <OutputPanel />
        {showGraph && <Graph />}
      </div>
    </>
  )
}

function Banner({ tone, testId, children }: { tone: 'slate' | 'red' | 'sky'; testId: string; children: ReactNode }) {
  const cls = {
    slate: 'border-slate-300 bg-slate-50 text-slate-800',
    red: 'border-red-300 bg-red-50 text-red-900',
    sky: 'border-sky-200 bg-sky-50 text-sky-900',
  }[tone]
  return (
    <div className={`flex items-center gap-3 rounded-xl border-2 px-5 py-2.5 ${cls}`} data-testid={testId}>
      <InfoIcon weight="bold" className="size-6 shrink-0" />
      {children}
    </div>
  )
}
