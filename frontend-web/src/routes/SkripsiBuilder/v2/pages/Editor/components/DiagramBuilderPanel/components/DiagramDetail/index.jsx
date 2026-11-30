import { memo, useState } from 'react'
import { useSelector } from 'react-redux'
import { FaArrowLeft } from 'react-icons/fa'
import { TbSitemap } from 'react-icons/tb'
import Button from '@components/common/Button'
import Textarea from '@components/common/Textarea'
import ContextPicker from '../../../ContextPicker'
import DiagramEditor from './components/DiagramEditor'
import { useDiagramDetail, QUICK_PROMPTS } from './hooks/useDiagramDetail'
import {
  Wrapper, BackRow, PromptCard, CardTitle, Hint, ContextToggle, ContextBox,
  QuickPrompts, QuickPrompt,
} from './DiagramDetail.styles'

// One diagram, open: the prompt above, the editor below.
//
// Both routes to a better diagram live on this one page. Adjust the prompt and
// generate again and the whole diagram is redrawn; drag a box in the editor
// and only that changes. The first replaces this diagram rather than adding
// one — collecting a near-duplicate per attempt is what "Buat baru" on the
// list is for.
const DiagramDetail = memo(({ tabId, diagram, onBack, onCreated }) => {
  const {
    description, setDescription, applyQuickPrompt,
    context, sections, hasCase, hasCitations, selectedSectionIds,
    toggleContext, toggleSection,
    canGenerate, handleGenerate,
    isFullscreen, toggleFullscreen,
  } = useDiagramDetail({ tabId, diagram, onCreated })

  // Modal/disclosure visibility is the one piece of state that stays local.
  const [showContext, setShowContext] = useState(false)

  const isGenerating = useSelector(state => state.skripsiV2.loading.isGeneratingDiagram)
  const selectedCount = selectedSectionIds.length + (context.case ? 1 : 0) + (context.citations ? 1 : 0)

  return (
    <Wrapper>
      <BackRow>
        <Button variant="secondary" size="small" onClick={onBack}>
          <FaArrowLeft /> Daftar diagram
        </Button>
      </BackRow>

      <PromptCard>
        <CardTitle>{diagram ? 'Prompt diagram ini' : 'Diagram baru'}</CardTitle>

        <QuickPrompts>
          {QUICK_PROMPTS.map(prompt => (
            <QuickPrompt
              key={prompt.label}
              type="button"
              disabled={isGenerating}
              onClick={() => applyQuickPrompt(prompt)}
            >
              {prompt.label}
            </QuickPrompt>
          ))}
        </QuickPrompts>

        <Textarea
          value={description}
          onChange={setDescription}
          placeholder="Flowchart patofisiologi gagal jantung kongestif, dari beban tekanan sampai edema paru"
          rows={3}
          disabled={isGenerating}
        />

        <ContextToggle type="button" onClick={() => setShowContext(prev => !prev)}>
          {showContext ? 'Sembunyikan isi laporan' : 'Ambil dari isi laporan'}
          {selectedCount > 0 && ` (${selectedCount} dipilih)`}
        </ContextToggle>

        {showContext && (
          <ContextBox>
            <Hint>
              Yang dicentang dikirim bersama prompt, jadi diagramnya disusun dari
              isi laporan ini — bukan dari pengetahuan umum model.
            </Hint>

            <ContextPicker
              context={context}
              sections={sections}
              selectedSectionIds={selectedSectionIds}
              hasCase={hasCase}
              hasCitations={hasCitations}
              disabled={isGenerating}
              onToggle={toggleContext}
              onToggleSection={toggleSection}
            />
          </ContextBox>
        )}

        <div>
          <Button variant="primary" onClick={handleGenerate} disabled={!canGenerate || isGenerating}>
            <TbSitemap />
            {isGenerating ? 'Menyusun...' : diagram ? 'Generate ulang' : 'Generate diagram'}
          </Button>
        </div>

        {!diagram && (
          <Hint>
            Nggak wajib lewat AI — kanvas di bawah sudah bisa langsung digambar,
            dan diagramnya tersimpan sendiri begitu kamu menaruh kotak pertama.
            Kalau sudah rapi, pakai Salin gambar lalu paste di Word.
          </Hint>
        )}

        {diagram && (
          <Hint>
            Generate ulang menimpa gambar diagram ini, termasuk yang sudah kamu
            rapikan sendiri. Kalau mau menyimpan yang sekarang, kembali ke
            daftar lalu pilih Buat baru.
          </Hint>
        )}
      </PromptCard>

      <DiagramEditor
        tabId={tabId}
        diagram={diagram}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onCreated={onCreated}
      />
    </Wrapper>
  )
})

DiagramDetail.displayName = 'DiagramDetail'

export default DiagramDetail
