/** What the app knows about each asset beyond the chain. */

/**
 * The real fund token on Stellar mainnet that each test token copies, as listed in
 * https://stellar.wisdomtree.com/.well-known/stellar.toml, and the fund's market symbol.
 * Beeline has no tie to WisdomTree and cannot trade the real tokens.
 * `title` and `about` are our own plain words for it.
 */
export const REAL = {
  tSPXU: { code: 'SPXU', ticker: 'SPXUX', name: 'WisdomTree 500 Digital Fund', title: 'US 500', about: 'About 500 of the largest companies in the US.' },
  tTECH: { code: 'TECH', ticker: 'TECHX', name: 'WisdomTree Technology & Innovation 100 Digital Fund', title: 'Tech 100', about: 'About 100 technology and innovation companies.' },
  tEQTY: { code: 'EQTY', ticker: 'EQTYX', name: 'WisdomTree Siegel Global Equity Digital Fund', title: 'World stocks', about: 'Companies from around the world.' },
  tLNGV: { code: 'LNGV', ticker: 'LNGVX', name: 'WisdomTree Siegel Longevity Digital Fund', title: 'Longevity', about: 'A stock fund with a longevity theme.' }
}

/** A fund's plain name. Anything else keeps its code. */
export const titleOf = (code) => REAL[code]?.title ?? ({ USDC: 'Cash', tNTB27: 'Nigeria bill (test)' }[code] ?? code)
