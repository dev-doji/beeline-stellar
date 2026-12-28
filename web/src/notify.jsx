// The app's pop-up notifications: one place for how they look and how long they stay.
import { toast } from 'react-toastify'
import { txLink } from '../../shared/testnet.js'

const message = (text, link) => (
  <span>
    {text}
    {link && <a href={link} target="_blank" rel="noreferrer">View receipt</a>}
  </span>
)

/**
 * Shows that something is under way. The same pop-up then says how it ended:
 * `progress` changes what it says, `done` and `failed` finish it.
 */
let last
export function working(text) {
  if (last !== undefined) toast.dismiss(last) // only the newest action needs saying
  const id = toast.loading(message(text))
  last = id
  const end = (type, render, autoClose) =>
    toast.update(id, { type, render, autoClose, isLoading: false, closeButton: true, closeOnClick: false, draggable: true, role: type === 'error' ? 'alert' : 'status' })
  return {
    progress: (next) => toast.update(id, { render: message(next) }),
    // A receipt is worth reading, so it stays a little longer.
    done: (result, hash) => end('success', message(result, hash && txLink(hash)), hash ? 7_000 : 5_000),
    failed: (why) => end('error', message(why), 10_000)
  }
}

/** A real-money receipt stays until the person closes it. */
export const realReceipt = (text, link) => toast.success(message(text, link), { autoClose: false, closeOnClick: false })

/** Stays up while the wallet is on the wrong network. Returns a way to take it down. */
export function askToSwitch(text, closedByPerson) {
  const id = toast.info(message(text), { autoClose: false, closeOnClick: false, onClose: closedByPerson })
  return () => toast.dismiss(id)
}
