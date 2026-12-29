import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hurtAnimal } from '../src/sim/animals.ts'
import { island } from './island.ts'

test('rabbits come back after every one of them was hunted', () => {
  const { w, p, days, count } = island()
  days(2)
  for (const a of w.animals.filter((q) => q.sp === 'rabbit')) hurtAnimal(w, a, 999, p)
  assert.equal(count().rabbit, 0)
  days(8)
  console.log('  eight days later', JSON.stringify(count()))
  assert.ok(count().rabbit >= 5)
})
