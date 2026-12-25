/** What the app knows about each asset beyond the chain. */

/** The exchange symbol whose real market history is shown for a test stock token. */
export const TICKERS = { tTSLA: 'NASDAQ:TSLA', tAAPL: 'NASDAQ:AAPL', tNVDA: 'NASDAQ:NVDA' }

/** What each test fund stands for. These mixes are made up: the funds hold nothing. */
export const HOLDINGS = {
  BEQ: [
    { key: 'tAAPL', name: 'Apple', weight: 40 },
    { key: 'tNVDA', name: 'Nvidia', weight: 35 },
    { key: 'tTSLA', name: 'Tesla', weight: 25 }
  ],
  BTBILL: [
    { key: 'Treasury Bills', name: 'US Treasury bills, up to 1 year', weight: 80 },
    { key: 'Treasury Notes', name: 'US Treasury notes, 2 to 10 years', weight: 20 }
  ]
}
