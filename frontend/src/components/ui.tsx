import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { CheckCircleIcon, CheckIcon, InfoIcon, PlugIcon, XCircleIcon } from '@phosphor-icons/react'
import { NO_SERIAL_MESSAGE, serialSupported, useConnection } from '../state/connection'
import { Rich } from '../lib/text'
import { href } from '../lib/router'

type Variant = 'violet' | 'emerald' | 'plain' | 'quiet' | 'red'
type Size = 'sm' | 'md' | 'lg' | 'xl'

const VARIANTS: Record<Variant, string> = {
  violet: 'bg-violet-600 text-white hover:bg-violet-700 disabled:bg-slate-300 disabled:text-slate-500',
  emerald: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500',
  red: 'bg-red-600 text-white hover:bg-red-700',
  plain:
    'bg-white text-ink border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 disabled:text-slate-400 disabled:border-slate-200 disabled:bg-slate-50',
  quiet: 'bg-transparent text-slate-600 hover:text-ink underline-offset-4 hover:underline',
}
const SIZES: Record<Size, string> = {
  sm: 'min-h-12 px-4 text-lg',
  md: 'min-h-12 px-5 text-lg',
  lg: 'min-h-14 px-6 text-xl',
  xl: 'min-h-16 px-8 text-2xl',
}

export function Button({
  variant = 'plain',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    >
      {children}
    </button>
  )
}

export function LinkButton({
  href,
  variant = 'plain',
  size = 'md',
  className = '',
  children,
}: {
  href: string
  variant?: Variant
  size?: Size
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={href}
      className={`inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl font-semibold no-underline transition-colors ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    >
      {children}
    </a>
  )
}

/** "Debug Detective" text link. The brief: every error banner links to it. */
export function DebugDetectiveLink({ testId, className = '' }: { testId: string; className?: string }) {
  return (
    <a
      href={href({ name: 'debug' })}
      className={`font-semibold whitespace-nowrap underline underline-offset-4 ${className}`}
      data-testid={testId}
    >
      Debug Detective
    </a>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-6 shadow-sm ${className}`}>{children}</div>
}

const PILL_TONES = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-300',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  pink: 'bg-pink-50 text-pink-700 border-pink-200',
}
export type PillTone = keyof typeof PILL_TONES

export function Pill({ tone = 'slate', children, className = '' }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span
      data-badge=""
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-0.5 text-sm font-semibold ${PILL_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export const levelTone = (level: number): PillTone => (level <= 1 ? 'emerald' : level === 2 ? 'sky' : 'orange')

/** One ✓ (ok) or ✗ (warning) row. */
export function CheckRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      {ok ? (
        <CheckCircleIcon weight="fill" className="mt-0.5 size-7 shrink-0 text-emerald-600" aria-label="Do" />
      ) : (
        <XCircleIcon weight="fill" className="mt-0.5 size-7 shrink-0 text-red-600" aria-label="Don't" />
      )}
      <span className={ok ? '' : 'font-semibold text-red-700'}>{children}</span>
    </li>
  )
}

export function CheckList({ items }: { items: { text: string; ok: boolean }[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((c, i) => (
        <CheckRow key={i} ok={c.ok}>
          <Rich text={c.text} />
        </CheckRow>
      ))}
    </ul>
  )
}

/** The green "You should see:" check. */
export function YouShouldSee({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border-2 border-emerald-200 bg-emerald-50 px-5 py-4 text-emerald-900">
      <CheckIcon weight="bold" className="mt-1 size-6 shrink-0 text-emerald-600" />
      <p>
        <span className="font-bold">You should see: </span>
        {children}
      </p>
    </div>
  )
}

export function Note({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'red' }) {
  const cls = tone === 'red' ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-slate-50 text-slate-700'
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-5 py-4 ${cls}`}>
      <InfoIcon className="mt-1 size-6 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

/** Amber outlined "AI-written ..." pill. */
export function AiPill({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <span
      data-testid="ai-pill"
      data-badge=""
      className={`inline-flex items-center whitespace-nowrap rounded-full border-2 border-amber-400 bg-white px-3 text-sm font-semibold text-amber-800 ${compact ? 'py-0.5' : 'py-1'}`}
    >
      {text}
    </span>
  )
}

/** Grey "Not connected" / green "Connected" (· chip) status chip. */
export function StatusChip() {
  const { status, chipLabel } = useConnection()
  const connected = status === 'connected'
  return (
    <span
      data-testid="status-chip"
      data-badge=""
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[15px] font-semibold ${
        connected ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-100 text-slate-600'
      }`}
    >
      <span className={`size-2.5 shrink-0 rounded-full ${connected ? 'bg-emerald-600' : 'bg-slate-400'}`} />
      {connected ? `Connected${chipLabel ? ` · ${chipLabel}` : ''}` : 'Not connected'}
    </span>
  )
}

/** Shown wherever a board feature lives, when this browser has no Web Serial. */
export function NoSerialNotice() {
  if (serialSupported()) return null
  return (
    <div data-testid="no-serial" className="flex items-start gap-3 rounded-xl border-2 border-slate-300 bg-slate-50 px-5 py-4 text-slate-700">
      <PlugIcon className="mt-1 size-6 shrink-0" />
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
    <div role="alertdialog" aria-label={question} className="flex flex-col gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-4">
      <p className="font-semibold text-red-800">{question}</p>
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
  return <h2 className={`text-2xl font-bold text-navy ${className}`}>{children}</h2>
}

export function Spinner() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center">
      <div className="size-12 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600" aria-label="Loading" />
    </div>
  )
}
