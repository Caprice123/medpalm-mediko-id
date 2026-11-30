import styled from 'styled-components'

// The editor owns the whole viewport below the app's top bar and never scrolls
// itself: the conversation and the document each scroll inside their own pane.
export const Wrapper = styled.div`
    background: var(--color-brand-blue-tint);
    height: calc(100vh - 44px);
    overflow: hidden;

    @media (max-width: 768px) {
      height: auto;
      overflow: visible;
    }

    /* Resize handle styles */
    .resize-handle-skripsi {
      width: 4px;
      background: var(--color-gray-200);
      cursor: col-resize;
      position: relative;
      transition: background 0.2s;
      user-select: none;

      &:hover {
        background: var(--color-brand-blue);
      }

      &[data-resize-handle-active="pointer"],
      &[data-resize-handle-active="keyboard"] {
        background: var(--color-brand-blue-deep);
      }

      /* Visual indicator */
      &::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 20px;
        height: 40px;
        background: transparent;
        border-left: 2px dotted var(--color-gray-400);
        border-right: 2px dotted var(--color-gray-400);
        opacity: 0;
        transition: opacity 0.2s;
        pointer-events: none;
      }

      &:hover::after {
        opacity: 1;
      }

      @media (max-width: 768px) {
        display: none;
      }
    }
`

// The two states the editor can open in instead of a document. Both are one
// small block on an otherwise empty page, so they sit in the middle of it
// rather than tucked under the top edge.
export const CenteredState = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem 1rem;
`

export const Container = styled.div`
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  height: 100%;

  /* Clipped sideways only, and with clip rather than hidden. An ancestor that
     clips establishes a scroll container even when it never scrolls, and that
     is what a sticky descendant measures itself against — which is why every
     section's toolbar sat still on a phone while it stuck on a desktop.
     Clipping one axis keeps a wide table from pushing the page sideways
     without creating that container; hidden on one axis would not, since it
     forces the other axis to scroll. */
  @media (max-width: 768px) {
    min-height: 100vh;
    max-width: 100%;
    height: initial;
    max-height: initial;
    overflow-x: clip;
    overflow-y: visible;
  }
`

export const EditorArea = styled.div`
  flex: 1;
  /* Without this a tall pane (a long document, a long conversation) pushes the
     row past the viewport instead of scrolling inside it. */
  min-height: 0;
  display: flex;
  overflow: hidden;

  /* The window is the one scrollport on a phone: this box has no bounded
     height there, so an auto overflow gave it a scrollbar it could never use
     while still capturing every sticky toolbar underneath it. */
  @media (max-width: 768px) {
    flex-direction: column;
    overflow-x: clip;
    overflow-y: visible;
  }
`

export const LoadingState = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 60px;
  font-size: 16px;
  color: var(--color-gray-500);
`

// Sits above the tab row, on every tab: the warning used to live only inside
// the "Tulis bagian dengan AI" modal, so a student working in the chat or the
// searcher never saw it at all.
export const AiDisclaimer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1.5rem;
  background: var(--color-warning-tint);
  color: var(--color-warning-text);
  border-bottom: 1px solid var(--color-gray-200);
  font-size: 0.78rem;
  line-height: 1.5;

  svg {
    flex-shrink: 0;
  }

  @media (max-width: 768px) {
    padding: 0.5rem 1rem;
  }
`
