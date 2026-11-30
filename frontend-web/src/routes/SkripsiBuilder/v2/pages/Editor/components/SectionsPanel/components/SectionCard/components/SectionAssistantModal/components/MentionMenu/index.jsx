import { Menu, Empty, Option, At, OptionLabel, Kind } from './MentionMenu.styles'

// What "@" offers while the student is typing it.
//
// The menu is the only thing that decides what gets attached: a section title
// has spaces in it, so the label sitting in the prompt can never be tokenised
// back out of the sentence reliably — it is read back by exact match instead,
// and this is where that exact text comes from.
//
// onMouseDown rather than onClick: the textarea loses focus on mouse-down, and
// a click handler would fire after the caret has already moved.
const MentionMenu = ({ matches, activeIndex, onHover, onPick }) => (
  <Menu role="listbox" aria-label="Konteks yang bisa disebut">
    {matches.length === 0 ? (
      <Empty>Tidak ada konteks yang cocok.</Empty>
    ) : matches.map((option, index) => (
      <Option
        key={`${option.type}-${option.sectionId ?? option.label}`}
        type="button"
        role="option"
        aria-selected={index === activeIndex}
        $active={index === activeIndex}
        onMouseEnter={() => onHover(index)}
        onMouseDown={(event) => {
          event.preventDefault()
          onPick(option)
        }}
      >
        <At>@</At>
        <OptionLabel>{option.label}</OptionLabel>
        <Kind>{option.kind}</Kind>
      </Option>
    ))}
  </Menu>
)

export default MentionMenu
