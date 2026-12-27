import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onNetwork } from './network.js'

const walletOn = (...seen) => ({ getNetwork: async () => ({ networkPassphrase: seen.length > 1 ? seen.shift() : seen[0] }) })

test('nothing is asked when the wallet is already on the right network', async () => {
  await onNetwork({ wallet: walletOn('main'), passphrase: 'main', name: 'Main Net', ask: () => assert.fail('asked') })
})

test('it asks once, carries on after the switch and takes the request down', async () => {
  let shown = 0
  let down = 0
  await onNetwork({ wallet: walletOn('test', 'test', 'main'), passphrase: 'main', name: 'Main Net', every: 1, ask: () => { shown++; return () => down++ } })
  assert.deepEqual([shown, down], [1, 1])
})

test('it gives up if the person never switches or closes the request', async () => {
  const options = { wallet: walletOn('test'), passphrase: 'main', name: 'Main Net', every: 1 }
  await assert.rejects(onNetwork({ ...options, tries: 3, ask: () => () => {} }), /Switch your wallet to Main Net/)
  await assert.rejects(onNetwork({ ...options, ask: (text, close) => { close(); return () => {} } }), /Switch your wallet to Main Net/)
})
