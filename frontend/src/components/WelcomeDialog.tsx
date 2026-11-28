import { useEffect, useRef, useState } from 'react'
import { ArrowRightIcon, BookOpenTextIcon, GiftIcon, PathIcon, WhatsappLogoIcon, XIcon, type Icon } from '@phosphor-icons/react'
import { closeWelcome } from '../lib/welcome'
import { useSite } from '../state/content'
import { Button } from './ui'

/** Icon and soft colour for each of the three points (in order). */
const POINT_ICONS: { icon: Icon; bg: string; fg: string }[] = [
  { icon: BookOpenTextIcon, bg: '#E0F2FE', fg: '#0284C7' },
  { icon: PathIcon, bg: '#FEF3C7', fg: '#D97706' },
  { icon: GiftIcon, bg: '#FFE4E6', fg: '#E11D48' },
]

function GiftArt() {
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="12" cy="16" r="3" fill="#FBBF24" />
      <circle cx="70" cy="12" r="2.5" fill="#38BDF8" />
      <circle cx="72" cy="40" r="2" fill="#FB7185" />
      <rect x="14" y="36" width="52" height="38" rx="8" fill="#10B981" />
      <rect x="10" y="26" width="60" height="14" rx="6" fill="#059669" />
      <rect x="35" y="26" width="10" height="48" fill="#F97316" />
      <path d="M40 26 C30 10 16 14 22 22 C25 26 34 26 40 26 Z" fill="#FB923C" stroke="#EA580C" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M40 26 C50 10 64 14 58 22 C55 26 46 26 40 26 Z" fill="#FB923C" stroke="#EA580C" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="40" cy="26" r="4" fill="#EA580C" />
    </svg>
  )
}

/**
 * Welcome To Inventor Studio. The page behind is made inert by the Shell while
 * this is open, and Tab is kept inside the dialog. Esc, the X and the button close it.
 */
export function WelcomeDialog() {
  const site = useSite()
  const d = site.welcomeDialog
  const box = useRef<HTMLElement>(null)
  // read during render, before the page behind turns inert (inert drops its focus)
  const [before] = useState(() => document.activeElement as HTMLElement | null)

  useEffect(() => {
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeWelcome()
        return
      }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button, a[href]')]
      if (!items.length) return
      const first = items[0]!
      const last = items[items.length - 1]!
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === box.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !box.current.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      // wait for the page to lose its inert state, then hand focus back
      requestAnimationFrame(() => {
        if (before && before !== document.body && document.contains(before)) before.focus()
      })
    }
  }, [before])

  return (
    <div className="scrim no-print" data-testid="welcome-scrim">
      <section ref={box} className="dlg" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="welcome-title" data-testid="welcome-dialog">
        <Button variant="quiet" className="x" aria-label="Close" onClick={closeWelcome} data-testid="welcome-close">
          <XIcon weight="bold" />
        </Button>
        <div className="dhead">
          <GiftArt />
          <h1 id="welcome-title">{d.title}</h1>
        </div>
        <ul className="points">
          {d.points.map((text, i) => {
            const p = POINT_ICONS[i % POINT_ICONS.length]!
            const I = p.icon
            return (
              <li key={i}>
                <span className="ic" style={{ background: p.bg, color: p.fg }}>
                  <I weight="fill" />
                </span>
                <p>{text}</p>
              </li>
            )
          })}
        </ul>
        <div className="help">
          <WhatsappLogoIcon weight="fill" aria-label="WhatsApp" />
          <p className="text-balance">{d.help}</p>
        </div>
        <div className="dfoot">
          <Button variant="go" onClick={closeWelcome} data-testid="welcome-go">
            {d.button}
            <ArrowRightIcon weight="bold" />
          </Button>
        </div>
      </section>
    </div>
  )
}
