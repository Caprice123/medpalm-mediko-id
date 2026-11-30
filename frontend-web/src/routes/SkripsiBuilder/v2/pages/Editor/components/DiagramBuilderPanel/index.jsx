import { memo } from 'react'
import { useSelector } from 'react-redux'
import { selectDiagramsForTab } from '@store/skripsi/v2/reducer'
import DiagramList from './components/DiagramList'
import DiagramDetail from './components/DiagramDetail'
import { useDiagramBuilder } from './hooks/useDiagramBuilder'
import { Panel } from './DiagramBuilderPanel.styles'

// The Diagram Builder: a list of what this tab has made, and a page per
// diagram holding its prompt and its editor.
//
// Four attempts live in this history, and the first three failed the same way.
// V1 handed Mermaid to a sketch canvas whose arrows did not re-route, so the
// diagram fell apart as soon as a box was moved. Then an image model drew the
// finished figure — which looked right and could not be corrected at all.
// Then Eraser, which drew it AND returned its source, but editing meant typing
// in a text box and asking for the picture again.
//
// Now the AI is asked only which boxes exist and what points at what. The
// layout is worked out on the server and written as a draw.io file, which
// opens in a real diagram editor and saves itself as it is edited. After the
// generate the AI is out of it: the diagram is a document.
const DiagramBuilderPanel = memo(({ tab, style }) => {
  const tabId = tab?.id ?? null
  const { view, activeId, openDiagram, createDiagram, handleCreated, backToList } = useDiagramBuilder(tabId)

  // Read from the store rather than held in the hook, so a regenerate or an
  // autosave reaches the open page without being threaded back through it.
  const diagrams = useSelector(state => selectDiagramsForTab(state, tabId))
  const activeDiagram = activeId ? diagrams.find(item => item.id === activeId) : null

  return (
    <Panel style={style}>
      {view === 'list' ? (
        <DiagramList tabId={tabId} onOpen={openDiagram} onCreate={createDiagram} />
      ) : (
        <DiagramDetail
          tabId={tabId}
          diagram={activeDiagram}
          onBack={backToList}
          onCreated={handleCreated}
        />
      )}
    </Panel>
  )
})

DiagramBuilderPanel.displayName = 'DiagramBuilderPanel'

export default DiagramBuilderPanel
