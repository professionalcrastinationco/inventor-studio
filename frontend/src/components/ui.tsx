import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { CheckCircleIcon, CheckIcon, InfoIcon, PlugIcon, XCircleIcon } from '@phosphor-icons/react'
import { NO_SERIAL_MESSAGE, serialSupported, useConnection } from '../state/connection'
import { keepTogether, Rich } from '../lib/text'
import { href } from '../lib/router'

/**
 * go    = the ONE solid orange "do this now" button on a screen
 * plain = white button
 * quiet = no box until hover (secondary actions, tucked away)
 * red   = a destructive confirm
 */
export type Variant = 'go' | 'plain' | 'quiet' | 'red'

const VARIANTS: Record<Variant, string> = {
  go: 'btn btn-go',
  plain: 'btn',
  quiet: 'btn btn-quiet',
  red: 'btn btn-red',
}

export function Button({
  variant = 'plain',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button type="button" {...rest} className={`${VARIANTS[variant]} ${className}`}>
      {children}
    </button>
  )
}

export function LinkButton({
  href,
  variant = 'plain',
  className = '',
  children,
  testId,
}: {
  href: string
  variant?: Variant
  className?: string
  children: ReactNode
  testId?: string
}) {
  return (
    <a href={href} className={`${VARIANTS[variant]} ${className}`} data-testid={testId}>
      {children}
    </a>
  )
}

/** "Debug Detective" text link. The brief: every error message links to it. */
export function DebugDetectiveLink({ testId, className = '' }: { testId: string; className?: string }) {
  return (
    <a href={href({ name: 'debug' })} className={`text-link ${className}`} data-testid={testId}>
      Debug Detective
    </a>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

/** Small label pill (not clickable). Exempt from the 18px rule as a badge. */
export function Pill({ children, className = '', tone = 'slate' }: { children: ReactNode; className?: string; tone?: 'slate' | 'amber' | 'emerald' }) {
  const t = {
    slate: 'bg-slate-100 text-slate-600',
    amber: 'bg-amber-50 text-amber-800 border-2 border-amber-400',
    emerald: 'bg-emerald-50 text-emerald-700',
  }[tone]
  return (
    <span data-badge="" className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[15px] font-semibold ${t} ${className}`}>
      {children}
    </span>
  )
}

/** One ✓ (ok) or ✗ (warning) row. */
export function CheckRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li>
      {ok ? (
        <CheckCircleIcon weight="fill" className="text-emerald-600" aria-label="Do" />
      ) : (
        <XCircleIcon weight="fill" className="text-red-600" aria-label="Don't" />
      )}
      <span className={ok ? '' : 'font-semibold text-red-700'}>{children}</span>
    </li>
  )
}

export function CheckList({ items }: { items: { text: string; ok: boolean }[] }) {
  return (
    <ul className="checks">
      {items.map((c, i) => (
        <CheckRow key={i} ok={c.ok}>
          <Rich text={keepTogether(c.text)} />
        </CheckRow>
      ))}
    </ul>
  )
}

/** The green "You should see:" check. */
export function YouShouldSee({ children }: { children: ReactNode }) {
  return (
    <div className="see" data-testid="you-should-see">
      <CheckIcon weight="bold" />
      <p>
        <span className="font-bold">You should see: </span>
        {children}
      </p>
    </div>
  )
}

export function Note({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'red' }) {
  return (
    <div className={`notebox ${tone === 'red' ? 'bad' : ''}`}>
      {tone === 'red' ? <XCircleIcon weight="fill" /> : <InfoIcon weight="bold" />}
      <div>{children}</div>
    </div>
  )
}

/** Amber outlined "AI-written ..." pill. */
export function AiPill({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span data-testid="ai-pill" data-badge="" className={`ai-pill ${className}`}>
      {text}
    </span>
  )
}

/** Grey "Not connected" / green "Connected" (· chip) status. */
export function StatusChip() {
  const { status, chipLabel } = useConnection()
  const connected = status === 'connected'
  const text = connected ? `Connected${chipLabel ? ` · ${chipLabel}` : ''}` : 'Not connected'
  return (
    <span data-testid="status-chip" data-badge="" data-on={connected || undefined} className={`status ${connected ? 'on' : ''}`} title={text}>
      <span className="dot" />
      <span className="stext">{text}</span>
    </span>
  )
}

/** Shown wherever a board feature lives, when this browser has no Web Serial. */
export function NoSerialNotice() {
  if (serialSupported()) return null
  return (
    <div data-testid="no-serial" className="notebox">
      <PlugIcon weight="bold" />
      <p className="font-semibold">{NO_SERIAL_MESSAGE}</p>
    </div>
  )
}

/** In-page confirm (never window.confirm). */
export function InlineConfirm({
  question,
  yesLabel,
  onYes,
  onNo,
}: {
  question: string
  yesLabel: string
  onYes: () => void
  onNo: () => void
}) {
  return (
    <div role="alertdialog" aria-label={question} className="flex flex-col gap-4">
      <p className="text-[18px] font-semibold text-ink">{question}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="red" onClick={onYes}>
          {yesLabel}
        </Button>
        <Button onClick={onNo}>Cancel</Button>
      </div>
    </div>
  )
}

export function SectionTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-[26px] leading-tight font-bold ${className}`}>{children}</h2>
}

/** Loading: the logo as a spinner. */
export function Spinner() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center" aria-label="Loading">
      <Logo className="size-14 animate-spin [animation-duration:1.6s]" />
    </div>
  )
}

/** The little robot board from design D. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 68 68" aria-hidden="true">
      <rect x="33" y="8" width="3" height="8" fill="#475569" />
      <circle cx="34.5" cy="7" r="4.5" fill="#EA580C" />
      {[24, 33, 42, 51].map((y) => (
        <g key={y}>
          <rect x="5" y={y} width="9" height="5" rx="2.5" fill="#FBBF24" />
          <rect x="54" y={y} width="9" height="5" rx="2.5" fill="#FBBF24" />
        </g>
      ))}
      <rect x="11" y="15" width="46" height="46" rx="12" fill="#1E293B" />
      <rect x="17" y="22" width="34" height="27" rx="9" fill="#0F172A" />
      <circle cx="26" cy="33" r="4.6" fill="#FDE68A" />
      <circle cx="42" cy="33" r="4.6" fill="#FDE68A" />
      <circle cx="27" cy="32" r="1.6" fill="#0F172A" />
      <circle cx="43" cy="32" r="1.6" fill="#0F172A" />
      <path d="M27 42 q7 5 14 0" stroke="#FDE68A" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="18" cy="56" r="2.2" fill="#EA580C" />
    </svg>
  )
}
