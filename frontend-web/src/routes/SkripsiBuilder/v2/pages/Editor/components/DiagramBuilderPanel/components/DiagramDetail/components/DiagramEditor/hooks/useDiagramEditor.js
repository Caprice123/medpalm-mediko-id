import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { setTimeout, clearTimeout } from 'worker-timers'
import { createBlankDiagram, saveDiagram } from '@store/skripsi/v2'
import { actions as commonActions } from '@store/common/reducer'

// draw.io is an application, not a component: it runs inside an iframe and is
// spoken to over postMessage. This hook is that conversation.
//
// Everything is addressed to this one origin, and every message is checked
// against it before being read — any window on the page can post to an iframe,
// and what arrives here is written straight into the student's report.
export const EDITOR_ORIGIN = 'https://embed.diagrams.net'

// proto=json is what turns the embed into this protocol at all.
//
// The UI is draw.io's classic one, with the shape palette docked down the left
// and Format docked down the right. ui=min was tried first and gives the
// current builds' floating panels instead: Bentuk-bentuk and Format open as
// windows over the drawing, which is worse in a pane this size because they
// cover the thing being edited. libraries=1 is what puts shapes in that
// palette — without it the sidebar is there and empty.
//
// noSaveBtn does not remove a button, it merges the two: draw.io's footer ends
// up with one "Save and Exit" instead of Save beside Exit. It is left in place
// and wired below — the work is already autosaved, so what the student means by
// pressing it is "I am done here", and the handler answers that by closing
// fullscreen.
//
// The shape library sidebar is left off: a PBL flowchart is boxes, diamonds and
// arrows, and the sidebar spends a third of a narrow pane offering UML and AWS
// icons. configure=1 is what lets the font below be set.
const EDITOR_URL = `${EDITOR_ORIGIN}/?embed=1&proto=json&spin=1&libraries=1&noSaveBtn=1&noExitBtn=1&configure=1`

// draw.io asks for its configuration before it starts, and this is the answer.
// A box the student adds by hand then matches the generated ones without them
// touching the font picker - the report around it is Times New Roman, and
// draw.io's own default is Helvetica.
const EDITOR_CONFIG = {
  defaultFonts: ['Times New Roman', 'Arial', 'Calibri', 'Cambria', 'Courier New'],
  // Which sections the shape palette opens with. A PBL diagram is boxes,
  // diamonds and arrows, so the palette shows those rather than spending a
  // narrow sidebar on UML and AWS icons — "Bentuk Lainnya" still has the rest.
  defaultLibraries: 'general;flowchart',
  defaultVertexStyle: {
    fontFamily: 'Times New Roman',
    fontSize: '12',
    rounded: '0',
    whiteSpace: 'wrap',
    html: '1',
  },
  defaultEdgeStyle: {
    fontFamily: 'Times New Roman',
    fontSize: '11',
    edgeStyle: 'orthogonalEdgeStyle',
    rounded: '0',
    html: '1',
  },
}

// Long enough that a drag is one save and not forty, short enough that the
// work is on the server before the student's attention has moved on.
const AUTOSAVE_DELAY = 1500

// How the canvas opens.
//
// `scale` is the field that decides it — `zoom`, which reads like the obvious
// name, is accepted and silently ignored (load with zoom:1.5 and the editor
// stays at 1; with scale:1.5 it is at 1.5). Without it the embed fits the file
// to the pane, and a tall patofisiologi chart opens at 13% with unreadable
// labels.
//
// zoomEvents asks the embed to report every zoom change back as
// `{event:'zoom', scale}`. Without it the bar's percentage would be right only
// until the student used Ctrl+scroll — the embed volunteers its scale
// otherwise only on load.
const LOAD_VIEW = { border: 20, zoomEvents: true }

const DEFAULT_ZOOM = 1

// The zoom each diagram was last left at, for as long as the editor page is
// open. Going back to the list unmounts the iframe, so without this every
// return to a diagram starts at 100% and the student re-does the same zoom.
// A Map rather than storage: it is a view preference, not the student's work,
// and it has no business surviving a reload.
const zoomByDiagram = new Map()

// What goes to Word. xmlpng is an ordinary PNG with the diagram source kept in
// its metadata, so the picture in the document can be dragged back into
// draw.io and edited instead of being redrawn. scale 2 because a 1x export of
// 11pt labels prints blurred.
const EXPORT_REQUEST = {
  action: 'export',
  format: 'xmlpng',
  scale: 2,
  border: 10,
  background: '#ffffff',
}

const COPIED_FEEDBACK_MS = 2000

export const useDiagramEditor = ({ tabId, diagram, onExit, onCreated }) => {
  const dispatch = useDispatch()
  const frameRef = useRef(null)
  const timerRef = useRef(null)

  // What the canvas is already showing. Every save round-trips the file back
  // through the store, and re-loading it would throw away the selection and
  // the undo history in the middle of an edit — so a load is only sent for a
  // file the editor has not seen, which is a regenerate or a different
  // diagram.
  const loadedRef = useRef(null)

  // One create at a time. Autosave fires per change, and the first few land
  // while the create is still in flight; without this each would make its own
  // row and the student's drawing would be split across them.
  const creatingRef = useRef(false)

  // The editor is only ready once it says so; a load sent before its `init`
  // arrives is dropped silently and the student gets an empty canvas.
  const [isReady, setIsReady] = useState(false)
  const [savedAt, setSavedAt] = useState(null)
  const [isCopied, setIsCopied] = useState(false)
  const copyTimerRef = useRef(null)

  // Tracked, but not shown: the bar had a Word-style percentage and it was
  // dropped again. What it is still for is the memory below — reopening a
  // diagram puts the canvas back at the zoom it was left at.
  const zoomKey = diagram?.id ?? 'baru'
  const [zoom, setZoom] = useState(() => zoomByDiagram.get(zoomKey) ?? DEFAULT_ZOOM)

  const post = useCallback((message) => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify(message), EDITOR_ORIGIN)
  }, [])

  // Read through a ref inside the listener so a save in flight always carries
  // the diagram the editor currently holds, without tearing down and
  // re-attaching the listener — which would reload the canvas mid-edit.
  const targetRef = useRef({ tabId, diagramId: diagram?.id ?? null })
  targetRef.current = { tabId, diagramId: diagram?.id ?? null }

  const onExitRef = useRef(onExit)
  onExitRef.current = onExit

  const onCreatedRef = useRef(onCreated)
  onCreatedRef.current = onCreated

  // Where a save goes depends on whether the diagram exists yet: the canvas
  // opens empty with no row behind it, so the first save is what creates one.
  const persist = useCallback(async (xml) => {
    const { tabId: currentTab, diagramId } = targetRef.current
    loadedRef.current = xml

    if (diagramId) {
      const saved = await dispatch(saveDiagram(currentTab, diagramId, xml))
      // The row the store now holds, not what was sent: the server trims, and
      // a byte of difference here would read as a new file and reload it.
      loadedRef.current = saved?.xml ?? xml
      return
    }

    if (creatingRef.current) return

    creatingRef.current = true
    try {
      const created = await dispatch(createBlankDiagram(currentTab, xml))
      loadedRef.current = created?.xml ?? xml
      // The panel moves to the new row, which is also how targetRef picks up
      // the id for every save after this one.
      if (created?.id) onCreatedRef.current?.(created.id)
    } finally {
      creatingRef.current = false
    }
  }, [dispatch])

  // draw.io renders the picture itself and sends it back as a data URI; this is
  // what happens to it. The clipboard is the short road into Word — paste and
  // the figure is in the document, sized and positioned like any other image.
  // A browser that will not write an image to the clipboard gets the file
  // downloaded instead, which is one Insert > Pictures away.
  const deliverExport = useCallback(async (dataUri) => {
    if (!dataUri) return

    try {
      const blob = await (await fetch(dataUri)).blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])

      setIsCopied(true)
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setIsCopied(false), COPIED_FEEDBACK_MS)
    } catch {
      try {
        const link = document.createElement('a')
        link.href = dataUri
        link.download = 'diagram.png'
        link.click()
      } catch {
        dispatch(commonActions.setError('Gagal menyalin diagram. Coba lagi.'))
      }
    }
  }, [dispatch])

  // Read by the two load calls above, which run inside the message listener
  // and must not re-attach it every time the zoom changes.
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  zoomByDiagram.set(zoomKey, zoom)

  const copyImage = useCallback(() => {
    if (isReady) post(EXPORT_REQUEST)
  }, [isReady, post])

  useEffect(() => () => clearTimeout(copyTimerRef.current), [])

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== EDITOR_ORIGIN) return
      if (event.source !== frameRef.current?.contentWindow) return

      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        // The embed also emits plain-string events on older protocols.
        return
      }

      // Sent once, before init, and the editor waits for it.
      if (message.event === 'configure') {
        post({ action: 'configure', config: EDITOR_CONFIG })
        return
      }

      if (message.event === 'init') {
        setIsReady(true)
        loadedRef.current = diagram?.xml || ''
        post({ action: 'load', xml: loadedRef.current, autosave: 1, scale: zoomRef.current, ...LOAD_VIEW })
        return
      }

      // The bare Exit button. Hidden by noExitBtn, so in practice leaving
      // happens through the save below — this is here because the button can
      // come back by changing one URL parameter.
      if (message.event === 'exit') {
        onExitRef.current?.()
        return
      }

      // Sent for every zoom, ours or the student's own Ctrl+scroll, because
      // the load above asked for zoomEvents.
      if (message.event === 'zoom') {
        if (typeof message.scale === 'number') setZoom(message.scale)
        return
      }

      // The answer to a "Salin gambar" press.
      if (message.event === 'export') {
        deliverExport(message.data)
        return
      }

      // autosave fires on every change, so the save itself is debounced: the
      // request is what costs, not the event. A deliberate save is not made to
      // wait — the student is leaving, and the timer would be torn down with
      // the listener.
      if (message.event === 'autosave' || message.event === 'save') {
        if (!message.xml) return

        // The two events are the two intents, and the embed separates them
        // cleanly: editing a box posts `autosave`, and `save` arrives only
        // when "Simpan & Keluar" is pressed — no `exit` event and no `exit`
        // flag, whatever the docs say, so the event name is the whole signal.
        // Checked against the live embed rather than read: an untouched editor
        // sits for twelve seconds posting nothing but configure/init/load.
        const leaving = message.event === 'save'

        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(async () => {
          await persist(message.xml)
          setSavedAt(Date.now())
          // After the save, so closing the editor means the work is in.
          if (leaving) onExitRef.current?.()
        }, leaving ? 0 : AUTOSAVE_DELAY)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [persist, post, deliverExport, diagram?.xml])

  // A regenerate replaces the file under the editor, so the canvas is told to
  // load the new one rather than being left showing the old drawing.
  useEffect(() => {
    if (!isReady) return

    const xml = diagram?.xml || ''
    if (xml === loadedRef.current) return

    loadedRef.current = xml
    post({ action: 'load', xml, autosave: 1, scale: zoomRef.current, ...LOAD_VIEW })
  }, [isReady, post, diagram?.xml])

  return {
    frameRef,
    editorUrl: EDITOR_URL,
    isReady,
    savedAt,
    copyImage,
    isCopied,
  }
}
