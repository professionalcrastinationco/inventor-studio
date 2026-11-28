import { useState } from 'react'
import { CheckCircleIcon, LightningIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { FIRMWARE_BUILD } from '../board'
import { serialSupported } from '../state/connection'
import { setUpMyBoard, useBoard } from '../state/boardSession'
import { useProfile } from '../state/profile'
import { Button, NoSerialNotice } from './ui'

/** Silicon Labs' CP210x driver page (the kit board's USB chip is a CP2102). */
export const CP210X_DRIVER_URL = 'https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers'

type View =
  | { s: 'idle' }
  | { s: 'working'; overall: number }
  | { s: 'ready' }
  | { s: 'failed'; message: string }

/**
 * One-time MicroPython install (Start Here step 3, also reached by the "Board setup" link).
 * primary: Set Up My Board is the screen's one orange button until the board is ready.
 */
export function SetupBoardCard({ onReady }: { onReady?: (ready: boolean) => void }) {
  const profile = useProfile()
  const board = useBoard()
  const supported = serialSupported()
  const [view, setViewState] = useState<View>({ s: 'idle' })
  const setView = (v: View) => {
    setViewState(v)
    onReady?.(v.s === 'ready')
  }
  const working = view.s === 'working'

  const run = async () => {
    setView({ s: 'working', overall: 0 })
    try {
      const r = await setUpMyBoard(({ overall }) => setView({ s: 'working', overall }))
      if (r === null) setView({ s: 'idle' })
      else if (r.ok) setView({ s: 'ready' })
      else setView({ s: 'failed', message: r.message })
    } catch (err) {
      setView({ s: 'failed', message: String((err as Error)?.message ?? err) })
    }
  }

  const pct = view.s === 'working' ? Math.round(view.overall * 100) : view.s === 'ready' ? 100 : 0

  return (
    <div className="flex flex-col items-start gap-5" data-testid="setup-board">
      <Button
        variant={view.s === 'ready' ? 'plain' : 'go'}
        disabled={!supported || working || board.phase === 'connecting' || board.upload === 'uploading' || board.stopping}
        onClick={() => void run()}
        data-testid="setup-board-button"
      >
        <LightningIcon weight="fill" />
        Set Up My Board
      </Button>
      <NoSerialNotice />
      {supported && (
        <div className="flex w-full flex-col gap-2">
          <div
            className={`progressbar ${view.s === 'ready' ? 'ready' : ''}`}
            role="progressbar"
            aria-label="Set Up My Board progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            data-testid="setup-progress"
          >
            <div style={{ width: `${pct}%` }} />
          </div>
          <div className="min-h-10" data-testid="setup-status">
            {view.s === 'working' && <p className="font-semibold text-slate-600 tabular-nums">{pct}%</p>}
            {view.s === 'ready' && (
              <p className="flex items-center gap-2 text-xl font-bold text-emerald-700">
                <CheckCircleIcon weight="fill" className="size-7" />
                Your board is ready!
              </p>
            )}
            {view.s === 'failed' && (
              <p className="flex items-start gap-2 font-semibold text-red-700" role="alert" data-testid="setup-error">
                <WarningCircleIcon weight="fill" className="mt-0.5 size-6 shrink-0" />
                {view.message}
              </p>
            )}
          </div>
        </div>
      )}
      {supported && (
        <p className="text-slate-500" data-testid="driver-help">
          Board not in the list? A grown-up may need the free{' '}
          <a href={CP210X_DRIVER_URL} target="_blank" rel="noreferrer" className="text-link text-slate-700">
            CP210x driver from Silicon Labs
          </a>
          .
        </p>
      )}
      {profile && (
        <p data-caption="" className="text-sm text-slate-500">
          MicroPython {FIRMWARE_BUILD.split('-v')[1] ? `v${FIRMWARE_BUILD.split('-v')[1]}` : FIRMWARE_BUILD} ({profile.firmware})
        </p>
      )}
    </div>
  )
}
