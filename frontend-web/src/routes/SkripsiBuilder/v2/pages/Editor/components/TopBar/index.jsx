import { memo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  FaArrowLeft, FaEdit, FaCheck, FaTimes, FaSave, FaFileWord, FaQuoteRight,
} from 'react-icons/fa'
import Button from '@components/common/Button'
import Dropdown from '@components/common/Dropdown'
import { changeCitationStyle } from '@store/skripsi/v2'
import { useSetTitle } from './hooks/useSetTitle'
import {
  TopBar as Bar,
  SetTitleWrapper,
  SetTitle,
  SetTitleInput,
  TopActions,
  StylePicker,
} from './TopBar.styles'

const TopBar = memo(({
  currentSet,
  hasUnsavedChanges,
  isSaving,
  onSave,
  onExportWord,
  onOpenCitations,
  onBack,
}) => {
  const dispatch = useDispatch()
  // Read here rather than passed down: the bar is the only thing that shows it.
  const citationCount = useSelector(state => state.skripsiV2.citations.length)

  // The style used to sit inside the modal, where it was only found by someone
  // who had already opened the modal. It is the same Redux value either way —
  // moving the control out does not change what "Kumpulkan referensi" writes.
  const style = useSelector(state => state.skripsiV2.citationStyle)
  const styles = useSelector(state => state.skripsiV2.citationStyles)

  const {
    isEditing,
    draft,
    setDraft,
    isUpdating,
    startEditing,
    cancelEditing,
    save,
    handleKeyDown,
  } = useSetTitle(currentSet)

  return (
    <Bar>
      <Button variant="secondary" onClick={onBack}>
        <FaArrowLeft /> Kembali
      </Button>

      <SetTitleWrapper>
        {isEditing ? (
          <>
            <SetTitleInput
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
              placeholder="Masukkan judul laporan..."
            />
            <Button variant="secondary" onClick={save} disabled={isUpdating} title="Simpan judul">
              <FaCheck />
            </Button>
            <Button variant="danger" onClick={cancelEditing} disabled={isUpdating} title="Batal">
              <FaTimes />
            </Button>
          </>
        ) : (
          <>
            <SetTitle>{currentSet.title}</SetTitle>
            <Button variant="secondary" onClick={startEditing} title="Ubah judul laporan">
              <FaEdit />
            </Button>
          </>
        )}
      </SetTitleWrapper>

      {/* The kelompok is not edited from here: it is written into the Cover
          section like any other text. */}
      <TopActions>
        <StylePicker>
          <Dropdown
            options={styles}
            value={styles.find(option => option.value === style) || null}
            onChange={(option) => dispatch(changeCitationStyle(currentSet?.uniqueId, option?.value || style))}
            isClearable={false}
            usePortal
          />
        </StylePicker>

        <Button variant="outline" onClick={onOpenCitations}>
          <FaQuoteRight /> Referensi{citationCount > 0 ? ` (${citationCount})` : ''}
        </Button>

        <Button variant="secondary" onClick={onSave} disabled={!hasUnsavedChanges || isSaving}>
          <FaSave /> {isSaving ? 'Menyimpan...' : 'Simpan'}
        </Button>
        <Button variant="primary" onClick={onExportWord}>
          <FaFileWord /> Export Word
        </Button>
      </TopActions>
    </Bar>
  )
})

TopBar.displayName = 'TopBar'

export default TopBar
