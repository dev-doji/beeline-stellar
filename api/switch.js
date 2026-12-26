// The only place that talks to Switch (onswitch.xyz), so its key never reaches a browser.
// Served at /desk/switch: on usebeeline.xyz, /api belongs to the older app.
// Sandbox only: this site has no sign-in, so a live key here would let any visitor create real
// payments on the account. The live key is deliberately not read.
const HOST = 'https://api.onswitch.xyz'
const ASSET = 'stellar:usdc'
const NIGERIA = { country: 'NG', currency: 'NGN', channel: 'BANK' }
export const LIMIT = 1000

class Refused extends Error {}

const need = (ok, message) => {
  if (!ok) throw new Refused(message)
}
const amountOf = (value) => {
  const amount = Number(value)
  need(Number.isFinite(amount) && amount > 0 && amount <= LIMIT, `Enter an amount up to $${LIMIT}.`)
  return Math.round(amount * 100) / 100
}
const bankOf = ({ bank, account }) => {
  need(/^\w{2,12}$/.test(String(bank ?? '')), 'Choose a bank.')
  need(/^\d{10}$/.test(String(account ?? '')), 'A Nigerian account number has 10 digits.')
  return { bank_code: String(bank), account_number: String(account) }
}

async function ask(key, path, body) {
  const response = await fetch(HOST + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-service-key': key, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  })
  const reply = await response.json().catch(() => null)
  need(response.ok && reply?.success, reply?.message || 'Switch could not do that just now.')
  return Array.isArray(reply.data) && path.startsWith('/offramp') ? reply.data[0] : reply.data
}

/** What the browser is allowed to ask for. Nothing else is passed on to Switch. */
const ACTIONS = {
  banks: async (key) => ({
    banks: (await ask(key, '/institution?country=NG&currency=NGN&channel=BANK')).map(({ code, name }) => ({ code, name }))
  }),
  name: async (key, input) => {
    const data = await ask(key, '/institution/lookup', { country: 'NG', beneficiary: bankOf(input) })
    return { name: data.account_name }
  },
  quote: async (key, input) => {
    const data = await ask(key, '/offramp/quote', { ...NIGERIA, asset: ASSET, amount: amountOf(input.amount) })
    return { rate: data.rate, receive: data.destination?.amount }
  },
  cashOut: async (key, input) => {
    const holder = String(input.holder ?? '').trim()
    need(holder.length > 1 && holder.length < 100, 'Check the account name first.')
    const data = await ask(key, '/offramp/initiate', {
      ...NIGERIA,
      asset: ASSET,
      amount: amountOf(input.amount),
      beneficiary: { ...bankOf(input), holder_name: holder, holder_type: 'INDIVIDUAL' }
    })
    // The deposit address is left out on purpose: sandbox payments must never be paid for real.
    return { reference: data.reference, status: data.status, receive: data.destination?.amount }
  },
  arrived: async (key, input) => {
    need(/^[\w-]{8,64}$/.test(String(input.reference ?? '')), 'Unknown payment.')
    const data = await ask(key, '/payment/confirm', { reference: input.reference })
    return { status: data?.status ?? 'PROCESSING' }
  }
}

export async function answer(input, key) {
  if (input?.action === 'ready') return [200, { ready: Boolean(key) }]
  if (!key) return [503, { error: 'Cash out is not switched on.' }]
  if (!Object.hasOwn(ACTIONS, input?.action ?? '')) return [400, { error: 'Unknown request.' }]
  try {
    return [200, await ACTIONS[input.action](key, input)]
  } catch (error) {
    if (error instanceof Refused) return [400, { error: error.message }]
    return [502, { error: 'Switch could not be reached. Try again.' }]
  }
}

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).json({ error: 'Use POST.' })
  const [status, body] = await answer(request.body, process.env.SWITCH_SANDBOX_KEY?.trim())
  response.status(status).json(body)
}
