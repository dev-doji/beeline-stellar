// Signing is done by the user's own Stellar wallet, through the Varial (formerly Freighter) extension.
import { Keypair } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import { Operation } from '@stellar/stellar-sdk'
import {
  GRANT, PASSPHRASE, UNIT, USDC, assetOf, call, fundWithFriendbot, holdings, horizon, keySigner, sendTestUsdc, server, submit
} from '../../shared/testnet.js'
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

/**
 * Everything a new wallet needs: an account, test USDC, approval to hold every asset and some
 * units of each. The wallet is only asked to sign for what is missing.
 */
export async function getTestMoney(signer, report = () => {}) {
  report('Checking your account…')
  const exists = await server.getAccount(signer.address).then(() => true, () => false)
  if (!exists) await fundWithFriendbot(signer.address)
  const held = await holdings(signer.address, market)
  const missing = market.assets.filter((a) => !held.assets[a.code].approved)
  // One signature to add the assets, then one approval for each.
  const lines = [USDC, ...market.assets.map((a) => assetOf(market, a.code))]
  const steps = missing.length ? missing.length + 1 : await needsLine(signer.address) ? 1 : 0
  let step = 0
  const ask = (what) => report(`Approve in your wallet, ${++step} of ${steps}: ${what}…`)
  if (steps) {
    ask('add the test assets')
    await submit(signer, lines.map((asset) => Operation.changeTrust({ asset })))
  }
  report('Sending you test dollars…')
  const sent = await sendTestUsdc(signer.address)
  for (const asset of missing) {
    ask(`unlock ${asset.code}`)
    await join(signer, asset)
  }
  return sent
}

const needsLine = async (address) => {
  const { balances } = await horizon.loadAccount(address)
  return !balances.some((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer)
}

/** Ask the stand-in approval desk to approve the account, with some free units. */
const join = (signer, asset) => call(market.gate, 'join',
  { asset: asset.contract, who: signer.address, amount: asset.kind === 'fund' ? GRANT : 100n * UNIT }, signer)

/** Allow the account to hold an asset, then ask for approval. */
export async function approve(signer, asset, report = () => {}) {
  report(`Adding ${asset.code} to your wallet…`)
  await submit(signer, [Operation.changeTrust({ asset: assetOf(market, asset.code) })])
  report('Asking for approval…')
  return join(signer, asset)
}
