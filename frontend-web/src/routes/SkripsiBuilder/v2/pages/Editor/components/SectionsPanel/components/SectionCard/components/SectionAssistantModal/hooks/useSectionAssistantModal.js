import { useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector, shallowEqual } from 'react-redux'
import { requestSectionAssist } from '@store/skripsi/v2'
import { actions as commonActions } from '@store/common/reducer'
import { wordDiff, hasChanges } from '../utils/wordDiff'
import { useMentions, buildMentionOptions } from '../../../../../../../hooks/useMentions'
import { useSourceSettings } from '../../../../../../SourceSettingsModal/hooks/useSourceSettings'

// The quick actions. Pressing one writes its wording into the prompt box, so
// what the model is being asked is always the sentence on screen — the student
// can then edit it, add to it, or clear it and write their own.
export const REWRITE_ACTIONS = [
  { label: 'Perbaiki bahasa', text: 'Perbaiki tata bahasa, ejaan dan tanda baca tanpa mengubah makna.' },
  { label: 'Parafrase', text: 'Tulis ulang dengan susunan kalimat dan pilihan kata yang berbeda, dengan makna yang sama.' },
  { label: 'Ringkas', text: 'Ringkas menjadi lebih padat, pertahankan semua poin penting dan angka.' },
  { label: 'Perjelas', text: 'Perjelas dan uraikan agar lebih mudah dipahami, tanpa menambah fakta baru.' },
  { label: 'Ubah menjadi daftar poin', text: 'Ubah menjadi daftar poin yang ringkas, satu poin per baris.' },
]

// Drafting asks for something that does not exist yet, so these name an
// outcome rather than an edit.
export const DRAFT_ACTIONS = [
  { label: 'Tulis draf bagian', text: 'Tulis draf lengkap untuk bagian ini berdasarkan kasus dan konteks yang diberikan.' },
  { label: 'Buat kerangka poin', text: 'Buat kerangka poin-poin yang perlu dibahas di bagian ini, satu poin per baris.' },
  { label: 'Lanjutkan tulisan', text: 'Lanjutkan tulisan yang sudah ada di bagian ini tanpa mengulang isi yang sudah ditulis.' },
  { label: 'Uraikan dari kasus', text: 'Uraikan informasi dari kasus PBL yang relevan untuk bagian ini.' },
]

// One request, one result, nothing saved.
//
// Two modes behind one modal: `rewrite` revises the text the student
// highlighted, `draft` writes a section that has nothing to highlight yet.
// They differ in what they send and in what accepting the result does — the
// prompt box, its "@" menu and the loading state are the same.
//
// Context is attached by naming it in the prompt rather than by ticking it in a
// picker: "jangan ulang isi @2.2 Tinjauan Pustaka" says what travels and why in
// the same breath, where a ticked box said only that something travelled. The
// chips above the box are the same mentions, for a student who would rather
// click than type "@".
export const useSectionAssistantModal = ({
  isOpen,
  sectionId,
  mode,
  selectedText,
  onApplyRewrite,
  onApplyDraft,
  onClose,
}) => {
  const dispatch = useDispatch()
  const isGenerating = useSelector(state => state.skripsiV2.loading.isAssistingSection)
  const sections = useSelector(state => state.skripsiV2.sections, shallowEqual)
  // The same two checks the chat panel makes, so an option that would send an
  // empty string is not offered in either place.
  const hasCase = useSelector(state => Boolean(state.skripsiV2.currentSet?.caseText))
  const hasCitations = useSelector(state => state.skripsiV2.citations.length > 0)
  const uniqueId = useSelector(state => state.skripsiV2.currentSet?.uniqueId)

  const [instruction, setInstruction] = useState('')
  const [result, setResult] = useState('')
  // The sources the draft was written from, numbered 1..n against the draft
  // itself. They are not in the report's reference list yet and must not be
  // shown as if they were — that happens when the draft is applied.
  const [sources, setSources] = useState([])
  // 'changes' marks what the model altered; 'clean' is the revision as it
  // would land in the document. The marked view is the default because the
  // question a student has in front of a revision is "what did it change".
  const [revisionView, setRevisionView] = useState('changes')
  const [isConfirmingReplace, setIsConfirmingReplace] = useState(false)

  const isDraft = mode === 'draft'

  // What the draft is allowed to search, the same row the AI Chat tab's
  // "Sumber" bar writes. Fetched only while this dialog is actually open in
  // draft mode: one of these modals is mounted per section card, and a report
  // with twelve sections would otherwise ask for the settings twelve times on
  // load.
  const sourceSettings = useSourceSettings(uniqueId, { enabled: isOpen && isDraft })

  const mentionOptions = useMemo(() => buildMentionOptions({
    hasCase,
    hasCitations,
    sections,
    // Draft mode only. A draft's sources are numbered 1..n and renumbered when
    // it is applied, so a marker the model copied out of the existing
    // reference list would point at one of the draft's own sources instead.
    allowCitations: !isDraft,
    currentSectionId: sectionId,
  }), [hasCase, hasCitations, isDraft, sections, sectionId])

  const mention = useMentions({ options: mentionOptions, text: instruction, setText: setInstruction })

  // A reopened modal starts clean rather than showing the previous selection's
  // revision next to a new one.
  useEffect(() => {
    if (!isOpen) return

    setInstruction('')
    setResult('')
    setSources([])
    mention.close()
    setRevisionView('changes')
    setIsConfirmingReplace(false)
  }, [isOpen, mode, sectionId])

  // A chip replaces whatever is in the box rather than appending to it: two
  // quick actions at once contradict each other more often than they combine.
  const applyQuickAction = (text) => mention.write(text)

  const handleGenerate = async () => {
    if (!instruction.trim()) {
      dispatch(commonActions.setError('Tulis dulu perintah untuk AI'))
      return
    }

    const response = await dispatch(requestSectionAssist(sectionId, {
      mode,
      selectedText,
      instruction: instruction.trim(),
      mentions: mention.payload,
      // This section travels as `section` rather than as a mention: it is the
      // one being worked on, so the server resolves it from the request and the
      // student never has to name it.
      context: { section: true },
    }))

    if (response?.result) {
      setResult(response.result)
      setSources(response.sources || [])
    }
  }

  // What the model actually altered. Two paragraphs of similar prose read as
  // identical side by side, so the difference is marked rather than left for
  // the student to spot. Only a rewrite has a "before" to compare against.
  const diff = useMemo(
    () => (mode === 'rewrite' && result ? wordDiff(selectedText, result) : []),
    [mode, selectedText, result],
  )

  // The draft goes into the section now, and its sources are saved behind it.
  //
  // Saving them is slow in a way nothing here can fix: each source is a
  // registry lookup, and the student would be watching a spinner for it after
  // having already waited for the draft to be written. So the card inserts the
  // text immediately and swaps the markers when the save lands - it owns the
  // content, so it is the only place that can do that without overwriting what
  // the student has typed in the meantime.
  const applyDraft = (replace) => {
    onApplyDraft(result, { replace, sources })
    onClose()
  }

  return {
    sourceSettings,
    diff,
    changed: hasChanges(diff),
    instruction,
    quickActions: mode === 'rewrite' ? REWRITE_ACTIONS : DRAFT_ACTIONS,
    applyQuickAction,
    setInstruction: (event) => mention.write(event.target.value),
    handleInstructionKeyDown: mention.handleKeyDown,
    mentionOptions,
    mention,
    result,
    sources,
    revisionView,
    setRevisionView,
    discardResult: () => {
      setResult('')
      setSources([])
    },
    isGenerating,
    canGenerate: Boolean(instruction.trim()),
    handleGenerate,
    handleApplyRewrite: () => {
      onApplyRewrite(result)
      onClose()
    },
    handleAppendDraft: () => applyDraft(false),
    requestReplace: () => setIsConfirmingReplace(true),
    confirmReplace: () => {
      setIsConfirmingReplace(false)
      applyDraft(true)
    },
    cancelReplace: () => setIsConfirmingReplace(false),
    isConfirmingReplace,
  }
}
