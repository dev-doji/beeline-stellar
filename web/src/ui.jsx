/** Small shared pieces: line icons and the round badge for an asset. */
const PATHS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  markets: 'M5 20V11M12 20V4M19 20v-6',
  exit: 'M14 4h6v16h-6M4 12h11M11 8l4 4-4 4',
  portfolio: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  book: 'M5 5h14v14H5zM9 9h6M9 13h6',
  code: 'M9 8l-5 4 5 4M15 8l5 4-5 4',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.5 19 19M19 5l-1.500 1.500M6.5 17.5 5 19',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.5 4a8.500 8.500 0 1 0 10.500 10.500z',
  swap: 'M8 4v16M8 20l-4-4M16 20V4M16 4l4 4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5',
  check: 'M6 12.5l4 4 8-9',
  chevron: 'M7 10l5 5 5-5',
  listings: 'M4 9l1-5h14l1 5M5 9v11h14V9M4 9h16M10 20v-6h4v6',
  bills: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
  borrow: 'M12 4v10M8 10l4 4 4-4M5 20h14',
  earn: 'M12 20V10M8 14l4-4 4 4M5 4h14',
  earning: 'M12 20V10M8 14l4-4 4 4M5 4h14',
  locked: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  owed: 'M12 4v10M8 10l4 4 4-4M5 20h14',
  total: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zm0 0V6a2 2 0 0 1 2-2h10M16 13.5h.01',
  cash: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6.5 12h.01M17.5 12h.01',
  funds: 'M4 4v16h16M8 15l4-4 3 3 5-6',
  selling: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  up: 'M7 17L17 7M9 7h8v8',
  down: 'M12 5v14M6 13l6 6 6-6'
}

export const Icon = ({ name }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export const Coin = ({ code }) => (
  <span className={`coin ${code.toLowerCase().replace(' ', '-')}`} aria-hidden="true">{code === 'USDC' ? '$' : code.replace(/^t(?=[A-Z])|^Treasury /, '')[0]}</span>
)
