// Save the Central Bank of Nigeria's Treasury bill auction results for the app. The bank's
// server does not let browsers read them directly.  Run: node scripts/ngbills.mjs
import { writeFileSync } from 'node:fs'

const SOURCE = 'https://www.cbn.gov.ng/api/GetAllSecurities?format=json'
const response = await fetch(SOURCE)
if (!response.ok) throw new Error(`The Central Bank answered ${response.status}.`)
const rows = JSON.parse((await response.text()).replace(/^\uFEFF/, ''))

const tenors = { 91: {}, 182: {}, 364: {} }
const bills = rows
  .filter((r) => r.securityType === 'NTB')
  .map((r) => ({ time: Date.parse(`${r.auctionDate.replaceAll('-', ' ')} UTC`), days: parseInt(r.tenor, 10), rate: Number(r.rate) }))
  .filter((r) => r.time && r.rate > 0 && r.rate < 100)
  .sort((a, b) => a.time - b.time)
for (const { time, days, rate } of bills) {
  // One point a month: the last auction in it. Old auctions used tenors a day or two off.
  const tenor = [91, 182, 364].find((t) => Math.abs(days - t) <= 3)
  const date = new Date(time).toISOString().slice(0, 10)
  if (tenor) tenors[tenor][date.slice(0, 7)] = { date, rate }
}
const series = Object.fromEntries(Object.entries(tenors).map(([t, months]) => [t, Object.values(months).slice(-120)]))
for (const [t, points] of Object.entries(series)) {
  if (points.length < 12) throw new Error(`Too few ${t}-day results (${points.length}). Has the bank changed its format?`)
  console.log(`${t}-day: ${points.length} months, latest ${points.at(-1).rate}% on ${points.at(-1).date}`)
}
writeFileSync(new URL('../web/src/ng-bills.json', import.meta.url), JSON.stringify(series) + '\n')
