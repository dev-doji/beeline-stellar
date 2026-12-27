// Handing units of a test fund to another account, as an ordinary Stellar payment.
import { Operation, StrKey } from '@stellar/stellar-sdk'
import { assetOf, decimal, horizon, submit } from '../../shared/testnet.js'
import { market } from './useMarket.js'

/** Refuses early, with a plain reason, when the other account cannot receive this fund. */
export async function transfer(wallet, code, units, to) {
  if (!StrKey.isValidEd25519PublicKey(to)) throw new Error('That is not a Stellar address. It starts with G and has 56 characters.')
  if (to === wallet.address) throw new Error('That is your own address.')
  const asset = assetOf(market, code)
  const account = await horizon.loadAccount(to).catch((error) => {
    if (error.response?.status === 404) throw new Error('No account exists at that address yet.')
    throw error
  })
  const line = account.balances.find((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer)
  if (!line?.is_authorized) throw new Error('That account is not set up for this fund yet. Ask its owner to buy a little of it first.')
  return submit(wallet, [Operation.payment({ destination: to, asset, amount: decimal(units) })])
}
