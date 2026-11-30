import { FaPlus, FaTimes } from 'react-icons/fa'
import Modal from '@components/common/Modal'
import Button from '@components/common/Button'
import TextInput from '@components/common/TextInput'
import Dropdown from '@components/common/Dropdown'
import { RECENCY_OPTIONS, MAX_SOURCE_OPTIONS } from './hooks/useSourceSettings'
import {
  Field, FieldLabel, Hint, DomainRow, DomainInput, Chips, Chip, ChipRemove,
} from './SourceSettingsModal.styles'

// Where the student decides what the AI may search. The admin sets a default
// for the faculty; this is how one report departs from it — a topic that only
// exists in Indonesian repositories needs a wider net than a faculty default
// pinned to PubMed, and waiting for an admin to widen it is not workable.
//
// Opened from two places that read the same row: the AI Chat tab's "Sumber"
// bar, and the draft mode of the section assistant. The assistant hides itself
// while this is open, which is why the cancel label is a prop — there it reads
// "Kembali", because that is what the button does.
const SourceSettingsModal = ({
  isOpen,
  onClose,
  cancelLabel = 'Batal',
  draft,
  setRecency,
  setMaxSources,
  domainInput,
  setDomainInput,
  addDomain,
  removeDomain,
  isDomainFull,
  isSaving,
  onSave,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="Sumber pencarian AI"
    footer={(
      <>
        <Button variant="secondary" onClick={onClose} disabled={isSaving}>{cancelLabel}</Button>
        <Button variant="primary" onClick={onSave} disabled={isSaving}>
          {isSaving ? 'Menyimpan...' : 'Simpan'}
        </Button>
      </>
    )}
  >
    <Field>
      <FieldLabel>Batas waktu</FieldLabel>
      <Dropdown
        options={RECENCY_OPTIONS}
        value={RECENCY_OPTIONS.find(option => option.value === draft.recency) || RECENCY_OPTIONS[0]}
        onChange={(option) => setRecency(option?.value ?? '')}
        isClearable={false}
        usePortal
      />
      <Hint>
        Biarkan &quot;Tanpa batas waktu&quot; untuk PBL — guideline yang dikutip laporan
        biasanya terbitan lama dan akan tersembunyi kalau dibatasi.
      </Hint>
    </Field>

    <Field>
      <FieldLabel>Domain yang dicari</FieldLabel>
      <DomainRow>
        <DomainInput>
          <TextInput
            value={domainInput}
            onChange={setDomainInput}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              // Otherwise Enter submits whatever form the modal sits in and
              // closes the dialog instead of adding the domain.
              event.preventDefault()
              addDomain()
            }}
            placeholder="pubmed.ncbi.nlm.nih.gov"
            size="small"
            disabled={isDomainFull}
          />
        </DomainInput>
        <Button variant="secondary" size="small" onClick={addDomain} disabled={isDomainFull}>
          <FaPlus /> Tambah
        </Button>
      </DomainRow>

      {draft.domains.length > 0 && (
        <Chips>
          {draft.domains.map(host => (
            <Chip key={host}>
              {host}
              <ChipRemove type="button" onClick={() => removeDomain(host)} aria-label={`Hapus ${host}`}>
                <FaTimes />
              </ChipRemove>
            </Chip>
          ))}
        </Chips>
      )}

      <Hint>
        {draft.domains.length === 0
          ? 'Kosong berarti seluruh web. Tambahkan domain untuk membatasi — mis. pubmed.ncbi.nlm.nih.gov, who.int, kemkes.go.id.'
          : 'Hanya domain di atas yang akan dicari. Kosongkan semuanya untuk kembali mencari seluruh web.'}
      </Hint>
    </Field>

    <Field>
      <FieldLabel>Maksimal sumber per draf</FieldLabel>
      <Dropdown
        options={MAX_SOURCE_OPTIONS}
        value={MAX_SOURCE_OPTIONS.find(option => option.value === draft.maxSources) || MAX_SOURCE_OPTIONS[2]}
        onChange={(option) => setMaxSources(option?.value ?? 8)}
        isClearable={false}
        usePortal
      />
      <Hint>
        Makin banyak sumber, makin lengkap tapi makin lama. Sumbernya baru masuk ke
        Referensi kalau drafnya benar-benar dipakai.
      </Hint>
    </Field>
  </Modal>
)

export default SourceSettingsModal
