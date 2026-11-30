import styled from 'styled-components'

export const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.875rem;
  overflow-y: auto;
`

export const BackRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
`

export const PromptCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid var(--color-gray-200);
  border-radius: 10px;
  background: var(--color-surface);
`

export const CardTitle = styled.h4`
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-gray-700);
`

export const Hint = styled.p`
  margin: 0;
  font-size: 0.6875rem;
  line-height: 1.5;
  color: var(--color-gray-400);
`

// The checklist collapses by default: most diagrams are drawn from the
// sentence alone, and an always-open list of every section pushes the editor
// off the screen.
export const ContextToggle = styled.button`
  align-self: flex-start;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-brand-blue);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`

export const ContextBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 0.25rem;
`

export const QuickPrompts = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`

export const QuickPrompt = styled.button`
  border: 1px solid var(--color-gray-200);
  background: var(--color-surface);
  border-radius: 999px;
  padding: 0.3rem 0.8rem;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--color-gray-700);
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;

  &:hover:not(:disabled) {
    border-color: var(--color-brand-blue);
    color: var(--color-brand-blue);
    background: var(--color-brand-blue-tint);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`
