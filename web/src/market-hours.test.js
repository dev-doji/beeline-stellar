import assert from 'node:assert/strict'
import { test } from 'node:test'
import { usMarketOpen } from './market-hours.js'

test('the US market is open on a weekday morning in New York, and shut otherwise', () => {
  assert.equal(usMarketOpen(new Date('2026-12-28T15:00:00Z')), true) // Monday, 10:00
  assert.equal(usMarketOpen(new Date('2026-12-28T14:00:00Z')), false) // Monday, 9:00
  assert.equal(usMarketOpen(new Date('2026-12-28T21:00:00Z')), false) // Monday, 16:00
  assert.equal(usMarketOpen(new Date('2026-12-27T15:00:00Z')), false) // Sunday
  assert.equal(usMarketOpen(new Date('2026-12-25T15:00:00Z')), false) // Christmas
})
