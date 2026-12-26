import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answer } from './switch.js'

const reply = (data) => ({ ok: true, json: async () => ({ success: true, data }) })

test('is off without a key', async () => {
  assert.deepEqual(await answer({ action: 'ready' }, ''), [200, { ready: false }])
  assert.equal((await answer({ action: 'banks' }, ''))[0], 503)
})

test('passes on only known requests, with limits', async (t) => {
  const sent = t.mock.method(globalThis, 'fetch', async () => reply({}))
  assert.equal((await answer({ action: 'toString' }, 'k'))[0], 400)
  assert.equal((await answer({ action: 'quote', amount: 5000 }, 'k'))[0], 400)
  assert.equal((await answer({ action: 'name', bank: '058', account: '123' }, 'k'))[0], 400)
  assert.equal(sent.mock.callCount(), 0)
})

test('asks for naira from USDC on Stellar and never returns a deposit address', async (t) => {
  const sent = t.mock.method(globalThis, 'fetch', async () =>
    reply({ reference: 'abcdefgh-1234', status: 'AWAITING_DEPOSIT', destination: { amount: 14000 }, deposit: { address: 'GSECRET' } }))
  const [status, body] = await answer({ action: 'cashOut', amount: 10, bank: '058', account: '0123456789', holder: 'Test Person' }, 'k')
  assert.equal(status, 200)
  assert.deepEqual(body, { reference: 'abcdefgh-1234', status: 'AWAITING_DEPOSIT', receive: 14000 })
  const [url, request] = sent.mock.calls[0].arguments
  assert.equal(url, 'https://api.onswitch.xyz/offramp/initiate')
  assert.equal(request.headers['x-service-key'], 'k')
  assert.equal(JSON.parse(request.body).asset, 'stellar:usdc')
})
