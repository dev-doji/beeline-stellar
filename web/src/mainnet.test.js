// The real-money guard: nothing far from fair value is ever offered for signing.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quote, send, swap } from './mainnet.js'

/** Stand in for Stellar's answer: the exchange would give `amount` in return. */
const offers = (...amounts) => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ _embedded: { records: amounts.map((a) => ({ destination_amount: a, path: [] })) } }) })
}
const buy = () => quote({ code: 'USTRY', side: 'buy', amount: '100', value: 1.08 })

test('a fair price is allowed, with a floor just under it', async () => {
  offers('92.0000000')
  const order = await buy()
  assert.equal(order.fair, true)
  assert.ok(Number(order.atLeast) < order.receive && Number(order.atLeast) > order.receive * 0.99)
})

test('the best of several routes is used', async () => {
  offers('10.0000000', '92.0000000')
  assert.equal((await buy()).receive, 92)
})

test('a price far from fair value is refused, even if asked to send it', async () => {
  offers('1.0000000')
  const order = await buy()
  assert.equal(order.fair, false)
  await assert.rejects(swap({ wallet: {}, order }), /too far from fair value/)
})

test('selling is checked the same way', async () => {
  offers('50.0000000')
  const order = await quote({ code: 'USTRY', side: 'sell', amount: '100', value: 1.08 })
  assert.equal(order.fair, false)
})

test('no offers, or a bad amount, gives no order', async () => {
  offers()
  assert.equal(await buy(), null)
  await assert.rejects(quote({ code: 'USTRY', side: 'buy', amount: '-5', value: 1.08 }), /Enter a number/)
})

test('a transfer to a mistyped or own address is refused before anything is read or signed', async () => {
  const wallet = { address: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN' }
  await assert.rejects(send({ wallet, code: 'USTRY', amount: '1', to: 'GNOTANADDRESS' }), /not a Stellar address/)
  await assert.rejects(send({ wallet, code: 'USTRY', amount: '1', to: wallet.address }), /your own address/)
  await assert.rejects(send({ wallet, code: 'USTRY', amount: '0', to: wallet.address }), /Enter a number/)
})
