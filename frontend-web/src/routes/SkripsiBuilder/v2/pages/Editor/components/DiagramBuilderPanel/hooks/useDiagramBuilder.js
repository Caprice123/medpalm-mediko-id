import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { fetchDiagrams } from '@store/skripsi/v2'

// Which of the panel's two pages is showing.
//
// `view` is what decides, not `activeId` alone: a diagram being created has no
// id yet and still has to show the detail page, so "new" and "none" cannot be
// the same state.
export const useDiagramBuilder = (tabId) => {
  const dispatch = useDispatch()
  const [view, setView] = useState('list')
  const [activeId, setActiveId] = useState(null)

  // Switching tabs is a different report's diagrams; the open page goes with
  // the tab it belonged to.
  useEffect(() => {
    if (!tabId) return

    setView('list')
    setActiveId(null)
    dispatch(fetchDiagrams(tabId))
  }, [tabId, dispatch])

  return {
    view,
    activeId,
    openDiagram: (id) => {
      setActiveId(id)
      setView('detail')
    },
    createDiagram: () => {
      setActiveId(null)
      setView('detail')
    },
    // The row a new diagram lands on, so the editor below the prompt is the
    // one that was just generated rather than staying empty.
    handleCreated: (id) => setActiveId(id),
    backToList: () => {
      setView('list')
      setActiveId(null)
    },
  }
}
