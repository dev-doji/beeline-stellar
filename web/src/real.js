/** The real fund tokens on Stellar mainnet, read from Stellar's public server. Read only. */
import { REAL } from './assets.js'

const MAINNET = 'https://horizon.stellar.org'
/** Each fund's own issuing account, from WisdomTree's stellar.toml. */
const ISSUERS = {
  SPXU: 'GDJBVX3QA5HJPBSAU5VIX2W6MC37NU4UFXPKEGK42SJCYN6AEQ4Z6COM',
  TECH: 'GDSAW27GPR7EWKPTFDPGN2WWZYUHBFKVDBLOUUEKSNKHID4ZWUVOBF5R',
  EQTY: 'GAKODZFS4MV36JGDTULJACWJKBJCO33CJTVTWSQFSUV7XLZJNXTDH6D6',
  LNGV: 'GAHOGWBAWNIKESGNNW7Y7JU5KL54HIEHJGY6Y5QLY6YR3J7WZIDHLC6D'
}
const USDC = 'buying_asset_type=credit_alphanum4&buying_asset_code=USDC&buying_asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'

const get = async (path) => {
  const response = await fetch(MAINNET + path)
  if (!response.ok) throw new Error(`Stellar answered ${response.status}`)
  return response.json()
}

async function one(code) {
  const issuer = ISSUERS[code]
  const [assets, book] = await Promise.all([
    get(`/assets?asset_code=${code}&asset_issuer=${issuer}`),
    get(`/order_book?selling_asset_type=credit_alphanum4&selling_asset_code=${code}&selling_asset_issuer=${issuer}&${USDC}&limit=200`)
  ])
  const asset = assets._embedded.records[0]
  return {
    holders: asset.accounts.authorized,
    approvalNeeded: asset.flags.auth_required,
    offers: book.asks.length + book.bids.length,
    link: `https://stellar.expert/explorer/public/asset/${code}-${issuer}`
  }
}

let saved
/** `{ tSPXU: { holders, approvalNeeded, offers, link }, … }`, asked for once per visit. */
export function realFunds() {
  saved ??= Promise.all(Object.entries(REAL).map(async ([test, { code }]) => [test, await one(code)]))
    .then(Object.fromEntries)
  saved.catch(() => { saved = undefined })
  return saved
}
