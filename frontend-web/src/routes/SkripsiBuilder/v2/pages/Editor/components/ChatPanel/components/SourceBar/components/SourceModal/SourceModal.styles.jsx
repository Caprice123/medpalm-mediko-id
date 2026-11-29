import styled from 'styled-components'

export const Field = styled.div`
  margin-bottom: 1rem;
`

export const FieldLabel = styled.div`
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--color-gray-700);
  margin-bottom: 0.35rem;
`

export const Hint = styled.p`
  margin: 0.35rem 0 0;
  font-size: 0.72rem;
  line-height: 1.5;
  color: var(--color-gray-500);
`

export const DomainRow = styled.div`
  display: flex;
  gap: 0.4rem;
  align-items: flex-start;
`

export const DomainInput = styled.div`
  flex: 1;
  min-width: 0;
`

export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.5rem;
`

export const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.5rem;
  border: 1px solid var(--color-gray-300);
  border-radius: 999px;
  background: var(--color-gray-50);
  font-size: 0.72rem;
  color: var(--color-gray-700);
`

export const ChipRemove = styled.button`
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  color: var(--color-gray-500);
  line-height: 1;
  font-size: 0.9rem;

  &:hover {
    color: var(--color-danger);
  }
`
