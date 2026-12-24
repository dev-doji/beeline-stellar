// Signing is done by the user's own Stellar wallet, through the Varial (formerly Freighter) extension.
import { Keypair } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import { Operation } from '@stellar/stellar-sdk'
import { GRANT, PASSPHRASE, UNIT, assetOf, call, fundWithFriendbot, getUsdc, keySigner, server, submit } from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'

const BUYER = 'beeline-test-buyer-key'
const CHOSEN = 'beeline-wallet-connected'

/**
 * A second account for people trying a round alone: it places the other side's order.
 * Testnet only: its key sits in this browser's storage and guards nothing of value.
 */
export function testBuyer() {
  let secret = localStorage.getItem(BUYER)
  if (!secret) {
    secret = Keypair.random().secret()
    localStorage.setItem(BUYER, secret)
  }
  return keySigner(Keypair.fromSecret(secret))
}

async function signerFor(address) {
  const { networkPassphrase } = await varial.getNetwork()
  if (networkPassphrase !== PASSPHRASE) throw new Error('Switch your wallet to Testnet, then connect again.')
  return {
    address,
    async signTransaction(xdr) {
      const signed = await varial.signTransaction(xdr, { networkPassphrase: PASSPHRASE, address })
      if (signed.error) throw new Error(signed.error.message ?? 'Your wallet did not sign.')
      return signed
    }
  }
}

export async function connectWallet() {
  const { isConnected } = await varial.isConnected()
  if (!isConnected) throw new Error('No wallet found. Install Varial (formerly Freighter), set it to Testnet, then reload this page.')
  const access = await varial.requestAccess()
  if (access.error) throw new Error(access.error.message ?? 'Your wallet did not give access.')
  const signer = await signerFor(access.address)
  localStorage.setItem(CHOSEN, 'yes')
  return signer
}

/** The wallet connected last time, if it still allows this site. Never opens a prompt. */
export async function reconnectWallet() {
  if (!localStorage.getItem(CHOSEN)) return null
  const { address } = await varial.getAddress()
  return address ? signerFor(address) : null
}

export const forgetWallet = () => localStorage.removeItem(CHOSEN)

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
