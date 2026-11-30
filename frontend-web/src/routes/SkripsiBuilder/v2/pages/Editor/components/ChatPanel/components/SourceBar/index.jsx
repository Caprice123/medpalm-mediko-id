import { FaSlidersH } from 'react-icons/fa'
import { BarLabel, Summary, EditHint } from '../ContextBar/ContextBar.styles'
import SourceSettingsModal from '../../../SourceSettingsModal'
import { useSourceSettings } from '../../../SourceSettingsModal/hooks/useSourceSettings'
import { Bar } from './SourceBar.styles'

// What the chat is allowed to search, shown next to what it is allowed to read.
//
// These used to be admin-only constants, which made the one person who knows
// the topic — the student writing about it — the one person who could not
// widen the search. The admin default still applies to every report that has
// not been changed.
const SourceBar = ({ uniqueId }) => {
  const {
    isOpen, open, close, draft, setRecency, setMaxSources,
    domainInput, setDomainInput, addDomain, removeDomain, isDomainFull,
    summary, isSaving, save,
  } = useSourceSettings(uniqueId)

  return (
    <>
      <Bar type="button" onClick={open} title="Atur sumber yang dicari AI">
        <BarLabel>Sumber</BarLabel>
        <Summary>{summary.join(' · ')}</Summary>
        <EditHint><FaSlidersH /> Atur</EditHint>
      </Bar>

      <SourceSettingsModal
        isOpen={isOpen}
        onClose={close}
        draft={draft}
        setRecency={setRecency}
        setMaxSources={setMaxSources}
        domainInput={domainInput}
        setDomainInput={setDomainInput}
        addDomain={addDomain}
        removeDomain={removeDomain}
        isDomainFull={isDomainFull}
        isSaving={isSaving}
        onSave={save}
      />
    </>
  )
}

export default SourceBar
