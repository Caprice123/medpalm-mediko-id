import { useMemo, useRef, useState } from 'react'
import { findMentionQuery, insertMention, matchesMentionQuery } from '../utils/mentions'

// The "@" menu, wherever a student writes a prompt.
//
// Three boxes have one now — the draft/rewrite modal, the Diagram Builder's
// prompt and the AI Chat tab — and they differ only in what may be mentioned.
// So the list of options is the argument, and everything else (what the menu
// shows, what the arrow keys do, which mentions are attached) is the same code
// in all three. Attaching is decided by the text itself, so deleting
// "@2.2 Tinjauan Pustaka" from the sentence detaches it too.
export const useMentions = ({ options, text, setText }) => {
  // The query being typed, or null when the menu is closed.
  const [query, setQuery] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)

  // Mirrored in a ref because the common Textarea is memoised on its value: an
  // arrow key moves the highlight without changing the text, so the onKeyDown
  // the textarea is still holding closes over a stale index. The ref is what
  // Enter reads, so it picks the row that is actually highlighted.
  const activeRef = useRef(0)

  const moveActive = (index) => {
    activeRef.current = index
    setActiveIndex(index)
  }

  const close = () => {
    setQuery(null)
    moveActive(0)
  }

  // Read back out of the prompt rather than kept in a list of its own.
  //
  // shortcut: two sections sharing a title attach together, since the text says
  // the title and not which one. Rename one, or carry ids in the text, if that
  // ever bites.
  const mentions = useMemo(
    () => options.filter(option => text.includes(`@${option.label}`)),
    [options, text],
  )

  const matches = useMemo(() => (
    query === null ? [] : options.filter(option => matchesMentionQuery(option.label, query))
  ), [query, options])

  // Typing is what opens and closes the menu: the query is whatever trails the
  // last "@", and null means there is none.
  const write = (value) => {
    setText(value)
    setQuery(findMentionQuery(value))
    moveActive(0)
  }

  // Picking from the menu closes it rather than re-reading the text: the label
  // just inserted would otherwise be read back as a query that matches itself.
  const pick = (option) => {
    setText(insertMention(text, option.label))
    close()
  }

  // The chip row, for a student who would rather not type "@" at all. Clicking
  // an attached one takes it back out of the sentence.
  const toggle = (option) => {
    const token = `@${option.label}`

    // Written straight through setText rather than through write(): the text
    // now ends in "@Label ", which reads back as a mention query and would pop
    // the menu open on top of the chip that was just clicked.
    setText(text.includes(token)
      ? text.split(token).join('').replace(/ {2,}/g, ' ').trim()
      : (text ? `${text.trimEnd()} ${token} ` : `${token} `))

    close()
  }

  const handleKeyDown = (event) => {
    if (query === null || matches.length === 0) return false

    if (event.key === 'Escape') {
      close()
      return true
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (matches.length === 0) return true

      const step = event.key === 'ArrowDown' ? 1 : matches.length - 1
      moveActive((activeRef.current + step) % matches.length)
      return true
    }

    if ((event.key === 'Enter' || event.key === 'Tab') && matches.length > 0) {
      event.preventDefault()
      pick(matches[Math.min(activeRef.current, matches.length - 1)])
      return true
    }

    return false
  }

  return {
    mentions,
    matches,
    // Nothing left to pick means the student is writing prose again, not
    // choosing — so the menu goes rather than hanging over the box saying it
    // found nothing.
    //
    // This is also what closes it after a space. A section title has spaces in
    // it ("2.2 Tinjauan Pustaka"), so the query cannot stop at the first one;
    // "@" followed by a word that matches no label simply stops matching, and
    // that is the same signal. Backspacing to something that matches again
    // reopens it, because the query is re-read from the text on every
    // keystroke.
    isMenuOpen: query !== null && matches.length > 0,
    activeIndex,
    setActiveIndex: moveActive,
    write,
    pick,
    toggle,
    close,
    handleKeyDown,
    // What the request carries: type, label and section id, nothing else.
    payload: mentions.map(({ type, label, sectionId }) => ({ type, label, sectionId })),
  }
}

/**
 * Everything a student may point at, in the order the menu lists it.
 *
 * `allowCitations` is false in draft mode only: a draft's sources are numbered
 * 1..n and renumbered when it is applied, so a marker the model copied out of
 * the existing reference list would be rewritten to point at one of the
 * draft's own sources instead — the wrong paper, silently.
 */
export const buildMentionOptions = ({
  hasCase,
  hasCitations,
  sections = [],
  allowCitations = true,
  currentSectionId = null,
}) => {
  const options = []

  if (hasCase) options.push({ type: 'case', label: 'Kasus PBL', kind: 'kasus', sectionId: null })

  if (hasCitations && allowCitations) {
    options.push({ type: 'citations', label: 'Daftar referensi', kind: 'referensi', sectionId: null })
  }

  for (const section of sections) {
    if (!section.title) continue

    options.push({
      type: 'section',
      label: section.title,
      sectionId: section.id,
      kind: section.id === currentSectionId ? 'bagian ini' : 'bagian',
    })
  }

  return options
}
