import { PlugIcon } from '@phosphor-icons/react'
import { connectBoard, useBoard } from '../state/boardSession'
import { serialSupported } from '../state/connection'
import { Button, DebugDetectiveLink, StatusChip } from './ui'

/** The Connect button. Hidden when connected or when this browser has no Web Serial. */
export function ConnectButton({ className = '', testId = 'connect', size = 'md' }: { className?: string; testId?: string; size?: 'sm' | 'md' }) {
  const { phase } = useBoard()
  if (!serialSupported() || phase === 'connected') return null
  const busy = phase === 'connecting' || phase === 'setup'
  return (
    <Button variant="emerald" size={size} onClick={() => void connectBoard()} disabled={busy} data-testid={testId} className={className}>
      <PlugIcon weight="bold" className="size-5" />
      Connect
    </Button>
  )
}

/** Status chip + Connect + the connection message (sidebar: stacked, top bar: in a row). */
export function BoardStatus({ layout }: { layout: 'stack' | 'row' }) {
  const { message } = useBoard()
  if (layout === 'row')
    return (
      <div className="flex items-center gap-2">
        <StatusChip />
        <ConnectButton testId="connect-top" />
      </div>
    )
  return (
    <div className="flex flex-col gap-2" data-testid="board-status">
      <StatusChip />
      <ConnectButton testId="connect-side" className="w-full" />
      {message && message.kind !== 'no-serial' && (
        <div className="flex flex-col items-start gap-1">
          <p className="text-lg leading-snug text-pretty text-slate-600" data-testid="board-message">
            {message.text}
          </p>
          <DebugDetectiveLink testId="board-message-debug-link" className="text-lg leading-snug text-slate-700" />
        </div>
      )}
    </div>
  )
}
