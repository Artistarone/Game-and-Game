import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPECIES } from '../src/sim/data.ts'
import { island, KINDS } from './island.ts'

test('the ecology holds for 30 days (seed 11)', () => {
  const { days, count, low, high, seen } = island(11)
  days(30)
  console.log('  end', JSON.stringify(count()), 'lowest', JSON.stringify(low), 'highest', JSON.stringify(high), 'wolf kills', seen.kills)
  for (const s of KINDS) {
    assert.ok(low[s] >= 1, `${s} never vanished`)
    assert.ok(high[s] <= SPECIES[s].cap, `${s} never overran the island`)
  }
  assert.ok(seen.kills > 5, 'wolves do hunt')
})
