import styled from 'styled-components'

// Fullscreen is not a nicety here: draw.io is a toolbar, a shape palette and a
// canvas, and inside a split editor pane there is no room for all three.
// Fixed to the viewport rather than the Fullscreen API so the rest of the app
// — toasts, the save indicator — stays on top of it.
//
// It stops at the app's own chrome rather than covering it: the top bar is
// 44px and the sidebar publishes its width as --sidebar-width (0 when
// collapsed), so the student can still see where they are and leave. On mobile
// there is no top bar and the sidebar is an overlay, so it takes the lot.
export const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-height: 0;

  ${({ $fullscreen }) => $fullscreen && `
    position: fixed;
    top: 44px;
    left: var(--sidebar-width, 240px);
    right: 0;
    bottom: 0;
    z-index: 60;
    padding: 0.75rem;
    background: var(--color-surface-app);

    @media (max-width: 768px) {
      top: 0;
      left: 0;
    }
  `}
`

export const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
`

export const Status = styled.span`
  flex: 1;
  font-size: 0.6875rem;
  color: var(--color-gray-400);
`

// draw.io's footer — the page tabs and the GitHub cat linking to their repo —
// is inside a cross-origin iframe, so no stylesheet of ours reaches it, and no
// URL parameter turns it off (pages=0 and noPages=1 both leave it there). The
// iframe is made taller than the box that shows it instead, and the footer
// falls below the crop. The page tabs go with it, which costs nothing here: a
// PBL diagram is one page, and each diagram is already its own row in the list
// beside this.
//
// shortcut: 38px is measured off the current embed, not published by it. If
// draw.io changes that footer this eats canvas or lets the cat back in —
// re-measure, or drop the crop.
export const FrameClip = styled.div`
  position: relative;
  flex: 1;
  height: ${({ $fullscreen }) => ($fullscreen ? 'auto' : '55vh')};
  /* The shape palette and Format are docked now and take the sides, so the
     canvas gets what is left — below this it is a strip. */
  min-height: 480px;
  overflow: hidden;
  border: 1px solid var(--color-gray-200);
  border-radius: 10px;
  background: var(--color-surface);
`

// An iframe is a replaced element: with height:auto it keeps its intrinsic
// 150px and ignores `bottom` however the box is anchored, so the extra height
// has to be stated outright.
export const Frame = styled.iframe`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: calc(100% + 38px);
  border: 0;
  background: var(--color-surface);
`

export const Placeholder = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  padding: 1.5rem;
  text-align: center;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--color-gray-500);
  border: 1px dashed var(--color-gray-200);
  border-radius: 10px;
  background: var(--color-surface);
`
