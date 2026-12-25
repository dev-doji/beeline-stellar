// Signing is done by the user's own Stellar wallet, through the Varial (formerly Freighter) extension.
import { Keypair } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import { Operation } from '@stellar/stellar-sdk'
import {
  GRANT, PASSPHRASE, USDC, assetOf, call, fundWithFriendbot, holdings, horizon, keySigner, sendTestUsdc, server, submit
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
 * What a new wallet needs to start: an account, test USDC, room for every asset and some of
 * the treasury fund. The wallet is only asked to sign for what is missing.
 */
export async function getTestMoney(signer, report = () => {}) {
  report('Checking your account…')
  const exists = await server.getAccount(signer.address).then(() => true, () => false)
  if (!exists) await fundWithFriendbot(signer.address)
  const fund = market.assets[0]
  const lines = await missingLines(signer.address, [USDC, ...market.assets.map((a) => assetOf(market, a.code))])
  const locked = !(await holdings(signer.address, market)).assets[fund.code].approved
  const steps = (lines.length ? 1 : 0) + (locked ? 1 : 0)
  let step = 0
  const ask = (what) => report(`Approve in your wallet, ${++step} of ${steps}: ${what}…`)
  if (lines.length) {
    ask('add the test assets')
    await submit(signer, lines.map((asset) => Operation.changeTrust({ asset })))
  }
  report('Sending you test dollars…')
  const sent = await sendTestUsdc(signer.address)
  if (locked) {
    ask(`unlock ${fund.code}`)
    await join(signer, fund)
  }
  return sent
}

/** The assets this account cannot hold yet. */
async function missingLines(address, assets) {
  const { balances } = await horizon.loadAccount(address)
  return assets.filter((asset) => !balances.some((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer))
}

/** Ask the stand-in approval desk to approve the account. Only the treasury fund comes with units. */
const join = (signer, asset) => call(market.gate, 'join',
  { asset: asset.contract, who: signer.address, amount: asset.kind === 'fund' ? GRANT : 0n }, signer)

/** Allow the account to hold an asset, then ask for approval. */
export async function approve(signer, asset, report = () => {}) {
  const lines = await missingLines(signer.address, [assetOf(market, asset.code)])
  if (lines.length) {
    report(`Adding ${asset.code} to your wallet…`)
    await submit(signer, lines.map((line) => Operation.changeTrust({ asset: line })))
  }
  // The index share needs no approval of its own: the stocks inside it do.
  if (asset.kind === 'index') return undefined
  report('Asking for approval…')
  return join(signer, asset)
}
