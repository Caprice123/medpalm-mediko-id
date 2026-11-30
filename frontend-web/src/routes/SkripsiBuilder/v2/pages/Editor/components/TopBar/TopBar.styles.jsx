import styled from 'styled-components'

// Wraps rather than compresses. Between the phone breakpoint and a wide
// window there is a band where "Kembali", the title and four controls all
// want one row and none of them fit: without the wrap the title is squeezed
// onto two lines and clipped mid-word while the buttons lose their padding.
export const TopBar = styled.div`
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-gray-200);
  padding: 16px 24px;
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: space-between;
  align-items: center;

  @media (max-width: 768px) {
    padding: 0.75rem 1rem;
  }
`

// `min-width` is what decides when the actions drop to their own row: the
// title shortens to this and then stops, instead of collapsing to nothing and
// leaving a row of half-crushed buttons.
export const SetTitleWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 14rem;
  min-width: 0;
  justify-content: center;
`

// One line, cut with an ellipsis. A PBL title is a whole scenario name and
// wraps to two or three lines given the chance, which is what was pushing the
// bar out of shape; the full text stays reachable through the `title`
// attribute the component sets.
export const SetTitle = styled.h2`
  font-size: 18px;
  font-weight: 600;
  color: var(--color-gray-800);
  margin: 0;
  text-align: center;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  @media (max-width: 768px) {
    font-size: 1rem;
  }
`

export const SetTitleInput = styled.input`
  font-size: 18px;
  font-weight: 600;
  color: var(--color-gray-800);
  padding: 8px 12px;
  border: 2px solid var(--color-brand-blue);
  border-radius: 6px;
  outline: none;
  background: var(--color-surface);
  text-align: center;
  min-width: 300px;

  &:focus {
    border-color: var(--color-brand-blue-deep);
  }

  &::placeholder {
    color: var(--color-gray-400);
    font-weight: 400;
  }

  @media (max-width: 768px) {
    font-size: 1rem;
    min-width: auto;
    width: 100%;
    padding: 0.5rem;
  }
`

export const TopActions = styled.div`
  display: flex;
  gap: 12px;
  flex-shrink: 0;
  /* Keeps the group on the right once the bar has wrapped it onto its own row. */
  margin-left: auto;

  @media (max-width: 768px) {
    display: none;
  }
`
