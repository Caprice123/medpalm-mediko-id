import styled from 'styled-components'

export const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.875rem;
  overflow-y: auto;
`

export const Intro = styled.p`
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--color-gray-600);
`

export const Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`

// The whole row opens the diagram. A "Detail" button beside the text would be
// a second target for the only thing a row does.
export const Row = styled.button`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  width: 100%;
  padding: 0.75rem 0.875rem;
  text-align: left;
  border: 1px solid var(--color-gray-200);
  border-radius: 10px;
  background: var(--color-surface);
  cursor: pointer;

  &:hover {
    border-color: var(--color-brand-blue);
  }
`

export const RowTitle = styled.span`
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--color-gray-700);
`

export const RowMeta = styled.span`
  font-size: 0.6875rem;
  color: var(--color-gray-400);
`
