// The text side of the "@" menu in the prompt box.
//
// Worth its own file for one reason: a section title has spaces in it. So the
// query the student is typing cannot stop at the first space, and the label
// that lands in the prompt can never be tokenised back out of the text. The
// menu is therefore the only thing that decides what gets attached — it ticks
// the context picker directly — and what stays in the text is a label for the
// student to read.
const TRAILING_MENTION = /(^|\s)@([^@\n]*)$/

/**
 * The mention query being typed, or null when the student is not in one.
 *
 * Only a trailing "@" counts. The caret sits at the end of the box in
 * practically every real use, and reading the true caret position would need a
 * ref the common Textarea does not forward.
 *
 * shortcut: no caret tracking, so an "@" typed into the middle of a sentence
 * already written opens nothing. Forward a ref from Textarea if that is asked
 * for.
 */
export const findMentionQuery = (text) => {
  const match = TRAILING_MENTION.exec(String(text ?? ''))
  return match ? match[2] : null
}

/**
 * Swaps the half-typed "@kas" for the chosen "@Kasus ", keeping whatever came
 * before it. The trailing space is what closes the menu after a pick.
 */
export const insertMention = (text, label) => (
  String(text ?? '').replace(TRAILING_MENTION, `$1@${label} `)
)

/**
 * Matched against the whole label rather than word by word, because a title is
 * one string to the student: "@tinjauan pus" still has to find "Tinjauan
 * Pustaka".
 */
export const matchesMentionQuery = (label, query) => (
  String(label).toLowerCase().includes(String(query ?? '').trim().toLowerCase())
)
