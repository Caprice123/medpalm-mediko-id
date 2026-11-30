import { useLayoutEffect, useRef, useState } from 'react'

// How much of the menu has to fit before it is worth putting below the box.
const MIN_VISIBLE = 120

/**
 * Below the prompt box, or above it.
 *
 * Fixed upward before, which is right in the draft dialog — its box sits near
 * the bottom of the screen — and wrong everywhere else: in the Diagram Builder
 * the box is near the top of a panel that clips its overflow, so the list was
 * cut off against the panel's edge with no way to reach the rest.
 *
 * Measured rather than guessed per call site, because the same box moves: the
 * diagram panel scrolls, and a prompt box halfway down the page has room below
 * until it does not.
 */
export const useMentionMenu = (dependency) => {
  const ref = useRef(null)
  const [placement, setPlacement] = useState('bottom')

  // Layout effect, not an effect: this runs between the menu being painted and
  // the browser showing it, so it never appears below and jumps above.
  useLayoutEffect(() => {
    const menu = ref.current
    const anchor = menu?.parentElement
    if (!menu || !anchor) return

    const box = anchor.getBoundingClientRect()
    const needed = menu.offsetHeight

    const below = window.innerHeight - box.bottom
    const above = box.top

    // Below unless it genuinely does not fit there and fits better above.
    setPlacement(below >= needed || below >= MIN_VISIBLE || below >= above ? 'bottom' : 'top')
  }, [dependency])

  return { ref, placement }
}
