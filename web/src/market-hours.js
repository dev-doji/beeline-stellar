// Whether the US stock market is open: weekdays 9:30 to 16:00 in New York, except exchange holidays.
// Early closing days are not marked. Beeline's test market trades at any hour.
const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'
])

export function usMarketOpen(at = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(at).map((p) => [p.type, p.value]))
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun' || HOLIDAYS.has(`${parts.year}-${parts.month}-${parts.day}`)) return false
  const minutes = Number(parts.hour) * 60 + Number(parts.minute)
  return minutes >= 570 && minutes < 960
}
