// Every picture of the bag and the building window on one sheet. Not part of the game.
import { ITEMS, PIECES, type ItemId, type PieceId, type Stack } from '../src/sim/data.ts'
import { Icons } from '../src/client/icons.ts'

document.getElementById('boot')?.remove()
const sheet = document.createElement('div')
sheet.style.cssText = 'position:fixed;inset:0;display:flex;flex-wrap:wrap;align-content:start;gap:6px;padding:10px;background:#efdfbe;z-index:9'
document.body.append(sheet)
const icons = new Icons()
const look = (o: { size?: number; only?: string[]; made?: [ItemId, ...ItemId[]][]; dye?: number; pieces?: ItemId }) => {
  sheet.replaceChildren()
  const add = (src: string, name: string) => {
    const d = document.createElement('div')
    d.style.cssText = `width:${o.size ?? 92}px;font:10px sans-serif;text-align:center;background:rgba(94,58,34,.13);border-radius:8px`
    const i = document.createElement('img')
    i.src = src
    i.style.cssText = `width:${o.size ?? 92}px;display:block;filter:drop-shadow(0 2px 2px rgba(94,58,34,.4))`
    d.append(i, name)
    sheet.append(d)
  }
  if (o.pieces) for (const p of Object.keys(PIECES) as PieceId[]) add(icons.piece(p, o.pieces), p)
  else if (o.made) for (const [id, ...parts] of o.made) add(icons.item({ id, make: { parts, q: 1, by: '', dye: o.dye } } as Stack), `${id} ${parts[0]}`)
  else for (const id of Object.keys(ITEMS) as ItemId[]) if (!o.only || o.only.includes(id)) add(icons.kind(id), id)
  return sheet.children.length
}
Object.assign(window, { look, ready: true })
