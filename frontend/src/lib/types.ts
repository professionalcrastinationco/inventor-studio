// Shapes of the content pack files in /content. Keep these in step with the JSON.

export interface Check {
  text: string
  ok: boolean
}

export interface InventoryItem {
  image: string
  name: string
  quantity: string
  usedIn: string
}

export interface InventoryPage {
  page: string
  groups: { name: string; items: InventoryItem[] }[]
}

export interface SiteContent {
  appName: string
  aiNote: string
  aiCodeNote: string
  welcome: { eyebrow: string; title: string; personalLine: string; heroImage: string }
  /** The first-visit "About This App" dialog. */
  welcomeDialog: { title: string; points: string[]; help: string; button: string; aboutLink: string }
  beforeYouStart: {
    forTheInventor: string
    forGrownUps: string
    safety: { title: string; text: string; checks: Check[] }
  }
  meetYourEsp32: { lead: string; compare: string[][]; goldenRule: string }
  breadboard: { map: string; ledLegs: string; doThisOnce: string }
  placement: { map: string; steps: string[]; checks: Check[]; railRule: string; footnote: string }
  howToReadAMap: string[]
  debugDetective: { problem: string; fix: string }[]
  inventory: InventoryPage[]
  bonusIdeas: { image: string; title: string; text: string }[]
  bonusRules: Check[]
}

export interface PinGroup {
  group: string
  pins: string
  notes: string
  tone: 'ok' | 'power' | 'care' | 'off' | string
}

export interface BoardProfile {
  id: string
  name: string
  chip: string
  board: string
  firmware: string
  flashOffset: string
  detect: { esptool: string; uname: string }
  footnote: string
  placementNote: string | null
  pinCheatSheet: PinGroup[]
  fiveVoltPin: string
  default: boolean
}

export interface WireTarget {
  part: string
  leg: string
  resistor?: string | null
}

export interface Wire {
  net: number | string
  from: string
  color: string
  to: WireTarget[]
  note?: string
}

export interface LevelUp {
  title: string
  difficulty: 'Easy' | 'Medium' | 'Challenge' | 'Play' | string
  how: string
  needs: string | null
}

export interface Project {
  number: number
  id: string
  slug: string
  title: string
  level: number
  team: boolean
  goal: string
  parts: string[]
  buildTips: { text: string; warning: boolean }[]
  map: string
  wires: Wire[]
  code: string
  whatShouldHappen: string
  whyItWorks: string
  levelUps: LevelUp[]
  didntWork: string
  helpers: string[]
  pins: Record<string, number>
  addedOn?: string
  /** Optional picture for the project card (content path). Without it, the first special part is used. */
  image?: string
}
