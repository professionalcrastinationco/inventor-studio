import { useState, type ReactNode } from 'react'
import {
  CpuIcon,
  DetectiveIcon,
  FlagIcon,
  GiftIcon,
  HouseIcon,
  ListIcon,
  PackageIcon,
  RocketIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react'
import { href, type Route } from '../lib/router'
import { resetProgress } from '../state/progress'
import { useProfile } from '../state/profile'
import { AiPill, InlineConfirm } from './ui'
import { BoardStatus } from './BoardStatus'
import { useSite } from '../state/content'

interface NavItem {
  label: string
  route: Route
  match: Route['name'][]
  icon: Icon
  color: string
}

// Icon colours run in rainbow order, top to bottom.
const NAV: NavItem[] = [
  { label: 'Home', route: { name: 'home' }, match: ['home'], icon: HouseIcon, color: 'text-red-500' },
  { label: 'Start Here', route: { name: 'start', step: 1 }, match: ['start'], icon: FlagIcon, color: 'text-orange-500' },
  { label: 'Projects', route: { name: 'projects' }, match: ['projects', 'project'], icon: RocketIcon, color: 'text-amber-500' },
  { label: 'Parts', route: { name: 'parts' }, match: ['parts'], icon: PackageIcon, color: 'text-emerald-600' },
  { label: 'Debug Detective', route: { name: 'debug' }, match: ['debug'], icon: DetectiveIcon, color: 'text-sky-600' },
  { label: 'Bonus', route: { name: 'bonus' }, match: ['bonus'], icon: GiftIcon, color: 'text-violet-600' },
]

function NavList({ route, onPick }: { route: Route; onPick?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active = item.match.includes(route.name)
        const I = item.icon
        return (
          <a
            key={item.label}
            href={href(item.route)}
            onClick={onPick}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-12 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-lg font-semibold no-underline transition-colors ${
              active ? 'bg-violet-50 text-violet-800 ring-1 ring-violet-200' : 'text-ink hover:bg-slate-100'
            }`}
          >
            <I weight={active ? 'fill' : 'duotone'} className={`size-6 shrink-0 ${active ? 'text-violet-600' : item.color}`} />
            {item.label}
          </a>
        )
      })}
    </nav>
  )
}

export function ResetProgressLink() {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState(false)
  return (
    <div className="relative">
      {asking && (
        // Floats over the corner, so the slim sidebar never grows or scrolls.
        <div className="absolute bottom-0 left-0 z-50 w-80 rounded-xl bg-white shadow-xl">
          <InlineConfirm
            question="Start over? This clears Start Here, ticked wires and finished projects."
            yesLabel="Reset"
            onYes={() => {
              resetProgress()
              setAsking(false)
              setDone(true)
            }}
            onNo={() => setAsking(false)}
          />
        </div>
      )}
      <ResetButton
        done={done}
        onClick={() => {
          setDone(false)
          setAsking(true)
        }}
      />
    </div>
  )
}

function ResetButton({ done, onClick }: { done: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="reset-progress"
      className="min-h-9 text-left text-sm text-slate-500 underline underline-offset-4 hover:text-ink"
    >
      {done ? 'Progress cleared. Reset my progress' : 'Reset my progress'}
    </button>
  )
}

function BoardLine() {
  const profile = useProfile()
  if (!profile) return null
  return <p data-caption="" className="text-sm text-slate-500">Guide for: {profile.name}</p>
}

/** The small "Board setup" link (brief: Set Up My Board, later under a small link). */
function BoardSetupLink() {
  return (
    <a href={href({ name: 'start', step: 3 })} className="inline-flex min-h-9 items-center text-sm text-slate-500 underline underline-offset-4 hover:text-ink" data-testid="board-setup-link">
      Board setup
    </a>
  )
}

function Brand() {
  const site = useSite()
  return (
    <a href="#/" className="flex min-h-12 items-center gap-2.5 whitespace-nowrap text-xl font-extrabold text-navy no-underline">
      <CpuIcon weight="duotone" className="size-8 text-violet-600" />
      {site.appName}
    </a>
  )
}

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="flex h-full">
      {/* Wide screens: slim left sidebar */}
      <aside className="no-print hidden h-full w-60 shrink-0 flex-col gap-4 border-r border-line bg-white px-4 py-4 lg:flex">
        <Brand />
        <BoardStatus layout="stack" />
        <NavList route={route} />
        <div className="mt-auto flex flex-col gap-1">
          <BoardLine />
          <BoardSetupLink />
          <ResetProgressLink />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Narrow screens: top bar */}
        <header className="no-print border-b border-line bg-white px-4 py-2 lg:hidden">
          <div className="flex items-center gap-3">
            <Brand />
            <div className="ml-auto">
              <BoardStatus layout="row" />
            </div>
            <button
              type="button"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((o) => !o)}
              className="flex size-12 items-center justify-center rounded-xl border-2 border-slate-300"
            >
              {menuOpen ? <XIcon className="size-6" /> : <ListIcon className="size-6" />}
            </button>
          </div>
          {menuOpen && (
            <div className="pt-2 pb-3">
              <NavList route={route} onPick={() => setMenuOpen(false)} />
            </div>
          )}
        </header>

        <main id="main" className="min-h-0 flex-1 overflow-y-auto">
          {children}
          <footer className="no-print flex flex-col gap-2 border-t border-line px-6 py-4 lg:hidden">
            <BoardLine />
            <BoardSetupLink />
            <ResetProgressLink />
          </footer>
        </main>
      </div>
    </div>
  )
}

/** Page header with the AI pill on the right (the pill is on every page). */
export function PageHeader({
  eyebrow,
  title,
  children,
  compact = false,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  children?: ReactNode
  compact?: boolean
}) {
  const site = useSite()
  return (
    <header className={compact ? '' : 'mb-8'}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1">
          {eyebrow && <p data-caption="" className="text-base font-bold tracking-wide text-violet-700 uppercase">{eyebrow}</p>}
          <h1 className={`${compact ? 'text-3xl' : 'text-4xl'} font-extrabold text-navy`}>{title}</h1>
        </div>
        <div className="no-print pt-1">
          <AiPill text={site.aiNote} />
        </div>
      </div>
      {children}
    </header>
  )
}

/** Standard page width + padding. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1600px] px-6 py-8 lg:px-10 ${className}`}>{children}</div>
}
