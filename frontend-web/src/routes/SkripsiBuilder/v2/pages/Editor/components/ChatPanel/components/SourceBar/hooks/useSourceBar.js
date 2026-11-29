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

const MAX_DOMAINS = 20

// What this report's chat is allowed to search.
//
// The saved value is the one on screen only while the dialog is closed —
// opening it takes a copy, so a student who edits the domain list and then
// cancels is back where they were rather than having half-saved something.
export const useSourceBar = (uniqueId) => {
  const dispatch = useDispatch()
  const saved = useSelector(state => state.skripsiV2.chatSettings, shallowEqual)
  const isSaving = useSelector(state => state.skripsiV2.loading.isSavingChatSettings)

  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState({ recency: '', domains: [] })
  const [domainInput, setDomainInput] = useState('')

  useEffect(() => {
    if (uniqueId) dispatch(fetchChatSettings(uniqueId))
  }, [uniqueId, dispatch])

  const open = () => {
    setDraft({ recency: saved.recency, domains: [...saved.domains] })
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

  return {
    isOpen,
    open,
    close: () => setIsOpen(false),
    draft,
    setRecency: (value) => setDraft(prev => ({ ...prev, recency: value })),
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
