import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowRightIcon,
  CheckIcon,
  CubeIcon,
  DetectiveIcon,
  FlagIcon,
  GiftIcon,
  HouseIcon,
  ListIcon,
  RocketLaunchIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react'
import { href, type Route } from '../lib/router'
import { forgetWelcome, useWelcome } from '../lib/welcome'
import { resetProgress, useProgress } from '../state/progress'
import { useProfile } from '../state/profile'
import { useProjects, useSite } from '../state/content'
import { AiPill, InlineConfirm, LinkButton, Logo } from './ui'
import { BoardStatus } from './BoardStatus'
import { WelcomeDialog } from './WelcomeDialog'

interface NavItem {
  label: string
  route: Route
  match: Route['name'][]
  icon: Icon
  color: string
}

// Icon colours run in rainbow order, left to right (no purple).
const NAV: NavItem[] = [
  { label: 'Home', route: { name: 'home' }, match: ['home'], icon: HouseIcon, color: '#E11D48' },
  { label: 'Start Here', route: { name: 'start', step: 1 }, match: ['start'], icon: FlagIcon, color: '#EA580C' },
  { label: 'Projects', route: { name: 'projects' }, match: ['projects', 'project'], icon: RocketLaunchIcon, color: '#D97706' },
  { label: 'Parts', route: { name: 'parts' }, match: ['parts'], icon: CubeIcon, color: '#059669' },
  { label: 'Debug Detective', route: { name: 'debug' }, match: ['debug'], icon: DetectiveIcon, color: '#0284C7' },
  { label: 'Bonus', route: { name: 'bonus' }, match: ['bonus'], icon: GiftIcon, color: '#2563EB' },
]

function NavLinks({ route, onPick }: { route: Route; onPick?: () => void }) {
  return (
    <ul>
      {NAV.map((item) => {
        const active = item.match.includes(route.name)
        const I = item.icon
        return (
          <li key={item.label}>
            <a href={href(item.route)} onClick={onPick} aria-current={active ? 'page' : undefined}>
              <I weight="fill" style={{ color: item.color }} />
              {item.label}
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/** "Reset my progress": a small link with an in-page confirm that floats above it. */
export function ResetProgressLink() {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState(false)
  return (
    <span className="relative inline-flex">
      {asking && (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-[22rem] rounded-[20px] bg-white p-5 shadow-[0_2px_6px_rgb(15_23_42/0.08),0_20px_44px_rgb(15_23_42/0.16)]">
          <InlineConfirm
            question="Start over? This clears Start Here, ticked wires and finished projects."
            yesLabel="Reset"
            onYes={() => {
              resetProgress()
              forgetWelcome()
              setAsking(false)
              setDone(true)
            }}
            onNo={() => setAsking(false)}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          setDone(false)
          setAsking(true)
        }}
        data-testid="reset-progress"
        className="smalllink"
      >
        {done ? 'Progress cleared. Reset my progress' : 'Reset my progress'}
      </button>
    </span>
  )
}

function BoardLine() {
  const profile = useProfile()
  if (!profile) return null
  return <span data-caption="">Guide for: {profile.name}</span>
}

/** The small "Board setup" link (brief: Set Up My Board, later under a small link). */
function BoardSetupLink() {
  return (
    <a href={href({ name: 'start', step: 3 })} className="smalllink" data-testid="board-setup-link">
      Board setup
    </a>
  )
}

/** Quiet footer at the end of the scrolling pages (and inside the narrow menu). */
export function PageFoot() {
  return (
    <footer className="pagefoot" data-testid="page-foot">
      <BoardLine />
      <BoardSetupLink />
      <ResetProgressLink />
    </footer>
  )
}

function TopBar({ route }: { route: Route }) {
  const site = useSite()
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => setMenuOpen(false), [route.name])
  // board messages show in the Code step's own bar there, so not twice
  const onCode = route.name === 'project' && route.tab === 'code'
  return (
    <header className="topbar">
      <a href="#/" className="logo" aria-label={site.appName}>
        <Logo />
        <span className="lname">{site.appName}</span>
      </a>
      <nav aria-label="Main" className="topnav">
        <NavLinks route={route} />
      </nav>
      <BoardStatus showMessage={!onCode} />
      <button
        type="button"
        className="btn menubtn"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {menuOpen ? <XIcon weight="bold" /> : <ListIcon weight="bold" />}
      </button>
      {menuOpen && (
        <nav aria-label="Menu" className="menupanel" data-testid="menu-panel">
          <NavLinks route={route} onPick={() => setMenuOpen(false)} />
          <PageFoot />
        </nav>
      )}
    </header>
  )
}

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { open } = useWelcome()
  return (
    <>
      <div className="app no-print" inert={open}>
        <TopBar route={route} />
        {children}
      </div>
      {open && <WelcomeDialog />}
    </>
  )
}

/**
 * One screen: optional trail rail on the left, the page in the middle, and the
 * floating next-step bar (dock) at the bottom.
 */
export function Screen({
  rail,
  dock,
  children,
  scroll = false,
  slim = false,
  testId,
}: {
  rail?: ReactNode
  dock?: ReactNode
  children: ReactNode
  scroll?: boolean
  slim?: boolean
  testId?: string
}) {
  return (
    <div className={`frame ${rail ? 'has-rail' : ''} ${slim ? 'slim' : ''}`} data-testid={testId}>
      {rail}
      <div className={`col ${dock ? '' : 'no-dock'}`}>
        <main id="main" className={`content ${scroll ? 'scroll' : ''}`}>
          {scroll ? <div className="in">{children}</div> : children}
        </main>
        {dock}
      </div>
    </div>
  )
}

/** The floating bar: the sentence for this moment and its buttons. */
export function Dock({
  kick,
  kickTone,
  kickIcon,
  line,
  body,
  small = false,
  sub,
  actions,
  fixed = false,
  testId,
  sayTestId,
  role,
}: {
  kick?: ReactNode
  kickTone?: 'ok' | 'bad'
  kickIcon?: ReactNode
  line?: ReactNode
  /** free-form words (used instead of line) */
  body?: ReactNode
  small?: boolean
  sub?: ReactNode
  actions?: ReactNode
  fixed?: boolean
  testId?: string
  sayTestId?: string
  role?: string
}) {
  return (
    <footer className={`dock ${fixed ? 'steady' : ''}`} data-testid={testId ?? 'dock'}>
      <div className="say" data-testid={sayTestId} role={role} aria-live="polite">
        {kick && (
          <p className={`kick ${kickTone ?? ''}`}>
            {kickIcon}
            {kick}
          </p>
        )}
        {line && <div className={`dline ${small ? 'sm' : ''}`}>{line}</div>}
        {body}
        {sub && <div className="dsub">{sub}</div>}
      </div>
      {actions && <div className="acts">{actions}</div>}
    </footer>
  )
}

/** Home, Projects, Parts, Debug Detective, Bonus: "Next Up" and the one orange button. */
export function NextUpDock() {
  const progress = useProgress()
  const { projects } = useProjects()
  if (!projects) return <Dock line="" />
  const next = projects.find((p) => !progress.projectsDone.includes(p.slug))
  if (!progress.startHereDone)
    return (
      <Dock
        kick="Next Up"
        line="Do Start Here once, with a grown-up."
        actions={
          <LinkButton href={href({ name: 'start', step: 1 })} variant="go">
            <FlagIcon weight="fill" />
            Start Here
          </LinkButton>
        }
      />
    )
  if (next)
    return (
      <Dock
        kick="Next Up"
        line={`Project ${next.number}: ${next.title}`}
        actions={
          <LinkButton href={href({ name: 'project', slug: next.slug, tab: 'gather' })} variant="go">
            Continue: Project {next.number}
            <ArrowRightIcon weight="bold" />
          </LinkButton>
        }
      />
    )
  return (
    <Dock
      kick="All Done"
      kickTone="ok"
      kickIcon={<CheckIcon weight="bold" />}
      line={`All ${projects.length} projects done!`}
      actions={
        <LinkButton href={href({ name: 'bonus' })} variant="go">
          Bonus Ideas
          <ArrowRightIcon weight="bold" />
        </LinkButton>
      }
    />
  )
}

/** Title row of a scrolling page, with the AI pill at its right end. */
export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const site = useSite()
  return (
    <header className="pagehead">
      <h1>{title}</h1>
      {children}
      <AiPill text={site.aiNote} />
    </header>
  )
}
