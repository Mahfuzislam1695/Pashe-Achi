'use client'

import { type RefObject, useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/**
 * What every sheet and pop-up does while it is on screen: it takes the focus and keeps Tab inside,
 * Escape closes it, the page behind doesn't scroll, and the focus goes back to what opened it.
 * Call it in a component that is mounted only while open; `dialogRef` is its `role="dialog"` element.
 */
export function useModal(dialogRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return onCloseRef.current()
      const dialog = dialogRef.current
      if (event.key !== 'Tab' || !dialog) return
      const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(element => element.offsetParent !== null)
      const [first, last] = [stops[0], stops.at(-1)]
      const at = document.activeElement
      const leaving = !dialog.contains(at) || at === (event.shiftKey ? first : last) || (event.shiftKey && at === dialog)
      if (!first || !last || !leaving) return
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [])
}
