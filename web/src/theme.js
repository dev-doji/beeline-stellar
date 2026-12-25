/** Light or dark. The page sets it before drawing (trade/index.html); this switches it. */
import { useEffect, useState } from 'react'

const read = () => document.documentElement.dataset.theme ?? 'light'

export function useTheme() {
  const [theme, setTheme] = useState(read)
  useEffect(() => {
    const change = () => setTheme(read())
    window.addEventListener('themechange', change)
    return () => window.removeEventListener('themechange', change)
  }, [])
  const toggle = () => {
    const next = read() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('beeline-theme', next)
    } catch {
      // storage is switched off: the choice lasts until the page is closed
    }
    window.dispatchEvent(new Event('themechange'))
  }
  return [theme, toggle]
}
