// REAL MONEY. Swapping USDC and Etherfuse's bill tokens on Stellar's MAIN network, through Stellar's
// own exchange. There is no Beeline contract and Beeline never holds anything: the user's wallet
// signs one transaction that either fills at the agreed price or does nothing. NOT AUDITED.
//
// Offers on the exchange are often thin, and a large order would otherwise fill at absurd prices.
// So nothing is offered for signing unless the price is close to what the issuer says the bill is worth.
import { Asset, BASE_FEE, Horizon, Networks, Operation, StrKey, TransactionBuilder } from '@stellar/stellar-sdk'

export const MAINNET = {
  horizon: 'https://horizon.stellar.org',
  passphrase: Networks.PUBLIC,
  usdc: new Asset('USDC', 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'),
  bills: {
    USTRY: new Asset('USTRY', 'GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'),
    CETES: new Asset('CETES', 'GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC')
  }
}

/** How much worse than the issuer's value a price may be. */
export const WORST = 0.015
/** How far the price may move between the quote and the signature. */
const SLIP = 0.003

/** The issuer's own value of one bill, in dollars. */
export async function issuerValue(code) {
  const response = await fetch('https://api.etherfuse.com/lookup/tokens/cost', { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error("Can't check the fair price right now, so nothing can be bought or sold.")
  const value = Number((await response.json())[code]?.token_cost_in_usd)
  if (!(value > 0)) throw new Error("Can't check the fair price right now, so nothing can be bought or sold.")
  return value
}

const describe = (prefix, asset) => asset.isNative()
  ? `${prefix}_asset_type=native`
  : `${prefix}_asset_type=credit_alphanum${asset.getCode().length > 4 ? 12 : 4}&${prefix}_asset_code=${asset.getCode()}&${prefix}_asset_issuer=${asset.getIssuer()}`
const fromRecord = (r) => (r.asset_type === 'native' ? Asset.native() : new Asset(r.asset_code, r.asset_issuer))

/**
 * What `amount` would get now: dollars when buying, bills when selling. `value` is the issuer's
 * price for one bill. `fair` is false when the exchange's price is too far from it.
 */
export async function quote({ net = MAINNET, code, side, amount, value }) {
  if (!/^\d+(\.\d{1,7})?$/.test(amount) || !(Number(amount) > 0)) throw new Error('Enter a number, like 25 or 25.50.')
  const [send, get] = side === 'buy' ? [net.usdc, net.bills[code]] : [net.bills[code], net.usdc]
  const response = await fetch(`${net.horizon}/paths/strict-send?${describe('source', send)}&source_amount=${amount}`
    + `&destination_assets=${get.getCode()}:${get.getIssuer()}`, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error('Stellar did not answer. Try again.')
  const [best] = (await response.json())._embedded.records.sort((a, b) => Number(b.destination_amount) - Number(a.destination_amount))
  if (!best) return null
  const receive = Number(best.destination_amount)
  const each = side === 'buy' ? Number(amount) / receive : receive / Number(amount)
  /** Positive means worse for the user than the issuer's value. */
  const worse = side === 'buy' ? each / value - 1 : 1 - each / value
  return {
    code, side, amount, send, get, receive, each, value, worse,
    fair: worse <= WORST,
    atLeast: (receive * (1 - SLIP)).toFixed(7),
    path: best.path.map(fromRecord)
  }
}

/** Sign and send a quote. `wallet` is `{ address, signTransaction(xdr) }`. */
export async function swap({ net = MAINNET, wallet, order }) {
  if (!order?.fair) throw new Error('That price is too far from fair value.')
  const server = new Horizon.Server(net.horizon)
  const account = await server.loadAccount(wallet.address).catch(() => {
    throw new Error('This wallet has no Stellar account yet. Send it a few XLM first.')
  })
  const line = (asset) => account.balances.find((b) => b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer())
  if (Number(line(order.send)?.balance ?? 0) < Number(order.amount)) {
    throw new Error(`Your wallet does not hold ${order.amount} ${order.send.getCode()}.`)
  }
  const builder = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: net.passphrase })
  if (!line(order.get)) builder.addOperation(Operation.changeTrust({ asset: order.get }))
  builder.addOperation(Operation.pathPaymentStrictSend({
    sendAsset: order.send, sendAmount: order.amount, destination: wallet.address,
    destAsset: order.get, destMin: order.atLeast, path: order.path
  }))
  const signed = await wallet.signTransaction(builder.setTimeout(120).build().toXDR())
  try {
    return (await server.submitTransaction(TransactionBuilder.fromXDR(signed, net.passphrase))).hash
  } catch (error) {
    const codes = error.response?.data?.extras?.result_codes
    const why = codes?.operations?.find((c) => c !== 'op_success') ?? codes?.transaction
    if (why === 'op_under_dest_min' || why === 'op_too_few_offers') throw new Error('The price moved. Nothing was traded. Try again.')
    if (why === 'op_low_reserve') throw new Error('Your wallet needs a little more XLM to hold a new token.')
    throw new Error(why ? `Stellar refused the transaction (${why}). Nothing was traded.` : 'Stellar did not answer. Check your wallet before trying again.')
  }
}

/** What a wallet holds of USDC and each bill, as the network writes it. */
export async function balances({ net = MAINNET, address }) {
  const account = await new Horizon.Server(net.horizon).loadAccount(address).catch(() => {
    throw new Error('This wallet has no Stellar account yet. Send it a few XLM first.')
  })
  const of = (asset) => account.balances.find((b) => b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer())?.balance ?? '0'
  return Object.fromEntries([['USDC', net.usdc], ...Object.entries(net.bills)].map(([code, asset]) => [code, of(asset)]))
}

/** Send bills to another wallet. It cannot be undone, so everything is checked before anything is signed. */
export async function send({ net = MAINNET, wallet, code, amount, to }) {
  if (!/^\d+(\.\d{1,7})?$/.test(amount) || !(Number(amount) > 0)) throw new Error('Enter a number, like 25 or 25.50.')
  if (!StrKey.isValidEd25519PublicKey(to)) throw new Error('That is not a Stellar address. It starts with G and has 56 characters.')
  if (to === wallet.address) throw new Error('That is your own address.')
  const asset = net.bills[code]
  const server = new Horizon.Server(net.horizon)
  const load = (address, missing) => server.loadAccount(address).catch((error) => {
    throw new Error(error.response?.status === 404 ? missing : 'Stellar did not answer. Try again.')
  })
  const line = (account) => account.balances.find((b) => b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer())
  const from = await load(wallet.address, 'Your wallet has no Stellar account yet.')
  if (Number(line(from)?.balance ?? 0) < Number(amount)) throw new Error(`Your wallet does not hold ${amount} ${code}.`)
  if (!line(await load(to, 'No account exists at that address.'))) {
    throw new Error(`That wallet cannot receive ${code} yet. Its owner must add ${code} in their wallet first.`)
  }
  const built = new TransactionBuilder(from, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: net.passphrase })
    .addOperation(Operation.payment({ destination: to, asset, amount })).setTimeout(120).build()
  const signed = await wallet.signTransaction(built.toXDR())
  try {
    return (await server.submitTransaction(TransactionBuilder.fromXDR(signed, net.passphrase))).hash
  } catch (error) {
    const codes = error.response?.data?.extras?.result_codes
    const why = codes?.operations?.[0] ?? codes?.transaction
    throw new Error(why ? `Stellar refused the transfer (${why}). Nothing was sent.` : 'Stellar did not answer. Check your wallet before trying again.')
  }
}

/** The user's Varial (formerly Freighter) wallet, set to the main network. */
export async function mainWallet() {
  const varial = await import('@stellar/freighter-api')
  if (!(await varial.isConnected()).isConnected) throw new Error('Install the Varial wallet (formerly Freighter) to use real money.')
  const access = await varial.requestAccess()
  if (access.error) throw new Error(access.error.message ?? 'Your wallet did not give access.')
  const { onNetwork } = await import('./network.js')
  const { askToSwitch } = await import('./notify.jsx')
  const onMain = () => onNetwork({ wallet: varial, passphrase: Networks.PUBLIC, name: 'Main Net', ask: askToSwitch })
  await onMain()
  return {
    address: access.address,
    async signTransaction(xdr) {
      await onMain()
      const signed = await varial.signTransaction(xdr, { networkPassphrase: Networks.PUBLIC, address: access.address })
      if (signed.error) throw new Error(signed.error.message ?? 'Your wallet did not sign.')
      return signed.signedTxXdr
    }
  }
}
