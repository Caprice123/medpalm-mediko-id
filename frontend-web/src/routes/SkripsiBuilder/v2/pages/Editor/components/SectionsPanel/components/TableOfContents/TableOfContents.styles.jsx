import styled from 'styled-components'

// The same card in both places. As a rail it fills the column beside the
// sheet; too narrow for that and it becomes a drawer over the right edge of
// the window, opened from the floating button below.
//
// The drawer is anchored to the viewport rather than to the document pane on
// purpose: on a phone the pane has no height of its own, so a pane-anchored
// drawer was as tall as the whole report and its launcher ended up past the
// last section.
//
// It used to be a strip pinned to the top of the pane instead, which put it in
// the one place every section's editor toolbar also parks itself — two sticky
// boxes at top: 0 of the same scrollport, the toolbar painting over it. A
// drawer is out of that flow entirely, so neither has to give way.
export const Outline = styled.div`
  background: var(--color-surface);
  border: 1px solid var(--color-gray-200);
  display: flex;
  flex-direction: column;
  overflow: hidden;

  ${({ $rail }) => ($rail ? `
    min-height: 0;
    border-radius: 12px;
    box-shadow: 0 1px 2px rgba(11, 20, 25, 0.04);
  ` : `
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    width: min(320px, 85vw);
    border-radius: 12px 0 0 12px;
    box-shadow: -8px 0 24px rgba(11, 20, 25, 0.12);
  `)}
`

// Floating in the viewport's bottom-right corner, not the pane's.
//
// Anchored to the pane it sank to the foot of the document on a phone: the
// mobile layout lets the page grow instead of giving the pane a height, so
// `bottom` resolved against the whole scrolling content and the launcher sat
// below the last section, where nobody scrolls to find it.
export const Launcher = styled.button`
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.9rem;
  border: 1px solid var(--color-gray-200);
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: 0 2px 8px rgba(11, 20, 25, 0.12);
  color: var(--color-gray-700);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--color-gray-50);
  }

  svg {
    color: var(--color-gray-400);
  }
`

// Closes the drawer on a click anywhere outside it, which is the only way out
// besides the header — the document underneath is not meant to be typed in
// while it is open.
export const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 59;
  background: rgba(11, 20, 25, 0.25);
`

// As a rail there is nothing to close — the outline is simply there — so the
// same header is rendered as a plain row rather than as a button.
export const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.875rem;
  color: var(--color-gray-700);
  font-size: 0.8125rem;
  font-weight: 600;

  svg {
    color: var(--color-gray-400);
  }
`

export const ToggleRow = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.6rem 0.875rem;
  border: none;
  background: var(--color-surface);
  color: var(--color-gray-700);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--color-gray-50);
  }

  svg {
    color: var(--color-gray-400);
  }
`

export const ToggleLabel = styled.span`
  flex: 1;
  text-align: left;
`

export const Count = styled.span`
  color: var(--color-gray-400);
  font-weight: 500;
`

export const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.25rem 0.5rem 0.5rem;
  border-top: 1px solid var(--color-gray-200);
`

export const Hint = styled.p`
  margin: 0;
  padding: 0.5rem 0.875rem 0.75rem;
  font-size: 0.6875rem;
  color: var(--color-gray-400);
  border-top: 1px solid var(--color-gray-200);
`
