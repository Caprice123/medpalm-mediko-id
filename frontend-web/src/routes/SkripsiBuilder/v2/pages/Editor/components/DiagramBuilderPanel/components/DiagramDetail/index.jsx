import { memo } from 'react'
import { useSelector } from 'react-redux'
import { FaArrowLeft } from 'react-icons/fa'
import { TbSitemap } from 'react-icons/tb'
import Button from '@components/common/Button'
import Textarea from '@components/common/Textarea'
import MentionMenu from '../../../MentionMenu'
import DiagramEditor from './components/DiagramEditor'
import { useDiagramDetail, QUICK_PROMPTS } from './hooks/useDiagramDetail'
import {
  Wrapper, BackRow, PromptCard, CardTitle, Hint, PromptBox,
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
    description, setDescription, handleDescriptionKeyDown, applyQuickPrompt,
    mention,
    canGenerate, handleGenerate,
    isFullscreen, toggleFullscreen,
  } = useDiagramDetail({ tabId, diagram, onCreated })

  const isGenerating = useSelector(state => state.skripsiV2.loading.isGeneratingDiagram)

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

        <PromptBox>
          {mention.isMenuOpen && (
            <MentionMenu
              matches={mention.matches}
              activeIndex={mention.activeIndex}
              onHover={mention.setActiveIndex}
              onPick={mention.pick}
            />
          )}
          <Textarea
            value={description}
            onChange={setDescription}
            onKeyDown={handleDescriptionKeyDown}
            placeholder="Flowchart patofisiologi gagal jantung kongestif, dari beban tekanan sampai edema paru"
            rows={3}
            disabled={isGenerating}
          />
        </PromptBox>

        <Hint>
          Tulis <kbd>@</kbd> untuk menyebut kasus PBL, daftar referensi, atau bagian
          laporan. Yang disebut ikut dikirim, jadi diagramnya disusun dari isi
          laporan itu — bukan dari pengetahuan umum model.
        </Hint>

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
