import styled from 'styled-components'

// The pane the Diagram Builder occupies. Scrolling belongs to whichever page
// is inside it — the list and the detail scroll different amounts, and the
// editor must be able to fill the height without the pane scrolling past it.
export const Panel = styled.div`
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  overflow: hidden;

  @media (max-width: 768px) {
    height: auto;
    border-bottom: 1px solid var(--color-gray-200);
  }
`
