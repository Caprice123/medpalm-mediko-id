import { memo } from 'react'
import { useSelector } from 'react-redux'
import { FaRegImage } from 'react-icons/fa'
import Button from '@components/common/Button'
import Textarea from '@components/common/Textarea'
import Loading from '@components/common/Loading'
import { selectDiagramsForTab } from '@store/skripsi/v2/reducer'
import DiagramCard from './components/DiagramCard'
import { useDiagramBuilder, QUICK_PROMPTS } from './hooks/useDiagramBuilder'
import {
  Panel, Body, Intro, SectionLabel, QuickPrompts, QuickPrompt, Hint,
  ResultsSection, ResultsTitle, EmptyHint,
} from './DiagramBuilderPanel.styles'

// The Diagram Builder draws a picture from a description.
//
// Three attempts live in this history. V1 built Mermaid and handed it to an
// Excalidraw canvas the student had to tidy, which drew in a sketchy style no
// one wants in a report. Then an image model drew the finished figure, which
// looked right but could not be corrected — an image is final. Now Eraser
// draws it AND hands back the short text the drawing came from, so the student
// edits a label and renders again.
const DiagramBuilderPanel = memo(({ tab, style }) => {
  const tabId = tab?.id ?? null
  const {
    description,
    setDescription,
    applyQuickPrompt,
    canGenerate,
    handleGenerate,
  } = useDiagramBuilder(tabId)

  const diagrams = useSelector(state => selectDiagramsForTab(state, tabId))
  const isGenerating = useSelector(state => state.skripsiV2.loading.isGeneratingDiagram)
  const isFetching = useSelector(state => state.skripsiV2.loading.isFetchingDiagrams)

  return (
    <Panel style={style}>
      <Body>
        <Intro>Buat gambar atau flowchart (mis. patofisiologi) dari deskripsi.</Intro>

        <SectionLabel>Prompt cepat</SectionLabel>
        <QuickPrompts>
          {QUICK_PROMPTS.map(prompt => (
            <QuickPrompt key={prompt.label} type="button" onClick={() => applyQuickPrompt(prompt.text)}>
              {prompt.label}
            </QuickPrompt>
          ))}
        </QuickPrompts>

        <Hint>Pilih prompt, sesuaikan bila perlu, lalu tekan Generate diagram.</Hint>

        <Textarea
          value={description}
          onChange={setDescription}
          placeholder="Flowchart patofisiologi crush syndrome..."
          rows={4}
        />

        <div>
          <Button variant="primary" onClick={handleGenerate} disabled={!canGenerate || isGenerating}>
            <FaRegImage /> {isGenerating ? 'Menggambar...' : 'Generate diagram'}
          </Button>
        </div>
      </Body>

      <ResultsSection>
        <ResultsTitle>Hasil</ResultsTitle>

        {isGenerating && <Loading text="Menggambar diagram..." />}

        {!isGenerating && isFetching && diagrams.length === 0 && <Loading text="Memuat diagram..." />}

        {!isGenerating && !isFetching && diagrams.length === 0 && (
          <EmptyHint>Belum ada diagram. Tulis deskripsinya di atas lalu generate.</EmptyHint>
        )}

        {diagrams.map((diagram) => (
          <DiagramCard key={diagram.id} tabId={tabId} diagram={diagram} />
        ))}
      </ResultsSection>
    </Panel>
  )
})

DiagramBuilderPanel.displayName = 'DiagramBuilderPanel'

export default DiagramBuilderPanel
