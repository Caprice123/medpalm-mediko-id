import styled from 'styled-components'
import { Bar as ContextRow } from '../ContextBar/ContextBar.styles'

// The same row as the context bar, stacked under it: two things that change
// the answer, read the same way on the way to pressing Kirim. Only the border
// differs — two identical rows in a column would draw a double line.
export const Bar = styled(ContextRow)`
  border-top: 1px dashed var(--color-gray-200);
`
