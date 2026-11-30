import { memo } from 'react'
import { useSelector } from 'react-redux'
import { FaExpand, FaCompress, FaRegCopy } from 'react-icons/fa'
import Button from '@components/common/Button'
import { formatLocalTime } from '@utils/dateUtils'
import { useDiagramEditor } from './hooks/useDiagramEditor'
import { Shell, Bar, Status, FrameClip, Frame, Placeholder } from './DiagramEditor.styles'

// The diagram itself, open for editing.
//
// From here on the AI has no part in it: what the canvas holds is a draw.io
// file, and every change is saved back to this diagram on its own. There is no
// save button because there is nothing to press — which is also why the status
// line says when the last save landed.
const DiagramEditor = memo(({ tabId, diagram, isFullscreen, onToggleFullscreen, onCreated }) => {
  // draw.io's own "Save and Exit" means the same thing as the button in the bar
  // — it is the one the student reaches for while the canvas fills the screen.
  const { frameRef, editorUrl, isReady, savedAt, copyImage, isCopied } = useDiagramEditor({
    tabId,
    diagram,
    onCreated,
    onExit: () => isFullscreen && onToggleFullscreen(),
  })
  const isSaving = useSelector(state => state.skripsiV2.loading.isSavingDiagram)

  // No placeholder for "no diagram yet": the canvas opens empty and the first
  // thing drawn on it creates the diagram. Generating is one way to start, not
  // the only one — a student who already knows the flow draws it faster than
  // they can describe it.
  if (diagram && !diagram.isEditable) {
    return (
      <Placeholder>
        Diagram ini dibuat versi lama dan tidak bisa dibuka di editor.
        Tekan Generate ulang untuk menyusunnya kembali.
      </Placeholder>
    )
  }

  return (
    <Shell $fullscreen={isFullscreen}>
      <Bar>
        <Status>
          {isSaving ? 'Menyimpan...'
            : savedAt ? `Tersimpan otomatis ${formatLocalTime(savedAt)}`
              : isReady ? 'Perubahan tersimpan otomatis' : 'Menyiapkan editor...'}
        </Status>

        <Button variant="secondary" size="small" onClick={copyImage} disabled={!isReady}>
          <FaRegCopy /> {isCopied ? 'Tersalin' : 'Salin gambar'}
        </Button>

        <Button variant="secondary" size="small" onClick={onToggleFullscreen}>
          {isFullscreen ? <><FaCompress /> Keluar layar penuh</> : <><FaExpand /> Layar penuh</>}
        </Button>
      </Bar>

      <FrameClip $fullscreen={isFullscreen}>
        <Frame
          ref={frameRef}
          src={editorUrl}
          title="Editor diagram"
          // The embed runs another origin's application; it needs scripts and
          // its own storage, and nothing else.
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        />
      </FrameClip>
    </Shell>
  )
})

DiagramEditor.displayName = 'DiagramEditor'

export default DiagramEditor
