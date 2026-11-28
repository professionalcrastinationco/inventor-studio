import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { EditorView } from '@codemirror/view'
import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  ChartLineIcon,
  CheckCircleIcon,
  CpuIcon,
  FilePyIcon,
  StopIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react'
import { ConnectButton } from '../components/BoardStatus'
import { Dock, Screen } from '../components/Shell'
import { AiPill, Button, DebugDetectiveLink, InlineConfirm, LinkButton } from '../components/ui'
import { href, navigate } from '../lib/router'
import type { BoardProfile, Project } from '../lib/types'
import type { MakeRail } from '../pages/ProjectPage'
import { PrintButton } from '../pages/ProjectPage'
import { canUpload, clearBoardError, stopProgram, uploadCode, useBoard } from '../state/boardSession'
import { clearEdits, hasEdits, loadEdits, registerEditsFlusher, saveEdits } from '../state/codeEdits'
import { NO_SERIAL_MESSAGE, serialSupported } from '../state/connection'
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
  makeRail: MakeRail
  /** icon-only rail (below 1800px wide), so the editor gets the width */
  slim: boolean
}

/** The brief's one-line notice when the chip changed and he has edits for the other board. */
export const OTHER_BOARD_NOTICE = "This board uses different pins, so you're seeing the code for it. Your edits for the other board are saved."

/** Code tab: editor (Reset Code) + Output (Clear, Stop, Show Graph); Connect / Upload / Next in the bar. */
export function CodeTab({ project, profile, makeRail, slim }: CodeTabProps) {
  const { text: original, error: loadError } = useContentText(project.code)
  if (original === null)
    return (
      <Screen rail={makeRail({ slim })} slim={slim} dock={<Dock fixed line="" />} testId="code-screen">
        <div className="panel flex h-full items-center justify-center text-xl text-slate-500" data-testid="code-tab" data-profile={profile.id}>
          {loadError ? 'Could not load the code.' : 'Loading…'}
        </div>
      </Screen>
    )
  return <CodeWorkspace key={`${profile.id}/${project.slug}`} project={project} profile={profile} original={original} makeRail={makeRail} slim={slim} />
}

function CodeWorkspace({ project, profile, original, makeRail, slim }: CodeTabProps & { original: string }) {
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

  const connectionMessage = board.message && board.message.kind !== 'no-serial' ? board.message.text : null
  const wrongChip = connected && !chipMatches ? (connectionMessage ?? null) : null
  const toTest = () => navigate({ name: 'project', slug: project.slug, tab: 'test' })

  // ---- the bar: one sentence for this moment, and the one orange button ----
  const uploadBtn = (primary: boolean) => (
    <Button
      variant={primary ? 'go' : 'plain'}
      onClick={upload}
      disabled={!uploadOk}
      title={supported && !connected ? 'Click Connect first' : undefined}
      data-testid="upload"
    >
      <UploadSimpleIcon weight="bold" />
      Upload
    </Button>
  )
  const nextBtn = (primary: boolean) => (
    <Button variant={primary ? 'go' : 'plain'} onClick={toTest} data-testid="next-test">
      Next: Test
      <ArrowRightIcon weight="bold" />
    </Button>
  )
  const notice = showSwitchNotice ? <span data-testid="other-board-notice">{OTHER_BOARD_NOTICE}</span> : undefined

  let dock: ReactNode
  if (!supported) {
    dock = (
      <Dock
        fixed
        kick="Your Board"
        body={
          <p className="dline sm" data-testid="no-serial">
            {NO_SERIAL_MESSAGE}
          </p>
        }
        actions={
          <>
            {uploadBtn(false)}
            {nextBtn(true)}
          </>
        }
      />
    )
  } else if (err) {
    dock = (
      <Dock
        fixed
        role="alert"
        sayTestId="error-banner"
        kick={err.line ? `Error on Line ${err.line}` : 'Error'}
        kickTone="bad"
        kickIcon={<WarningCircleIcon weight="fill" />}
        body={
          <>
            <p className="dline sm" data-testid="error-friendly">
              {err.friendly}
            </p>
            <div className="mt-1 flex min-w-0 items-baseline gap-5">
              <p className="errraw" title={err.raw} data-testid="error-raw">
                {err.message ? `${err.type}: ${err.message}` : err.type}
              </p>
              {err.link === 'build' && (
                <a href={href({ name: 'project', slug: project.slug, tab: 'build' })} className="text-link text-red-800" data-testid="error-build-link">
                  Build Tab
                </a>
              )}
              <a href={href({ name: 'debug' })} className="text-link text-red-800" data-testid="error-debug-link">
                Debug Detective
              </a>
            </div>
          </>
        }
        actions={uploadBtn(true)}
      />
    )
  } else if (board.actionError && mine) {
    dock = (
      <Dock
        fixed
        kick="Error"
        kickTone="bad"
        kickIcon={<WarningCircleIcon weight="fill" />}
        body={
          <p className="dline sm" data-testid="action-error">
            {board.actionError}
          </p>
        }
        sub={<DebugDetectiveLink testId="action-error-debug-link" className="text-slate-700" />}
        actions={uploadBtn(true)}
      />
    )
  } else if (!connected) {
    const noMicroPython = board.message?.kind === 'no-micropython'
    dock = (
      <Dock
        fixed
        sayTestId="upload-hint"
        kick="Your Board"
        body={
          <p className="dline sm" data-testid="connection-message">
            {connectionMessage ?? 'Click Connect first'}
          </p>
        }
        sub={connectionMessage ? <DebugDetectiveLink testId="upload-hint-debug-link" className="text-slate-700" /> : notice}
        actions={
          <>
            {noMicroPython && (
              <LinkButton href={href({ name: 'start', step: 3 })} variant="go">
                <CpuIcon weight="bold" />
                Set Up My Board
              </LinkButton>
            )}
            {uploadBtn(false)}
            <ConnectButton testId="connect-code" variant={noMicroPython ? 'plain' : 'go'} />
          </>
        }
      />
    )
  } else if (wrongChip) {
    dock = (
      <Dock
        fixed
        sayTestId="wrong-chip"
        kick="Your Board"
        kickTone="bad"
        kickIcon={<WarningCircleIcon weight="fill" />}
        body={<p className="dline sm">{wrongChip}</p>}
        actions={
          <>
            {uploadBtn(false)}
            <LinkButton href={href({ name: 'debug' })} variant="go" testId="wrong-chip-debug-link">
              Debug Detective
            </LinkButton>
          </>
        }
      />
    )
  } else if (mine && board.upload === 'uploading') {
    dock = <Dock fixed kick="Uploading…" line="Sending your code to your board." sub={notice} actions={uploadBtn(true)} />
  } else if (mine && board.upload === 'uploaded') {
    dock = (
      <Dock
        fixed
        kick={<span data-testid="upload-status">Uploaded!</span>}
        kickTone="ok"
        kickIcon={<CheckCircleIcon weight="fill" />}
        line="Your code is running on your board."
        sub={notice}
        actions={
          <>
            {uploadBtn(false)}
            {nextBtn(true)}
          </>
        }
      />
    )
  } else if (mine && board.upload === 'stopped') {
    dock = (
      <Dock
        fixed
        kick="Stopped"
        line="Click Upload to run your code again."
        sub={notice}
        actions={
          <>
            {uploadBtn(true)}
            {nextBtn(false)}
          </>
        }
      />
    )
  } else {
    dock = (
      <Dock
        fixed
        kick="Connected"
        kickTone="ok"
        kickIcon={<CheckCircleIcon weight="fill" />}
        line="Click Upload to send your code to your board."
        sub={notice}
        actions={uploadBtn(true)}
      />
    )
  }

  return (
    <Screen rail={makeRail({ slim })} slim={slim} dock={dock} testId="code-screen">
      <div className="codegrid" data-testid="code-tab" data-profile={profile.id}>
        <section className="panel" aria-label="Code editor">
          <div className="phead">
            <span className="file" data-caption="">
              <FilePyIcon weight="bold" />
              main.py
            </span>
            <span className="flex-1" />
            <AiPill text={site.aiCodeNote} />
          </div>
          <div className="edbody">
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
          <div className="pfoot">
            <Button variant="quiet" onClick={() => setConfirmReset(true)} data-testid="reset-code">
              <ArrowCounterClockwiseIcon weight="bold" />
              Reset Code
            </Button>
            {/* the slim rail has no footer: Print and the guide's AI pill come here */}
            <span className="slim-tools min-w-0 flex-1 items-center gap-1">
              <PrintButton />
              <span className="flex-1" />
              <AiPill text={site.aiNote} />
            </span>
          </div>
          {confirmReset && (
            <div className="confirm">
              <InlineConfirm
                question={`Bring back the original Project ${project.number} code? Your changes will be lost.`}
                yesLabel="Load Code"
                onYes={resetCode}
                onNo={() => setConfirmReset(false)}
              />
            </div>
          )}
        </section>

        <OutputPanel
          graph={showGraph ? <Graph /> : null}
          foot={
            <>
              <Button variant="quiet" onClick={() => void stopProgram()} disabled={!connected || board.stopping} data-testid="stop">
                <StopIcon weight="fill" />
                Stop
              </Button>
              <Button variant="quiet" onClick={() => setShowGraph((g) => !g)} aria-pressed={showGraph} data-testid="graph-toggle">
                <ChartLineIcon weight="bold" />
                {showGraph ? 'Hide Graph' : 'Show Graph'}
              </Button>
            </>
          }
        />
      </div>
    </Screen>
  )
}
