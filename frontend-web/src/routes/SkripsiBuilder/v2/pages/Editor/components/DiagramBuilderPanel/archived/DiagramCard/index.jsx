import { memo } from 'react'
import { useSelector } from 'react-redux'
import { FaCode, FaRedo } from 'react-icons/fa'
import Button from '@components/common/Button'
import Endpoints from '@config/endpoint'
import { formatJakartaDateLong } from '@utils/dateUtils'
import { useDiagramCard } from './hooks/useDiagramCard'
import {
  Card, Image, Meta, Caption, Actions, Editor, EditorHint, CodeArea,
} from './DiagramCard.styles'

// One generated diagram, and the box that makes it editable.
//
// The edit box is the point of the Eraser switch: the picture is drawn from a
// short text description of the boxes and arrows, so a student who wants one
// label changed edits that line instead of re-rolling the whole diagram and
// hoping. Diagrams generated before the switch have no code and show no box —
// there is nothing to edit, only a picture.
const DiagramCard = memo(({ tabId, diagram }) => {
  const {
    isEditing, toggleEditing, code, setCode, canRerender, handleRerender,
  } = useDiagramCard(tabId, diagram)

  const isRerendering = useSelector(state => state.skripsiV2.loading.isRerenderingDiagram)

  // A diagram saved before blobId was serialized has only the signed URL to
  // fall back on. The blob route is preferred because a signed src pasted into
  // the document stops working within the hour.
  const src = diagram.blobId
    ? Endpoints.api.blobImageUrl(diagram.blobId)
    : diagram.imageUrl

  return (
    <Card>
      {src && <Image src={src} alt={diagram.description} />}

      <Meta>
        <Caption>
          {diagram.description} · {formatJakartaDateLong(diagram.createdAt)}
        </Caption>

        <Actions>
          {diagram.code && (
            <Button variant="secondary" size="small" onClick={toggleEditing}>
              <FaCode /> {isEditing ? 'Tutup' : 'Edit'}
            </Button>
          )}

          {src && (
            <Button
              as="a"
              variant="secondary"
              size="small"
              href={src}
              target="_blank"
              rel="noopener noreferrer"
            >
              Buka
            </Button>
          )}
        </Actions>
      </Meta>

      {isEditing && (
        <Editor>
          <EditorHint>
            Ubah kotak, panah atau labelnya di sini, lalu render ulang. Gambar di
            atas akan diganti dengan hasil yang baru.
          </EditorHint>

          <CodeArea
            value={code}
            onChange={setCode}
            disabled={isRerendering}
            spellCheck={false}
            aria-label={`Kode diagram ${diagram.description}`}
          />

          <div>
            <Button
              variant="primary"
              size="small"
              onClick={handleRerender}
              disabled={!canRerender || isRerendering}
            >
              <FaRedo /> {isRerendering ? 'Menggambar ulang...' : 'Render ulang'}
            </Button>
          </div>
        </Editor>
      )}
    </Card>
  )
})

DiagramCard.displayName = 'DiagramCard'

export default DiagramCard
