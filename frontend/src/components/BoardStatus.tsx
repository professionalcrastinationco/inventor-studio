import { useEffect, useState } from 'react'
import { PlugsIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { connectBoard, useBoard } from '../state/boardSession'
import { serialSupported } from '../state/connection'
import { Button, DebugDetectiveLink, StatusChip, type Variant } from './ui'

/** The Connect button. Hidden when connected or when this browser has no Web Serial. */
export function ConnectButton({ className = '', testId = 'connect', variant = 'plain' }: { className?: string; testId?: string; variant?: Variant }) {
  const { phase } = useBoard()
  if (!serialSupported() || phase === 'connected') return null
  const busy = phase === 'connecting' || phase === 'setup'
  return (
    <Button variant={variant} onClick={() => void connectBoard()} disabled={busy} data-testid={testId} className={className}>
      <PlugsIcon weight="bold" />
      Connect
    </Button>
  )
}

/**
 * Top bar: status + Connect. A connection message (unplugged, port busy...)
 * floats under it as a small card, so nothing on the page moves.
 */
export function BoardStatus({ showMessage }: { showMessage: boolean }) {
  const { message } = useBoard()
  const [hidden, setHidden] = useState<string | null>(null)
  useEffect(() => setHidden(null), [message])
  const msg = message && message.kind !== 'no-serial' && hidden !== message.text ? message : null
  return (
    <div className="boardbox" data-testid="board-status">
      <StatusChip />
      <ConnectButton testId="connect-top" />
      {showMessage && msg && (
        <div className="boardpop" role="status" data-testid="board-pop">
          <WarningCircleIcon weight="fill" className="mt-0.5 size-6 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="leading-snug text-ink" data-testid="board-message">
              {msg.text}
            </p>
            <DebugDetectiveLink testId="board-message-debug-link" className="mt-1 inline-flex min-h-12 items-center text-slate-700" />
          </div>
          <Button variant="quiet" aria-label="Close" className="!px-3" onClick={() => setHidden(msg.text)}>
            <XIcon weight="bold" />
          </Button>
        </div>
      )}
    </div>
  )
}
