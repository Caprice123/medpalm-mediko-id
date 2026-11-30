import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector, shallowEqual } from 'react-redux'
import { generateDiagram } from '@store/skripsi/v2'
import { actions as commonActions } from '@store/common/reducer'
import { useMentions, buildMentionOptions } from '../../../../../hooks/useMentions'

// The chips above the box. Each one is the opening of a sentence, not a
// finished prompt: it lands in the textarea for the student to finish, because
// the half that decides whether the diagram is any good — the topic, and where
// the flow starts and stops — is the half only they know.
//
// They are phrased to lead into that: "dari ... sampai ..." is what keeps a
// model from wandering past the end of the diagram, and "percabangan" is what
// makes it use decision shapes rather than a straight chain.
export const QUICK_PROMPTS = [
  { label: 'Patofisiologi', text: 'Flowchart patofisiologi ' },
  { label: 'Alur diagnosis', text: 'Diagram alur diagnosis ' },
  { label: 'Tatalaksana', text: 'Diagram alur tatalaksana ' },
  { label: 'Mekanisme obat', text: 'Flowchart mekanisme kerja ' },
  { label: 'Komplikasi', text: 'Diagram alur komplikasi ' },
  { label: '…dari X sampai Y', text: ', dari  sampai ', append: true },
  { label: '…dengan percabangan', text: ', dengan percabangan berdasarkan ', append: true },
  { label: '…dari kasus ini', text: ' pada pasien di kasus ini', append: true },
]

// One diagram's page: the prompt that made it, what the prompt is allowed to
// read from the report, and the editor below.
//
// The prompt box starts filled with the prompt this diagram was generated
// from, so "generate ulang" means adjusting a wording the student can see
// rather than retyping it from memory. On a brand new diagram it starts empty.
export const useDiagramDetail = ({ tabId, diagram, onCreated }) => {
  const dispatch = useDispatch()

  const sections = useSelector(state => state.skripsiV2.sections, shallowEqual)
  const hasCase = useSelector(state => Boolean(state.skripsiV2.currentSet?.caseText))
  const hasCitations = useSelector(state => state.skripsiV2.citations.length > 0)

  const [description, setDescription] = useState(diagram?.description || '')
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Same "@" as the draft modal, and for the same reason: a diagram drawn from
  // the case text or from a section the student already wrote beats one drawn
  // from the model's general knowledge, and naming it mid-sentence is less
  // work than ticking boxes in a drawer.
  const mentionOptions = useMemo(() => buildMentionOptions({
    hasCase,
    hasCitations,
    sections,
  }), [hasCase, hasCitations, sections])

  const mention = useMentions({ options: mentionOptions, text: description, setText: setDescription })

  // Opening a different diagram is a different page, not a re-render of this
  // one: its own prompt goes back in the box.
  useEffect(() => {
    setDescription(diagram?.description || '')
  }, [diagram?.id, diagram?.description])

  // Leaving fullscreen on the way out, or the fixed overlay outlives the page
  // that owns it.
  useEffect(() => () => setIsFullscreen(false), [diagram?.id])

  // An opening chip goes in front of whatever is typed, so picking one after
  // writing the topic keeps the topic; a tail chip goes after it, which is the
  // only place "dari ... sampai ..." makes sense.
  const applyQuickPrompt = ({ text, append }) => {
    const current = description.trim()

    if (append) mention.write(current ? `${current}${text}` : text.replace(/^,\s*/, ''))
    else mention.write(current ? `${text}${current}` : text)
  }

  const handleGenerate = async () => {
    if (!description.trim()) {
      dispatch(commonActions.setError('Tulis dulu diagram yang mau dibuat'))
      return
    }

    const saved = await dispatch(generateDiagram(tabId, {
      description: description.trim(),
      // What the student named with "@". The backend maps it back to the
      // sections themselves and spells the labels out in the brief.
      mentions: mention.payload,
      // Absent on a new diagram, which is what makes the server create one.
      diagramId: diagram?.id ?? null,
    }))

    if (saved && !diagram?.id) onCreated(saved.id)
  }

  return {
    description,
    setDescription: (event) => mention.write(event.target.value),
    handleDescriptionKeyDown: mention.handleKeyDown,
    applyQuickPrompt,
    mention,
    canGenerate: Boolean(tabId && description.trim()),
    handleGenerate,
    isFullscreen,
    toggleFullscreen: () => setIsFullscreen(prev => !prev),
  }
}
