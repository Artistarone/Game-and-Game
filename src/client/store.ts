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

/** What a page tells the one that takes its place. */
export interface Next {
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
