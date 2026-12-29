// Keeps the island in this browser. If storage is not allowed, the game still runs.

import type { Look, World } from '../sim/world.ts'
import type { Settings } from './ui.ts'

const KEY = 'gameandgame.island.1'
const SET = 'gameandgame.settings.1'
const OWNER = 'gameandgame.window'
const NEXT = 'gameandgame.next'
export type Saved = ReturnType<World['save']>

/** The island as this window last read or wrote it. */
let seen: string | null = null

export function readSave(): Saved | null {
  try {
    seen = localStorage.getItem(KEY)
    if (!seen) return null
    const d = JSON.parse(seen) as Saved
    return d.v === 1 && d.players.length ? d : null
  } catch {
    return null
  }
}
/** Keeps a copy of an island that cannot be read, before a new one takes its place. */
export function setAside() {
  try {
    if (seen) localStorage.setItem(`${KEY}.aside`, seen)
  } catch {
    // No room for two.
  }
}
export function writeSave(w: World): boolean {
  try {
    const s = JSON.stringify(w.save())
    localStorage.setItem(KEY, s)
    seen = s
    return true
  } catch {
    return false
  }
}
export function dropSave() {
  claim()
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}

// The island belongs to the window that started playing last, so that one
// left open in the background cannot write old days over newer ones.

const self = Math.random().toString(36).slice(2)
export function claim() {
  try {
    localStorage.setItem(OWNER, self)
  } catch {
    // Without storage there is nothing to share.
  }
}
export function holds(): boolean {
  try {
    return (localStorage.getItem(OWNER) ?? self) === self
  } catch {
    return true
  }
}
/** Whether the kept island has gone on in another window since this one read it. */
export function movedOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== seen
  } catch {
    return false
  }
}

// ------------------------------------------------------------------- for the others

const SOUL = 'gameandgame.soul'
/** A word nobody else has. */
export const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => (n % 36).toString(36)).join('')
let word = ''
/** What this browser is known by to others who play. It says nothing about who that is. */
export function soul(): string {
  if (word) return word
  try {
    const had = localStorage.getItem(SOUL)
    if (had && /^[a-z0-9]{8,24}$/.test(had)) return (word = had)
    localStorage.setItem(SOUL, (word = fresh()))
  } catch {
    // Known until the page is closed.
    word ||= fresh()
  }
  return word
}

/** What a page tells the one that takes its place. */
export interface Next {
  /** Go over to the island of somebody else. */
  visit?: { id: string; name: string }
  /** Go to the island for all, whoever has it in hand now. */
  all?: boolean
  /** What this window knew of that island when it still had it in hand, and by what name it held it. */
  mine?: { island: Saved; turn: number }
  holder?: string
  /** How often in a row that has come to nothing. */
  tries?: number
  /** Something to be read on the first screen. */
  note?: string
  /** Go straight on with the island. */
  on?: boolean
  /** Start over as this person. */
  anew?: boolean
  name?: string
  look?: Look
  yaw?: number
  dist?: number
  /** The island itself, where the browser keeps nothing. */
  island?: Saved
}
export function leaveNext(n: Next) {
  try {
    sessionStorage.setItem(NEXT, JSON.stringify(n))
  } catch {
    // The title screen is there anyway.
  }
}
export function takeNext(): Next {
  try {
    const s = sessionStorage.getItem(NEXT)
    sessionStorage.removeItem(NEXT)
    return s ? JSON.parse(s) as Next : {}
  } catch {
    return {}
  }
}
const SELF = 'gameandgame.self'
/** Who one was on the island for all the last time. */
export function readSelf(): { name: string; look: Look } | null {
  try {
    const d = JSON.parse(localStorage.getItem(SELF) ?? 'null') as { name?: unknown; look?: Look } | null
    return d && typeof d.name === 'string' && d.look && typeof d.look.skin === 'number' ? { name: d.name, look: d.look } : null
  } catch {
    return null
  }
}
export function writeSelf(name: string, look: Look) {
  try {
    localStorage.setItem(SELF, JSON.stringify({ name, look }))
  } catch {
    // One says it again the next time.
  }
}
export function readSettings(): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(SET) ?? '{}') as Partial<Settings>
  } catch {
    return {}
  }
}
export function writeSettings(s: Settings) {
  try {
    localStorage.setItem(SET, JSON.stringify(s))
  } catch {
    // Settings last until the page is closed.
  }
}
