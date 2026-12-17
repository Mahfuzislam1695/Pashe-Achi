'use client'

import { Check } from 'lucide-react'
import { useId } from 'react'

import { useListbox } from './product-suggest'

/** One quick pick: the text it puts in the box, what it costs or is (`hint`), and whether the box already says it. */
export type Choice = { value: string; hint?: string | undefined; current?: boolean }

/**
 * A text box with quick picks (owner's request): a picked bazar product's quantity box (500 গ্রাম,
 * 1 কেজি, 2 কেজি … each with its price) and variety box (পুকুরের, নদীর … each with its rate). The
 * list opens on focus and stays while typing; typing anything else still works. An ARIA combobox
 * like the item box: ↑/↓ to move, Enter to pick, Esc to close. `alignEnd` opens the list leftwards,
 * for a box near the right edge.
 */
export function ChoiceInput({
  value,
  onChange,
  choices,
  label,
  placeholder,
  alignEnd,
}: {
  value: string
  onChange: (value: string) => void
  choices: Choice[]
  label: string
  placeholder?: string | undefined
  alignEnd?: boolean
}) {
  const listId = useId()
  const { open, setOpen, active, setActive, pick, onKeyDown, reopen } = useListbox<Choice>(choice => onChange(choice.value))
  const shown = open && choices.length > 0
  return (
    <div className="suggest">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="none"
        aria-expanded={shown}
        aria-controls={shown ? listId : undefined}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={event => {
          onChange(event.target.value)
          reopen()
        }}
        onFocus={() => setOpen(true)}
        // A second tap on a focused box (after a pick closed the list) opens it again.
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={event => onKeyDown(event, choices, shown)}
      />
      {shown && (
        <ul className={`suggest-list choice-list${alignEnd ? ' suggest-end' : ''}`} id={listId} role="listbox" aria-label={label}>
          {choices.map((choice, index) => (
            <li
              key={choice.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={[index === active ? 'active' : '', choice.current ? 'current' : ''].filter(Boolean).join(' ') || undefined}
              // Before the box loses focus, which would close the list.
              onMouseDown={event => {
                event.preventDefault()
                pick(choice)
              }}
              onMouseEnter={() => setActive(index)}
            >
              <strong>{choice.value}</strong>
              {choice.hint && <span className="choice-price">{choice.hint}</span>}
              <Check className="choice-check" size={14} aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
