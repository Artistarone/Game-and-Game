import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPECIES } from '../src/sim/data.ts'
import { island } from './island.ts'

test('the ecology holds for 30 days (seed 11)', () => {
  const { days, count, low, high, seen, KINDS } = island(11)
  days(30)
  console.log('  end', JSON.stringify(count()), 'lowest', JSON.stringify(low), 'highest', JSON.stringify(high), 'wolf kills', seen.kills)
  for (const s of KINDS) {
    // Of the great lonely ones there are only two, so now and then there is none for a while.
    if (SPECIES[s].cap > 2) assert.ok(low[s] >= 1, `${s} never vanished`)
    else assert.ok(high[s] >= 1, `${s} lives here`)
    assert.ok(high[s] <= SPECIES[s].cap, `${s} never overran the island`)
  }
  assert.ok(seen.kills > 2, 'wolves do hunt')
})
