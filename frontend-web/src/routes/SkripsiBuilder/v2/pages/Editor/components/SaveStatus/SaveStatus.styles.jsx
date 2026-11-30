import styled, { keyframes } from 'styled-components'

const spin = keyframes`
  to { transform: rotate(360deg); }
`

// A fixed width, so the bar never reflows as the state changes. Wide enough
// for the longest label it carries; the failure label is the one that may run
// past it, and that one is allowed to, because by then the layout is the least
// of the student's problems.
export const Status = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.35rem;
  flex-shrink: 0;
  min-width: 7.5rem;
  padding: 0;
  border: 0;
  background: none;
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 500;
  font-family: inherit;
  color: ${({ $failed }) => ($failed ? 'var(--color-danger)' : 'var(--color-gray-500)')};
  cursor: ${({ $failed }) => ($failed ? 'pointer' : 'default')};

  svg {
    flex-shrink: 0;
    color: ${({ $failed }) => ($failed ? 'var(--color-danger)' : 'var(--color-brand-green-darker)')};
  }

  &:disabled {
    cursor: default;
  }
`

export const Spinner = styled.span`
  display: inline-flex;
  animation: ${spin} 0.9s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`
