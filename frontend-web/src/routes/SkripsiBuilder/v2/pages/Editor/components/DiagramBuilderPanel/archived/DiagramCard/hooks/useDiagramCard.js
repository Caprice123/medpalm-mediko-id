import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { rerenderDiagramImage } from '@store/skripsi/v2'
import { actions as commonActions } from '@store/common/reducer'

// One diagram's edit box.
//
// The box is closed until the student opens it, and it starts from the code the
// server last rendered. That matters after a re-render: Eraser returns the code
// it actually drew, which is not always character-for-character what was typed,
// and a box still showing the typed version would disagree with the picture
// above it.
export const useDiagramCard = (tabId, diagram) => {
  const dispatch = useDispatch()

  const [isEditing, setIsEditing] = useState(false)
  const [code, setCode] = useState(diagram.code || '')

  useEffect(() => {
    setCode(diagram.code || '')
  }, [diagram.code])

  const handleRerender = async () => {
    if (!code.trim()) {
      dispatch(commonActions.setError('Kode diagramnya masih kosong'))
      return
    }

    await dispatch(rerenderDiagramImage(tabId, diagram.id, code.trim()))
  }

  return {
    isEditing,
    // Reopening starts from what is on screen again, so an abandoned edit is
    // not waiting there the next time the box is opened.
    toggleEditing: () => setIsEditing((previous) => {
      if (previous) setCode(diagram.code || '')
      return !previous
    }),
    code,
    setCode: (event) => setCode(event.target.value),
    canRerender: Boolean(code.trim()) && code.trim() !== (diagram.code || '').trim(),
    handleRerender,
  }
}
