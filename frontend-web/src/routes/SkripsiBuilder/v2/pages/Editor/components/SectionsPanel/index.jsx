import { useState } from 'react'
import { FaFileWord, FaQuoteRight, FaStop } from 'react-icons/fa'
import { TbSparkles } from 'react-icons/tb'
import Button from '@components/common/Button'
import Loading from '@components/common/Loading'
import EmptyState from '@components/common/EmptyState'
import ConfirmationModal from '@components/common/ConfirmationModal'
import SectionCard from './components/SectionCard'
import TableOfContents from './components/TableOfContents'
import AddSectionDivider from './components/AddSectionDivider'
import SaveStatus from '../SaveStatus'
import { useSectionsLayout } from './hooks/useSectionsLayout'
import {
  Panel, PanelActions, Canvas, Layout, SheetColumn, Rail, Sheet, EmptyWrapper,
} from './SectionsPanel.styles'

// The document pane: one sheet holding every section, each with its own editor
// and a "+" on the rule between them to slot a new one in. The save and export
// pair at the top is the top bar's, repeated for phones where that bar is far
// from the typing.
const SectionsPanel = ({
  sections,
  isLoadingSections,
  isCreatingSection,
  isDeletingSection,
  savingSectionIds,
  isSaving,
  saveFailed,
  generation,
  onContentChange,
  onSave,
  onExportWord,
  onOpenCitations,
  onAddSection,
  onRenameSection,
  onMoveSection,
  onReorderSections,
  onDeleteSection,
}) => {
  // Modal visibility is the one piece of state that stays local by convention.
  const [pendingDeletion, setPendingDeletion] = useState(null)

  const { canvasRef, isRail } = useSectionsLayout()

  // The daftar pustaka closes the report: nothing is added below it and
  // nothing is moved past it, so the section above it is the last one whose
  // "down" arrow does anything. The server enforces both rules too.
  const referenceIndex = sections.findIndex(section => section.isReferenceSlot)
  const lastMovableIndex = referenceIndex === -1 ? sections.length - 1 : referenceIndex - 1

  const confirmDeletion = () => {
    if (!pendingDeletion) return

    // The card disappears on this click; the request runs behind it.
    onDeleteSection(pendingDeletion.id)
    setPendingDeletion(null)
  }

  return (
    <Panel>
      <PanelActions>
        {/* Only on a report that asked to be generated, and only while
            something is still empty: a finished one has nothing to resume and
            a manual one has the per-section assistant instead. */}
        {generation.isGenerating ? (
          <Button variant="secondary" onClick={generation.stopGeneration} disabled={generation.isStopping}>
            <FaStop /> {generation.isStopping ? 'Menghentikan...' : 'Hentikan'}
          </Button>
        ) : generation.canGenerate && (
          <Button variant="primary" onClick={generation.startGeneration}>
            <TbSparkles /> Lanjutkan generate ({generation.pendingCount} bagian)
          </Button>
        )}

        {/* The same chip the top bar shows, because this row is what a phone
            sees instead of that bar. */}
        <SaveStatus isSaving={isSaving} hasFailed={saveFailed} onRetry={onSave} />

        <Button variant="secondary" onClick={onOpenCitations} disabled={isLoadingSections}>
          <FaQuoteRight /> Referensi
        </Button>
        <Button variant="primary" onClick={onExportWord} disabled={isLoadingSections}>
          <FaFileWord /> Export Word
        </Button>
      </PanelActions>

      <Canvas ref={canvasRef}>
        {isLoadingSections && sections.length === 0 ? (
          <Loading text="Memuat bagian laporan..." minHeight="18rem" />
        ) : sections.length === 0 ? (
          <EmptyWrapper>
            <EmptyState
              icon="📄"
              title="Laporan ini belum punya bagian"
              description="Tambahkan bagian pertama, lalu tulis isinya."
              actionLabel={isCreatingSection ? 'Menambahkan...' : 'Tambah Bagian'}
              onAction={() => onAddSection(null)}
            />
          </EmptyWrapper>
        ) : (
          <Layout $rail={isRail}>
            <SheetColumn>
              <Sheet>
                <AddSectionDivider
                  afterPosition={0}
                  onAdd={onAddSection}
                  leading
                />

                {sections.map((section, index) => (
                  <div key={section.id}>
                    <SectionCard
                      section={section}
                      isFirst={index === 0}
                      isLast={index >= lastMovableIndex}
                      isSaving={Boolean(savingSectionIds[section.id])}
                      generationStatus={generation.statusBySection[section.id]}
                      onContentChange={onContentChange}
                      onRename={onRenameSection}
                      onMove={onMoveSection}
                      onDelete={setPendingDeletion}
                    />

                    {!section.isReferenceSlot && (
                      <AddSectionDivider
                        afterPosition={index + 1}
                        onAdd={onAddSection}
                      />
                    )}
                  </div>
                ))}
              </Sheet>
            </SheetColumn>

            {/* Wide enough and the outline is the column beside the sheet;
                otherwise it is the drawer below, outside the scrolling
                canvas. Same component, two places. */}
            {isRail && (
              <Rail>
                <TableOfContents
                  sections={sections}
                  isRail
                  onReorder={onReorderSections}
                  onMove={onMoveSection}
                />
              </Rail>
            )}
          </Layout>
        )}
      </Canvas>

      {/* Outside the Canvas on purpose: anchored to the pane rather than to
          the scrolling content, so the launcher stays in the corner and the
          drawer covers the full height of the pane. */}
      {!isRail && sections.length > 0 && (
        <TableOfContents
          sections={sections}
          isRail={false}
          onReorder={onReorderSections}
          onMove={onMoveSection}
        />
      )}

      <ConfirmationModal
        isOpen={Boolean(pendingDeletion)}
        title="Hapus bagian"
        message={`Bagian "${pendingDeletion?.title || ''}" beserta isinya akan dihapus. Tindakan ini tidak dapat dibatalkan.`}
        icon="🗑️"
        confirmText={isDeletingSection ? 'Menghapus...' : 'Ya, hapus'}
        cancelText="Batalkan"
        onConfirm={confirmDeletion}
        onCancel={() => setPendingDeletion(null)}
      />
    </Panel>
  )
}

export default SectionsPanel
