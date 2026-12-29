// Keeps the island in this browser. If storage is not allowed, the game still runs.

import type { World } from '../sim/world.ts'
import type { Settings } from './ui.ts'

const KEY = 'gameandgame.island.1'
const SET = 'gameandgame.settings.1'
export type Saved = ReturnType<World['save']>

export function readSave(): Saved | null {
  try {
    const s = localStorage.getItem(KEY)
    if (!s) return null
    const d = JSON.parse(s) as Saved
    return d.v === 1 && d.players.length ? d : null
  } catch {
    return null
  }
}
export function writeSave(w: World): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(w.save()))
    return true
  } catch {
    return false
  }
}
export function dropSave() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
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
