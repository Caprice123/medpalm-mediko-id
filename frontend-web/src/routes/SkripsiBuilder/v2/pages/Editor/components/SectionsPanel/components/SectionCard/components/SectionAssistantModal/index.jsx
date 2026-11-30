import { FaExclamationTriangle, FaHourglassHalf, FaSlidersH } from 'react-icons/fa'
import { TbSparkles } from 'react-icons/tb'
import Modal from '@components/common/Modal'
import Button from '@components/common/Button'
import Textarea from '@components/common/Textarea'
import Loading from '@components/common/Loading'
import ConfirmationModal from '@components/common/ConfirmationModal'
import RichTextViewer from '@components/common/RichTextViewer'
import SourceSettingsModal from '../../../../../SourceSettingsModal'
import MentionMenu from './components/MentionMenu'
import { useSectionAssistantModal } from './hooks/useSectionAssistantModal'
import {
  Warning, Label, SectionName, SelectedText, Chips, Chip, FieldLabel, Revision, Divider,
  Removed, Added, RevisionHeader, ViewSwitch, ViewOption, NoChangeNote, DraftPreview,
  SourceList, SourceListTitle, SourceItem, SourceNumber, PendingNote,
  PromptBox, MentionHint, ContextChips, ContextChip,
  SourceRow, SourceRowLabel, SourceRowSummary, SourceRowEdit,
} from './SectionAssistantModal.styles'

// The AI assistant for one section, in two modes.
//
// `rewrite` is the old "Edit dengan AI": it revises the text the student
// highlighted and the result is shown as a diff, because it is replacing their
// own writing. `draft` is what the editor could not do before — a section that
// is still empty has nothing to highlight, so there was no way to ask for a
// first version. Its result is HTML, shown rendered, and it is either appended
// or swapped in for the whole section.
//
// Context is named in the prompt with "@" rather than ticked in a picker: a
// mention says what travels and what it is for in the same sentence, and the
// chips above the box list the same options for anyone who would rather click.
// Both modes carry it, which is the point of the thing: an answer that has read
// the PBL case and the section around it is about this report rather than about
// PBL reports in general.
// The same mentions the "@" menu offers, listed as chips for anyone who would
// rather click than type. Off for now by product decision - the menu covers the
// same ground and the row crowded the dialog. Flip to true to bring it back;
// the hint below follows this flag, and nothing else has to change.
const SHOW_CONTEXT_CHIPS = false

const SectionAssistantModal = ({
  isOpen,
  sectionId,
  sectionTitle,
  mode = 'rewrite',
  selectedText = '',
  hasContent = false,
  onApplyRewrite,
  onApplyDraft,
  onClose,
}) => {
  const {
    sourceSettings,
    diff,
    changed,
    instruction,
    quickActions,
    applyQuickAction,
    setInstruction,
    handleInstructionKeyDown,
    mentionOptions,
    mentions,
    mentionMatches,
    isMentionMenuOpen,
    activeMention,
    setActiveMention,
    pickMention,
    toggleMention,
    result,
    sources,
    revisionView,
    setRevisionView,
    discardResult,
    isGenerating,
    canGenerate,
    handleGenerate,
    handleApplyRewrite,
    handleAppendDraft,
    requestReplace,
    confirmReplace,
    cancelReplace,
    isConfirmingReplace,
  } = useSectionAssistantModal({
    isOpen,
    sectionId,
    mode,
    selectedText,
    onApplyRewrite,
    onApplyDraft,
    onClose,
  })

  const isDraft = mode === 'draft'

  // Replacing an empty section is not a decision worth a dialog, so the
  // confirmation is skipped when there is nothing to lose.
  const handleReplace = () => (hasContent ? requestReplace() : confirmReplace())

  const footer = result ? (
    <>
      <Button variant="secondary" onClick={discardResult} disabled={isGenerating}>
        Generate ulang
      </Button>
      {isDraft ? (
        <>
          <Button variant="secondary" onClick={handleAppendDraft} disabled={isGenerating}>
            Tambahkan di akhir
          </Button>
          <Button variant="primary" onClick={handleReplace} disabled={isGenerating}>
            Ganti isi bagian
          </Button>
        </>
      ) : (
        <Button variant="primary" onClick={handleApplyRewrite} disabled={isGenerating}>
          Ganti teks asli
        </Button>
      )}
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isGenerating}>
        Batal
      </Button>
      <Button variant="primary" onClick={handleGenerate} disabled={!canGenerate || isGenerating}>
        <TbSparkles /> {isGenerating
          ? (isDraft ? 'Menulis draf...' : 'Menyusun revisi...')
          : (isDraft ? 'Tulis draf' : 'Generate revisi')}
      </Button>
    </>
  )

  return (
    <>
      <Modal
        // Hidden, not closed, while the source settings are open: the prompt
        // the student has already typed is still in here waiting for them.
        isOpen={isOpen && !sourceSettings.isOpen}
        onClose={onClose}
        title={isDraft ? 'Tulis bagian dengan AI' : 'Edit teks dengan AI'}
        footer={footer}
      >
        <Warning>
          <FaExclamationTriangle />
          AI dapat melakukan kesalahan. Periksa hasil sebelum dipakai di laporan.
        </Warning>

        {isDraft ? (
          <Label>Bagian · <SectionName>{sectionTitle}</SectionName></Label>
        ) : (
          <>
            <Label>Teks terpilih · <SectionName>{sectionTitle}</SectionName></Label>
            <SelectedText>{selectedText}</SelectedText>
          </>
        )}

        {result ? (
          <>
            <Divider />

            <RevisionHeader>
              <Label>{isDraft ? 'Draf dari AI' : 'Hasil revisi'}</Label>
              {!isDraft && (
                <ViewSwitch>
                  <ViewOption
                    type="button"
                    $active={revisionView === 'changes'}
                    onClick={() => setRevisionView('changes')}
                  >
                    Perubahan
                  </ViewOption>
                  <ViewOption
                    type="button"
                    $active={revisionView === 'clean'}
                    onClick={() => setRevisionView('clean')}
                  >
                    Hasil bersih
                  </ViewOption>
                </ViewSwitch>
              )}
            </RevisionHeader>

            {!isDraft && !changed && (
              <NoChangeNote>
                AI menilai teks aslinya sudah sesuai dengan perintah — tidak ada yang diubah.
              </NoChangeNote>
            )}

            {isDraft ? (
              <>
                <DraftPreview>
                  <RichTextViewer html={result} />
                </DraftPreview>

                {sources.length > 0 && (
                  <>
                    <SourceList>
                      <SourceListTitle>Referensi draf ini</SourceListTitle>
                      {sources.map(source => (
                        <SourceItem key={source.url}>
                          <SourceNumber>[{source.number}]</SourceNumber>
                          <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.title}
                          </a>
                        </SourceItem>
                      ))}
                    </SourceList>
                    <PendingNote>
                      <FaHourglassHalf />
                      Belum masuk daftar Referensi. Sumbernya ditambahkan begitu kamu pilih
                      &quot;Tambahkan di akhir&quot; atau &quot;Ganti isi bagian&quot; — drafnya
                      masuk ke bagian saat itu juga, dan penandanya menyesuaikan sendiri ke
                      posisi di laporan beberapa saat kemudian. Kalau kamu generate ulang atau
                      tutup modal ini, daftar Referensi tidak berubah.
                    </PendingNote>
                  </>
                )}
              </>
            ) : (
              <Revision>
                {revisionView === 'clean'
                  ? result
                  : diff.map((part, index) => {
                    if (part.type === 'removed') return <Removed key={index}>{part.text}</Removed>
                    if (part.type === 'added') return <Added key={index}>{part.text}</Added>
                    return <span key={index}>{part.text}</span>
                  })}
              </Revision>
            )}
          </>
        ) : (
          <>
            {isDraft && (
              <SourceRow
                type="button"
                onClick={sourceSettings.open}
                disabled={isGenerating}
                title="Atur sumber yang dicari AI"
              >
                <SourceRowLabel>Sumber</SourceRowLabel>
                <SourceRowSummary>{sourceSettings.summary.join(' · ')}</SourceRowSummary>
                <SourceRowEdit><FaSlidersH /> Atur</SourceRowEdit>
              </SourceRow>
            )}

            {SHOW_CONTEXT_CHIPS && (
              <>
                <FieldLabel as="div">Konteks yang bisa disebut</FieldLabel>
                <ContextChips>
                  {mentionOptions.map(option => (
                    <ContextChip
                      key={`${option.type}-${option.sectionId ?? option.label}`}
                      type="button"
                      $active={mentions.includes(option)}
                      disabled={isGenerating}
                      onClick={() => toggleMention(option)}
                      title={`@${option.label} · ${option.kind}`}
                    >
                      @<span>{option.label}</span>
                    </ContextChip>
                  ))}
                </ContextChips>
              </>
            )}

            <FieldLabel htmlFor={`section-assistant-instruction-${sectionId}`}>
              Perintah untuk AI
            </FieldLabel>
            <MentionHint>
              {SHOW_CONTEXT_CHIPS
                ? <>Klik konteks di atas, atau tulis <kbd>@</kbd> di perintah untuk
                  menyebutnya langsung. Yang disebut ikut dikirim ke AI.</>
                : <>Tulis <kbd>@</kbd> untuk menyebut bagian laporan, kasus, atau daftar
                  referensi. Yang disebut ikut dikirim ke AI.</>}
            </MentionHint>
            <Chips>
              {quickActions.map(action => (
                <Chip
                  key={action.label}
                  type="button"
                  $active={instruction === action.text}
                  disabled={isGenerating}
                  onClick={() => applyQuickAction(action.text)}
                >
                  {action.label}
                </Chip>
              ))}
            </Chips>
            <PromptBox>
              {isMentionMenuOpen && (
                <MentionMenu
                  matches={mentionMatches}
                  activeIndex={activeMention}
                  onHover={setActiveMention}
                  onPick={pickMention}
                />
              )}
              <Textarea
                id={`section-assistant-instruction-${sectionId}`}
                value={instruction}
                onChange={setInstruction}
                onKeyDown={handleInstructionKeyDown}
                placeholder={isDraft
                  ? 'Contoh: tulis patofisiologi sesuai keluhan pada @Kasus PBL, dalam 3 paragraf...'
                  : 'Contoh: ubah menjadi bahasa yang lebih ilmiah tanpa mengubah maknanya...'}
                rows={3}
                disabled={isGenerating}
              />
            </PromptBox>

            {isGenerating && <Loading text={isDraft ? 'Menulis draf...' : 'Menyusun revisi...'} />}
          </>
        )}
      </Modal>

      <SourceSettingsModal
        isOpen={sourceSettings.isOpen}
        onClose={sourceSettings.close}
        cancelLabel="Kembali"
        draft={sourceSettings.draft}
        setRecency={sourceSettings.setRecency}
        setMaxSources={sourceSettings.setMaxSources}
        domainInput={sourceSettings.domainInput}
        setDomainInput={sourceSettings.setDomainInput}
        addDomain={sourceSettings.addDomain}
        removeDomain={sourceSettings.removeDomain}
        isDomainFull={sourceSettings.isDomainFull}
        isSaving={sourceSettings.isSaving}
        onSave={sourceSettings.save}
      />

      <ConfirmationModal
        isOpen={isConfirmingReplace}
        title="Ganti isi bagian"
        message={`Seluruh isi bagian "${sectionTitle}" akan diganti dengan draf ini, termasuk teks yang kamu tulis sendiri.`}
        icon="✨"
        confirmText="Ya, ganti"
        cancelText="Batalkan"
        onConfirm={confirmReplace}
        onCancel={cancelReplace}
      />
    </>
  )
}

export default SectionAssistantModal
