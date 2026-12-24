// Two ways to sign: a practice wallet kept in this browser, or the Varial extension.
import { Keypair } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import { Operation } from '@stellar/stellar-sdk'
import { GRANT, PASSPHRASE, UNIT, assetOf, call, fundWithFriendbot, getUsdc, keySigner, server, submit } from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'

const PRACTICE = 'beeline-practice-key'
const PARTNER = 'beeline-practice-buyer-key'

function storedSigner(name, create) {
  let secret = localStorage.getItem(name)
  if (!secret && create) {
    secret = Keypair.random().secret()
    localStorage.setItem(name, secret)
  }
  return secret && keySigner(Keypair.fromSecret(secret))
}

/** Testnet only: the key sits in this browser's storage and guards nothing of value. */
export const practiceWallet = (create = false) => {
  const signer = storedSigner(PRACTICE, create)
  return signer ? { ...signer, kind: 'practice' } : null
}

export const practiceBuyer = () => storedSigner(PARTNER, true)

export async function varialWallet() {
  const { isConnected } = await varial.isConnected()
  if (!isConnected) throw new Error('Varial was not found in this browser. Install it, or use a practice wallet.')
  const access = await varial.requestAccess()
  if (access.error) throw new Error(access.error.message ?? 'Varial did not give access.')
  const { networkPassphrase } = await varial.getNetwork()
  if (networkPassphrase !== PASSPHRASE) throw new Error('Switch Varial to Testnet, then connect again.')
  return {
    kind: 'varial',
    address: access.address,
    async signTransaction(xdr) {
      const signed = await varial.signTransaction(xdr, { networkPassphrase: PASSPHRASE, address: access.address })
      if (signed.error) throw new Error(signed.error.message ?? 'Varial did not sign.')
      return signed
    }
  }
}

/** Test XLM, test USDC, approval to hold the fund, and some of it. */
export async function getTestMoney(signer, report = () => {}) {
  report('Creating the account…')
  const exists = await server.getAccount(signer.address).then(() => true, () => false)
  if (!exists) await fundWithFriendbot(signer.address)
  report('Buying test USDC…')
  const fund = market.assets[0]
  await getUsdc(signer, { trust: [assetOf(market, fund.code)] })
  report(`Getting ${fund.code}…`)
  await call(market.gate, 'join', { asset: fund.contract, who: signer.address, amount: GRANT }, signer)
}

/** Allow the account to hold an asset, then ask the stand-in approval desk to approve it. */
export async function approve(signer, asset, report = () => {}) {
  report(`Adding ${asset.code} to your wallet…`)
  await submit(signer, [Operation.changeTrust({ asset: assetOf(market, asset.code) })])
  report('Asking for approval…')
  const amount = asset.kind === 'fund' ? GRANT : 100n * UNIT
  return call(market.gate, 'join', { asset: asset.contract, who: signer.address, amount }, signer)
}
