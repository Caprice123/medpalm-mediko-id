import { useMemo, useState } from 'react'
import { useSelector, shallowEqual } from 'react-redux'
import { useMentions, buildMentionOptions } from '../../../../../hooks/useMentions'

export const useChatComposer = ({ onSend, isStreaming }) => {
  const [value, setValue] = useState('')

  const sections = useSelector(state => state.skripsiV2.sections, shallowEqual)
  const hasCase = useSelector(state => Boolean(state.skripsiV2.currentSet?.caseText))
  const hasCitations = useSelector(state => state.skripsiV2.citations.length > 0)

  // The same "@" as the draft modal and the Diagram Builder. It sits beside the
  // context bar rather than replacing it: a question that names a section is
  // the common case, and the bar is for attaching something to every question
  // in the tab.
  const mentionOptions = useMemo(() => buildMentionOptions({
    hasCase,
    hasCitations,
    sections,
  }), [hasCase, hasCitations, sections])

  const mention = useMentions({ options: mentionOptions, text: value, setText: setValue })

  // The composer is blocked while an answer is still arriving — one question
  // at a time per tab.
  const canSend = Boolean(value.trim()) && !isStreaming

  const submit = () => {
    if (!canSend) return

    // The student's own words go up, "@" and all: the message stored and shown
    // in the thread is what they wrote, and the backend is what spells the
    // labels out for the model.
    onSend(value.trim(), mention.payload)
    setValue('')
    mention.close()
  }

  // Enter sends, Shift+Enter breaks the line — unless the "@" menu is open, in
  // which case Enter belongs to the menu and picks the highlighted row.
  const handleKeyDown = (event) => {
    if (mention.handleKeyDown(event)) return
    if (event.key !== 'Enter' || event.shiftKey) return

    event.preventDefault()
    submit()
  }

  return {
    value,
    canSend,
    mention,
    handleChange: (event) => mention.write(event.target.value),
    handleKeyDown,
    submit,
  }
}
