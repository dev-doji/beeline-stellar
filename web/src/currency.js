// Show dollar amounts in the reader's own money as well. Trading stays in digital dollars: this is
// only an estimate, at a rate from https://www.exchangerate-api.com, fetched at most twice a day.
import { useSyncExternalStore } from 'react'

export const CURRENCIES = {
  USD: ['US dollar', 'en-US'], NGN: ['Naira', 'en-NG'], GHS: ['Cedi', 'en-GH'], KES: ['Kenyan shilling', 'en-KE'],
  ZAR: ['Rand', 'en-ZA'], GBP: ['Pound', 'en-GB'], EUR: ['Euro', 'en-IE']
}
const REGIONS = { NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', GB: 'GBP', DE: 'EUR', FR: 'EUR', IE: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR' }
const CHOSEN = 'beeline-currency'
const SAVED = 'beeline-rates'

const listeners = new Set()
const changed = () => listeners.forEach((tell) => tell())

const stored = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

function guess() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (zone === 'Africa/Lagos') return 'NGN' // many phones in Nigeria are set to US English
  return REGIONS[navigator.language.split('-')[1]] ?? 'USD'
}

let code = stored(CHOSEN) ?? guess()
let rates = stored(SAVED)

async function load() {
  if (rates && Date.now() - rates.at < 12 * 3600_000) return
  try {
    const found = await (await fetch('https://open.er-api.com/v6/latest/USD')).json()
    if (found.result !== 'success') return
    rates = { at: Date.now(), of: found.rates }
    localStorage.setItem(SAVED, JSON.stringify(rates))
    changed()
  } catch {
    // no rate: amounts are shown in dollars only
  }
}
load()

export function setCurrency(next) {
  code = next
  localStorage.setItem(CHOSEN, JSON.stringify(next))
  changed()
}

const subscribe = (tell) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}
export const useCurrency = () => useSyncExternalStore(subscribe, () => code)

/** A function giving "about ₦69,000" for an amount in dollar units, or null in dollars or with no rate. */
export function useLocal() {
  const chosen = useCurrency()
  useSyncExternalStore(subscribe, () => rates?.at)
  return (units) => {
    const rate = rates?.of[chosen]
    if (chosen === 'USD' || !rate || units === undefined || units === null) return null
    const value = (Number(units) / 1e7) * rate
    const text = new Intl.NumberFormat(CURRENCIES[chosen][1], { style: 'currency', currency: chosen, maximumFractionDigits: value >= 1000 ? 0 : 2 }).format(value)
    return `about ${text}`
  }
}
