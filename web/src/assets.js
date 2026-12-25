/** What the app knows about each asset beyond the chain. */

/**
 * The real fund token on Stellar mainnet that each test token copies, as listed in
 * https://stellar.wisdomtree.com/.well-known/stellar.toml, and the fund's market symbol.
 * Beeline has no tie to WisdomTree and cannot trade the real tokens.
 */
export const REAL = {
  tSPXU: { code: 'SPXU', ticker: 'SPXUX', name: 'WisdomTree 500 Digital Fund' },
  tTECH: { code: 'TECH', ticker: 'TECHX', name: 'WisdomTree Technology & Innovation 100 Digital Fund' },
  tEQTY: { code: 'EQTY', ticker: 'EQTYX', name: 'WisdomTree Siegel Global Equity Digital Fund' },
  tLNGV: { code: 'LNGV', ticker: 'LNGVX', name: 'WisdomTree Siegel Longevity Digital Fund' }
}
