// Etherfuse's government bill tokens on Stellar's MAIN network: real assets, real offers. Read only.
// Beeline has no tie to Etherfuse. Figures come from Stellar's public server.
const MAINNET = 'https://horizon.stellar.org'
const ISSUER = 'GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'
const USDC_ISSUER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'
const usdc = (side) => `${side}_asset_type=credit_alphanum4&${side}_asset_code=USDC&${side}_asset_issuer=${USDC_ISSUER}`
const bill = (side, code) => `${side}_asset_type=credit_alphanum12&${side}_asset_code=${code}&${side}_asset_issuer=${ISSUER}`

export const BILLS = [
  { code: 'USTRY', title: 'US Treasury bills', about: 'Lending to the US government for a short time.' },
  { code: 'CETES', title: 'Mexican government bills', about: "Lending to Mexico's government. Priced in pesos, so it moves with the peso." }
]

const get = async (path) => {
  const response = await fetch(MAINNET + path, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error('Stellar did not answer.')
  return response.json()
}

export const billLink = (code) => `https://stellar.expert/explorer/public/asset/${code}-${ISSUER}`

/** Price, how it moved over six months, holders, and everyone offering to buy it right now. */
export async function readBill(code) {
  const now = Date.now()
  const [book, asset, weeks] = await Promise.all([
    get(`/order_book?${bill('selling', code)}&${usdc('buying')}&limit=200`),
    get(`/assets?asset_code=${code}&asset_issuer=${ISSUER}`),
    get(`/trade_aggregations?${bill('base', code)}&${usdc('counter')}&resolution=604800000&start_time=${now - 183 * 864e5}&end_time=${now}&limit=40`)
  ])
  // Offers to buy are quoted in USDC.
  const bids = book.bids.map(({ price, amount }) => ({ price: Number(price), usdc: Number(amount) }))
  const price = bids.length && book.asks.length ? (bids[0].price + Number(book.asks[0].price)) / 2 : null
  const first = weeks._embedded.records[0]
  return {
    price,
    bids,
    buyers: bids.reduce((sum, b) => sum + b.usdc, 0),
    change: price && first ? (price / Number(first.close) - 1) * 100 : null,
    holders: asset._embedded.records[0]?.accounts.authorized ?? null
  }
}

/** Sell `dollars` worth into the offers that are there: what comes back, and what could not be sold. */
export function sellNow(bill_, dollars) {
  let units = dollars / bill_.price
  let got = 0
  for (const { price, usdc: room } of bill_.bids) {
    const take = Math.min(units, room / price)
    got += take * price
    units -= take
    if (units <= 1e-9) break
  }
  const unsold = units * bill_.price
  const sold = dollars - unsold
  return { got, unsold, cost: sold > 0 ? (1 - got / sold) * 100 : 0 }
}
