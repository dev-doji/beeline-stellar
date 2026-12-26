import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from './ui.jsx'

/** A button that opens a list to pick from, in place of the browser's own select box. */
export function Dropdown({ label, value, options, onChange, placeholder = 'Choose', className = '' }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const root = useRef(null)
  const button = useRef(null)
  const list = useRef(null)
  const typed = useRef({ text: '', when: 0 })
  const id = useId()
  const chosen = options.find((o) => o.value === value)

  const show = () => {
    setAt(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    button.current.focus()
  }
  const pick = (option) => {
    onChange(option.value)
    close()
  }
  useEffect(() => {
    if (open) list.current.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (open) list.current.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [open, at])

  const onKey = (event) => {
    const last = options.length - 1
    const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[event.key]
    if (to !== undefined) setAt(to)
    else if (event.key === 'Enter' || event.key === ' ') pick(options[at])
    else if (event.key === 'Escape') close()
    else if (event.key === 'Tab') return setOpen(false)
    else if (event.key.length === 1) {
      // typing the first letters jumps to the matching choice
      const now = Date.now()
      const text = (now - typed.current.when < 700 ? typed.current.text : '') + event.key.toLowerCase()
      typed.current = { text, when: now }
      const found = options.findIndex((o) => o.label.toLowerCase().startsWith(text))
      if (found >= 0) setAt(found)
    } else return
    event.preventDefault()
  }

  return (
    <div className={`dropdown ${className}`} ref={root} onBlur={(e) => !root.current.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" className="drop-button" ref={button} aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${label}: ${chosen?.label || placeholder}`} onClick={() => (open ? close() : show())}
        onKeyDown={(e) => (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.preventDefault(), show())}>
        {chosen?.mark && <span className="mark" aria-hidden="true">{chosen.mark}</span>}
        <span className="drop-text">{chosen?.label || placeholder}</span>
        <Icon name="chevron" />
      </button>
      {open && (
        <ul className="menu" role="listbox" tabIndex={-1} ref={list} aria-label={label} aria-activedescendant={`${id}-${at}`} onKeyDown={onKey}>
          {options.map((option, i) => (
            <li key={option.value} id={`${id}-${i}`} role="option" aria-selected={option.value === value}
              className={i === at ? 'at' : undefined} onMouseMove={() => i !== at && setAt(i)} onClick={() => pick(option)}>
              {option.mark && <span className="mark" aria-hidden="true">{option.mark}</span>}
              <span>{option.label}</span>
              {option.value === value && <Icon name="check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
