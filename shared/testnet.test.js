import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Side, UNIT, decimal, format, payout, percent, quote, summary, toUnits } from './testnet.js'

test('amounts are read exactly', () => {
  assert.equal(toUnits('1,234.5'), 12_345_000_000n)
  assert.equal(toUnits(' 0.0000001 '), 1n)
  assert.equal(toUnits('5.'), 50_000_000n)
  for (const bad of ['', '-1', '1e5', '1.23456789', 'abc', '.5', 'NaN']) assert.throws(() => toUnits(bad), bad)
})

test('amounts are shown rounded down', () => {
  assert.equal(format(123_456_789_999n), '12,345.67')
  assert.equal(format(9n), '0.00')
  assert.equal(format(10_499_999n, 4), '1.0499')
  assert.equal(format(12_345_678_900_000_000n, 0), '1,234,567,890')
  assert.equal(percent(1), '0.05%')
  assert.equal(percent(40), '2.00%')
})

test('a round with no trades has no summary', () => {
  assert.equal(summary({ units: 0n }), null)
})

test('payouts match the Python model on every cross-check round', () => {
  const file = new URL('../contracts/exit/testdata/vectors.txt', import.meta.url)
  const pairs = (text) => text.split(',').filter(Boolean).map((p) => p.split(':').map(BigInt))
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/)
  assert.ok(lines.length > 1000)
  for (const line of lines) {
    const [nav, sellers, buyers, out, sellerPaid, buyerPaid] = line.split('|')
    const [units, cash, supply, cut, last, last_cash, last_units, last_total] = out.split(',').map(BigInt)
    const o = { nav: BigInt(nav), units, cash, supply, cut: Number(cut), last: Number(last), last_cash, last_units, last_total }
    const paid = (orders, side) => pairs(orders).map(([amount, step]) => payout(o, side, amount, Number(step)))
    assert.deepEqual(paid(sellers, Side.Sell).map((r) => [r.usdc, r.tokens]), pairs(sellerPaid))
    assert.deepEqual(paid(buyers, Side.Buy).map((r) => [r.tokens, r.usdc]), pairs(buyerPaid))
  }
})

test('a quote walks the offers, best first, and says when they run out', () => {
  const book = { asks: [{ price: 2n * UNIT, amount: 5n * UNIT }, { price: 4n * UNIT, amount: 5n * UNIT }], bids: [{ price: UNIT, amount: 3n * UNIT }] }
  assert.deepEqual(quote(book, true, 14n * UNIT), { got: 6n * UNIT, filled: true }) // $10 buys 5, $4 buys 1
  assert.deepEqual(quote(book, true, 31n * UNIT), { got: 10n * UNIT, filled: false })
  assert.deepEqual(quote(book, false, 3n * UNIT), { got: 3n * UNIT, filled: true })
  assert.equal(quote(book, false, 4n * UNIT).filled, false)
  assert.equal(decimal(12_345_678n), '1.2345678')
})
