import { memo } from 'react'
import { useSelector } from 'react-redux'
import { FaPlus } from 'react-icons/fa'
import Button from '@components/common/Button'
import Loading from '@components/common/Loading'
import EmptyState from '@components/common/EmptyState'
import { formatJakartaDateLong } from '@utils/dateUtils'
import { selectDiagramsForTab } from '@store/skripsi/v2/reducer'
import { Wrapper, Intro, Rows, Row, RowTitle, RowMeta } from './DiagramList.styles'

// Every diagram made in this tab, newest first — and the way to start another.
//
// The prompt is what each row is named by, because that is what the student
// recognises a diagram by before opening it; a row called "Diagram 3" would
// mean nothing after the fourth one.
const DiagramList = memo(({ tabId, onOpen, onCreate }) => {
  const diagrams = useSelector(state => selectDiagramsForTab(state, tabId))
  const isFetching = useSelector(state => state.skripsiV2.loading.isFetchingDiagrams)

  if (isFetching && diagrams.length === 0) {
    return <Wrapper><Loading text="Memuat diagram..." /></Wrapper>
  }

  if (diagrams.length === 0) {
    return (
      <Wrapper>
        <EmptyState
          icon="🧭"
          title="Belum ada diagram"
          description="Buat diagram alur dari deskripsi, lalu rapikan sendiri di editor."
          actionLabel="Buat diagram"
          onAction={onCreate}
        />
      </Wrapper>
    )
  }

  return (
    <Wrapper>
      <Intro>Pilih diagram untuk membukanya, atau buat yang baru.</Intro>

      <div>
        <Button variant="primary" onClick={onCreate}>
          <FaPlus /> Buat baru
        </Button>
      </div>

      <Rows>
        {diagrams.map(diagram => (
          <Row key={diagram.id} type="button" onClick={() => onOpen(diagram.id)}>
            <RowTitle>{diagram.description || 'Tanpa deskripsi'}</RowTitle>
            <RowMeta>
              {formatJakartaDateLong(diagram.createdAt)}
              {!diagram.isEditable && ' · dibuat versi lama'}
            </RowMeta>
          </Row>
        ))}
      </Rows>
    </Wrapper>
  )
})

DiagramList.displayName = 'DiagramList'

export default DiagramList
