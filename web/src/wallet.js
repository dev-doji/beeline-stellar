// Two ways to sign: an account made for the user in this browser, so there is nothing to install, or
// the user's own Stellar wallet through the Varial (formerly Freighter) extension.
import { Keypair, Operation } from '@stellar/stellar-sdk'
import * as varial from '@stellar/freighter-api'
import {
  PASSPHRASE, UNIT, USDC, assetOf, call, fundWithFriendbot, holdings, horizon, keySigner, moneyHelper, sendTestUsdc, server, submit
} from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'
import { openBill } from './treasury.js'
import { onNetwork } from './network.js'
import { askToSwitch } from './notify.jsx'

/** Units of the fund a new wallet starts with, so it has something to sell. */
const STARTER = 500n * UNIT
const BUYER = 'beeline-test-buyer-key'
const CHOSEN = 'beeline-wallet-connected'
const ACCOUNT = 'beeline-account-key'

export const hasAccount = () => Boolean(localStorage.getItem(ACCOUNT))

/**
 * The user's own Stellar testnet account, made on first use. `local` means it signs without asking.
 * Testnet only: the key sits in this browser's storage, so clearing the browser's data loses the
 * account. Real money needs a sign-in that can be recovered, such as a passkey or email wallet.
 */
export function openAccount() {
  if (!hasAccount()) localStorage.setItem(ACCOUNT, Keypair.random().secret())
  const signer = keySigner(Keypair.fromSecret(localStorage.getItem(ACCOUNT)))
  localStorage.setItem(CHOSEN, 'here')
  return { ...signer, local: true }
}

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

const onTestnet = () => onNetwork({ wallet: varial, passphrase: PASSPHRASE, name: 'Test Net', ask: askToSwitch })

function signerFor(address) {
  return {
    address,
    async signTransaction(xdr) {
      await onTestnet() // it may have been switched since, to trade a real bill
      const signed = await varial.signTransaction(xdr, { networkPassphrase: PASSPHRASE, address })
      if (signed.error) throw new Error(signed.error.message ?? 'Your wallet did not sign.')
      return signed
    }
  }
}

/** Whether the Varial extension is in this browser. */
export const hasVarial = async () => Boolean((await varial.isConnected()).isConnected)

export async function connectWallet() {
  const { isConnected } = await varial.isConnected()
  if (!isConnected) throw new Error('No wallet found in this browser. Sign in without a wallet instead, or install Varial (formerly Freighter), set it to Testnet and reload.')
  const access = await varial.requestAccess()
  if (access.error) throw new Error(access.error.message ?? 'Your wallet did not give access.')
  await onTestnet()
  const signer = signerFor(access.address)
  localStorage.setItem(CHOSEN, 'yes')
  return signer
}

/** The wallet connected last time, if it still allows this site. Never opens a prompt. */
export async function reconnectWallet() {
  const chosen = localStorage.getItem(CHOSEN)
  if (!chosen) return null
  if (chosen === 'here') return hasAccount() ? openAccount() : null
  const { address } = await varial.getAddress()
  // Coming back never asks for anything. Signing checks the network again.
  return address ? signerFor(address) : null
}

/** Sign out. An account made here keeps its key, so signing in again opens the same one. */
export const forgetWallet = () => localStorage.removeItem(CHOSEN)

/** Whether an account already has what `getTestMoney` gives. */
export async function isReady(signer) {
  const { usdc, assets } = await holdings(signer.address, market)
  return usdc > 0n && assets[market.assets[0].code].approved
}

/**
 * What a new account needs to start: the account itself, test USDC, room for every asset and some of
 * the first fund. A wallet extension is only asked to sign for what is missing.
 */
export async function getTestMoney(signer, report = () => {}) {
  report('Opening your account…')
  const helper = moneyHelper()
  helper.catch(() => {}) // reported when it is used
  const exists = await server.getAccount(signer.address).then(() => true, () => false)
  if (!exists) await fundWithFriendbot(signer.address)
  const fund = market.assets[0]
  const lines = await missingLines(signer.address, [USDC, ...market.assets.map((a) => assetOf(market, a.code))])
  const locked = !(await holdings(signer.address, market)).assets[fund.code].approved
  const steps = (lines.length ? 1 : 0) + (locked ? 1 : 0)
  let step = 0
  const ask = (what, quiet) => report(signer.local ? quiet : `Approve in your wallet, ${++step} of ${steps}: ${what}…`)
  if (lines.length) {
    ask('add the test funds', 'Getting your account ready…')
    await submit(signer, lines.map((asset) => Operation.changeTrust({ asset })))
  }
  // The two sides use different accounts, so they can run together.
  const sending = sendTestUsdc(signer.address, helper)
  sending.catch(() => {}) // reported below
  if (locked) {
    ask(`unlock ${fund.code}`, 'Adding your test money…')
    await join(signer, fund)
  } else report('Adding your test money…')
  return sending
}

/** The assets this account cannot hold yet. */
async function missingLines(address, assets) {
  const { balances } = await horizon.loadAccount(address)
  return assets.filter((asset) => !balances.some((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer))
}

/** Ask the stand-in approval desk to approve the account. Only the fund with exit rounds comes with units. */
async function join(signer, asset) {
  // A bill is approved by its own contract.
  if (asset.series) return openBill(signer, asset)
  const args = { asset: asset.contract, who: signer.address, amount: asset.contract === market.fund ? STARTER : 0n }
  try {
    return await call(market.gate, 'join', args, signer)
  } catch (error) {
    // The contract server can be a few seconds behind, and not yet know the account can hold the asset.
    if (!signer.local) throw error
    await new Promise((later) => setTimeout(later, 6000))
    if ((await holdings(signer.address, { issuer: market.issuer, assets: [asset] })).assets[asset.code].approved) return null
    return call(market.gate, 'join', args, signer)
  }
}

/** Get the account approved to hold an asset, if it is not yet. Regulated tokens need this before a purchase. */
export async function approve(signer, asset, report = () => {}) {
  const lines = await missingLines(signer.address, [assetOf(market, asset.code)])
  report(signer.local ? 'Setting this fund up for you…' : 'Approve in your wallet: set up this fund…')
  if (lines.length) await submit(signer, lines.map((line) => Operation.changeTrust({ asset: line })))
  return join(signer, asset)
}
