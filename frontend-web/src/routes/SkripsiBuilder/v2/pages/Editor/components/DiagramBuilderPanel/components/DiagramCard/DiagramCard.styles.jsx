import styled from 'styled-components'

export const Card = styled.figure`
  margin: 0;
  border: 1px solid var(--color-gray-200);
  border-radius: 10px;
  overflow: hidden;
  background: var(--color-surface);
`

export const Image = styled.img`
  display: block;
  width: 100%;
  height: auto;
  background: var(--color-gray-50);
`

export const Meta = styled.figcaption`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.6rem 0.75rem;
  border-top: 1px solid var(--color-gray-200);
`

export const Caption = styled.span`
  flex: 1;
  font-size: 0.78rem;
  color: var(--color-gray-600);
  word-break: break-word;
`

export const Actions = styled.div`
  display: inline-flex;
  gap: 0.375rem;
  flex-shrink: 0;
`

export const Editor = styled.div`
  padding: 0 0.75rem 0.75rem;
  border-top: 1px solid var(--color-gray-200);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`

export const EditorHint = styled.p`
  margin: 0.5rem 0 0;
  font-size: 0.72rem;
  line-height: 1.5;
  color: var(--color-gray-500);
`

// Monospace because this is code, not prose: the indentation is what groups the
// boxes, so it has to line up on screen the way it does in the file.
export const CodeArea = styled.textarea`
  width: 100%;
  min-height: 9rem;
  resize: vertical;
  padding: 0.5rem 0.6rem;
  border: 1px solid var(--color-gray-300);
  border-radius: 6px;
  background: var(--color-gray-50);
  color: var(--color-gray-800);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  line-height: 1.6;
  outline: none;

  &:focus {
    border-color: var(--color-brand-blue);
  }

  &:disabled {
    opacity: 0.6;
  }
`
