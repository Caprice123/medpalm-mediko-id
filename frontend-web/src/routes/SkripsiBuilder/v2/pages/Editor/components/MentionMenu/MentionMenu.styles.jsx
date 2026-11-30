import styled from 'styled-components'

// Below the box by default, above it when there is no room — see
// useMentionMenu, which measures that and sets $placement.
export const Menu = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  ${({ $placement }) => ($placement === 'top'
    ? 'bottom: calc(100% + 0.35rem);'
    : 'top: calc(100% + 0.35rem);')}
  z-index: 5;
  max-height: 220px;
  overflow-y: auto;
  padding: 0.3rem;
  border: 1.5px solid var(--color-border-strong);
  border-radius: 10px;
  background: var(--color-surface);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
`

export const Empty = styled.p`
  margin: 0;
  padding: 0.55rem;
  font-size: 0.8125rem;
  color: var(--color-gray-500);
`

export const Option = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.4rem 0.55rem;
  border: none;
  border-radius: 7px;
  background: ${props => (props.$active ? 'var(--color-brand-blue-tint)' : 'transparent')};
  color: ${props => (props.$active ? 'var(--color-brand-blue-deep)' : 'var(--color-gray-900)')};
  font-size: 0.8125rem;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--color-brand-blue-tint);
    color: var(--color-brand-blue-deep);
  }
`

export const At = styled.span`
  color: var(--color-brand-blue);
  font-weight: 700;
`

export const OptionLabel = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const Kind = styled.span`
  flex-shrink: 0;
  font-size: 0.6875rem;
  color: var(--color-gray-400);
  white-space: nowrap;
`
