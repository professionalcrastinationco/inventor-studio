import { createStore, readLocalString, useStore, writeLocal } from '../state/store'

// The "Welcome To Inventor Studio" dialog: opens by itself the first time the
// app is opened, then only from "About This App" on Home. "Reset my progress"
// forgets that it was seen, so it shows again.

export const WELCOME_SEEN_KEY = 'inventor-studio:welcome-seen'

const seen = () => readLocalString(WELCOME_SEEN_KEY) === '1'

export const welcomeStore = createStore<{ open: boolean }>({ open: !seen() })
export const useWelcome = () => useStore(welcomeStore)

export function openWelcome(): void {
  welcomeStore.set({ open: true })
}

export function closeWelcome(): void {
  writeLocal(WELCOME_SEEN_KEY, '1')
  welcomeStore.set({ open: false })
}

/** Called by "Reset my progress": the dialog shows again, now. */
export function forgetWelcome(): void {
  try {
    localStorage.removeItem(WELCOME_SEEN_KEY)
  } catch {
    /* storage blocked: it just won't be remembered */
  }
  welcomeStore.set({ open: true })
}
