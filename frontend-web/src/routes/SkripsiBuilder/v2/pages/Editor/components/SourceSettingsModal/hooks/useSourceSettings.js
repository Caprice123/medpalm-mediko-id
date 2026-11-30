import { useEffect, useState } from 'react'
import { useDispatch, useSelector, shallowEqual } from 'react-redux'
import { fetchChatSettings, updateChatSettings } from '@store/skripsi/v2'

export const RECENCY_OPTIONS = [
  { value: '', label: 'Tanpa batas waktu' },
  { value: 'year', label: 'Setahun terakhir' },
  { value: 'month', label: 'Sebulan terakhir' },
  { value: 'week', label: 'Seminggu terakhir' },
  { value: 'day', label: '24 jam terakhir' },
]

// A subset of the 3..15 the server accepts rather than a free number: the
// difference between 9 and 10 sources is not a decision anyone needs to make,
// and a dropdown cannot be typed out of range.
export const MAX_SOURCE_OPTIONS = [3, 5, 8, 10, 12, 15].map(count => ({
  value: count,
  label: `${count} sumber`,
}))

const MAX_DOMAINS = 20

// What this report's AI is allowed to search — used by the AI Chat tab's
// "Sumber" bar and by the section assistant's draft mode, which read and write
// the same row. The hook ships with the modal so the two callers cannot drift
// on what "cancel" means or on which fields are saved.
//
// The saved value is the one on screen only while the dialog is closed —
// opening it takes a copy, so a student who edits the domain list and then
// cancels is back where they were rather than having half-saved something.
export const useSourceSettings = (uniqueId, { enabled = true } = {}) => {
  const dispatch = useDispatch()
  const saved = useSelector(state => state.skripsiV2.chatSettings, shallowEqual)
  const isSaving = useSelector(state => state.skripsiV2.loading.isSavingChatSettings)

  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState({ recency: '', domains: [], maxSources: 8 })
  const [domainInput, setDomainInput] = useState('')

  // `enabled` is for callers that mount many copies of this - the section
  // assistant has one per section card - so the settings are read when a dialog
  // is actually opened rather than once per card on page load.
  useEffect(() => {
    if (uniqueId && enabled) dispatch(fetchChatSettings(uniqueId))
  }, [uniqueId, enabled, dispatch])

  const open = () => {
    setDraft({ recency: saved.recency, domains: [...saved.domains], maxSources: saved.maxSources })
    setDomainInput('')
    setIsOpen(true)
  }

  const addDomain = () => {
    const host = domainInput.trim().toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^www\./, '')

    if (!host || draft.domains.includes(host) || draft.domains.length >= MAX_DOMAINS) {
      setDomainInput('')
      return
    }

    setDraft(prev => ({ ...prev, domains: [...prev.domains, host] }))
    setDomainInput('')
  }

  const save = async () => {
    await dispatch(updateChatSettings(uniqueId, draft))
    setIsOpen(false)
  }

  // Said in the bar itself, because it changes the answer: a student about to
  // ask something should see what the chat is restricted to without opening
  // anything.
  const summary = []
  if (saved.domains.length > 0) {
    summary.push(saved.domains.length === 1 ? saved.domains[0] : `${saved.domains.length} domain`)
  } else {
    summary.push('Semua web')
  }
  if (saved.recency) {
    summary.push(RECENCY_OPTIONS.find(o => o.value === saved.recency)?.label ?? saved.recency)
  }
  summary.push(`maks ${saved.maxSources} sumber`)

  return {
    isOpen,
    open,
    close: () => setIsOpen(false),
    draft,
    setRecency: (value) => setDraft(prev => ({ ...prev, recency: value })),
    setMaxSources: (value) => setDraft(prev => ({ ...prev, maxSources: value })),
    domainInput,
    setDomainInput: (event) => setDomainInput(event.target.value),
    addDomain,
    removeDomain: (host) => setDraft(prev => ({
      ...prev,
      domains: prev.domains.filter(current => current !== host),
    })),
    isDomainFull: draft.domains.length >= MAX_DOMAINS,
    summary,
    isSaving,
    save,
  }
}
