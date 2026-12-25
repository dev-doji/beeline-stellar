/** Small shared pieces: line icons and the round badge for an asset. */
const PATHS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  markets: 'M5 20V11M12 20V4M19 20v-6',
  exit: 'M14 4h6v16h-6M4 12h11M11 8l4 4-4 4',
  portfolio: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  book: 'M5 5h14v14H5zM9 9h6M9 13h6',
  code: 'M9 8l-5 4 5 4M15 8l5 4-5 4',
  swap: 'M8 4v16M8 20l-4-4M16 20V4M16 4l4 4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5',
  check: 'M6 12.5l4 4 8-9',
  up: 'M7 17L17 7M9 7h8v8',
  down: 'M12 5v14M6 13l6 6 6-6'
}

export const Icon = ({ name }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export const Coin = ({ code }) => (
  <span className={`coin ${code.toLowerCase().replace(' ', '-')}`} aria-hidden="true">{code === 'USDC' ? '$' : code.replace(/^t(?=[A-Z])|^Treasury /, '')[0]}</span>
)
