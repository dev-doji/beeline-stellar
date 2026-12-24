// Two ways to sign: a practice wallet kept in this browser, or the Varial extension.
import { Keypair } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import { PASSPHRASE, call, fundWithFriendbot, getUsdc, keySigner, server } from '../../shared/testnet.js'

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

/** Test XLM, test USDC, approval to hold the fund token, and some of it. */
export async function getTestMoney(signer, fund, report = () => {}) {
  report('Creating the account…')
  const exists = await server.getAccount(signer.address).then(() => true, () => false)
  if (!exists) await fundWithFriendbot(signer.address)
  report('Buying test USDC…')
  await getUsdc(signer)
  report('Getting fund tokens…')
  await call(fund, 'faucet', { to: signer.address }, signer)
}
