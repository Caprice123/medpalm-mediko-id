import { useSelector } from 'react-redux'
import SettingsModal from '@components/common/SettingsModal'
import TextInput from '@components/common/TextInput'
import NumberInput from '@components/common/NumberInput'
import Textarea from '@components/common/Textarea'
import Dropdown from '@components/common/Dropdown'
import { aiModelsGrouped, getModelLabel } from '@config/aiModels'
import { usePblSettings } from './hooks/usePblSettings'
import {
  FormGroup, Label, HintText, SectionDivider, TwoUp, ToggleSwitch, ToggleSlider,
} from './SettingsModal.styles'

// Rewriting text the student already wrote needs no search, so that setting
// stays on Gemini.
const TEXT_MODEL_OPTIONS = aiModelsGrouped.filter(group => group.label === 'GEMINI')

// Answering in the chat and drafting a new section both have to come back with
// references, which is what a Perplexity model does and a Gemini one cannot.
// Gemini is still listed: it answers, just without sources.
const SOURCED_MODEL_OPTIONS = aiModelsGrouped

// Blank is "no limit" — the value Perplexity reads as "do not send the filter".
const RECENCY_OPTIONS = [
  { value: '', label: 'Tanpa batas waktu' },
  { value: 'day', label: '24 jam terakhir' },
  { value: 'week', label: 'Seminggu terakhir' },
  { value: 'month', label: 'Sebulan terakhir' },
  { value: 'year', label: 'Setahun terakhir' },
]

// The same values the editor's own dropdown offers, kept in range of what the
// server accepts (3-15).
const MAX_SOURCE_OPTIONS = [3, 5, 8, 10, 12, 15].map(count => ({
  value: String(count),
  label: `${count} sumber`,
}))

const ACCESS_TYPE_OPTIONS = [
  { value: 'free', label: 'Gratis' },
  { value: 'credits', label: 'Credits' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'subscription_and_credits', label: 'Subscription & Credits' },
]

const Toggle = ({ id, checked, onChange }) => (
  <ToggleSwitch>
    <input id={id} type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    <ToggleSlider />
  </ToggleSwitch>
)

// One panel per section, each with its own switch and credit cost, so an admin
// can leave the Searcher on while the Diagram Builder is off.
const PblSettingsModal = ({ isOpen, onClose }) => {
  const { form } = usePblSettings(onClose)
  const isSaving = useSelector(state => state.constant.loading.isUpdateConstantLoading)

  const field = (key) => (event) => form.setFieldValue(key, event.target.value)
  const toggle = (key) => (checked) => form.setFieldValue(key, checked)

  return (
    <SettingsModal
      isOpen={isOpen}
      onClose={onClose}
      title="Pengaturan PBL Case Builder"
      onSave={form.handleSubmit}
      loading={isSaving}
      saveButtonText="Simpan"
      cancelButtonText="Batal"
    >
      <FormGroup>
        <Label htmlFor="pbl-feature-active">Status Fitur</Label>
        <Toggle
          id="pbl-feature-active"
          checked={form.values.skripsi_is_active}
          onChange={toggle('skripsi_is_active')}
        />
        <HintText>
          Mematikan ini juga mematikan Skripsi Builder V1 — keduanya memakai saklar yang sama.
        </HintText>
      </FormGroup>

      <FormGroup>
        <TextInput
          label="Judul Fitur"
          value={form.values.skripsi_feature_title}
          onChange={field('skripsi_feature_title')}
          placeholder="PBL Case Builder"
        />
      </FormGroup>

      <FormGroup>
        <TextInput
          label="Deskripsi Fitur"
          value={form.values.skripsi_feature_description}
          onChange={field('skripsi_feature_description')}
          placeholder="Deskripsi singkat fitur"
        />
      </FormGroup>

      <FormGroup>
        <Dropdown
          label="Tipe Akses"
          options={ACCESS_TYPE_OPTIONS}
          value={ACCESS_TYPE_OPTIONS.find(option => option.value === form.values.skripsi_access_type)}
          onChange={option => form.setFieldValue('skripsi_access_type', option?.value)}
          isClearable={false}
        />
      </FormGroup>

      <SectionDivider>
        <h4>AI Chat</h4>
        <p>Tab percakapan di editor laporan.</p>

        <FormGroup>
          <Label htmlFor="pbl-chat-enabled">Aktif</Label>
          <Toggle
            id="pbl-chat-enabled"
            checked={form.values.pbl_ai_chat_enabled}
            onChange={toggle('pbl_ai_chat_enabled')}
          />
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Model"
            options={SOURCED_MODEL_OPTIONS}
            value={{
              value: form.values.pbl_ai_chat_model,
              label: getModelLabel(form.values.pbl_ai_chat_model),
            }}
            onChange={option => form.setFieldValue('pbl_ai_chat_model', option?.value)}
            isClearable={false}
          />
          <HintText>
            Model Sonar (Perplexity) mencari sambil menjawab, jadi jawabannya
            membawa referensi. Model Gemini tetap bisa dipakai, tapi jawabannya
            tanpa sumber.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Batas Waktu Pencarian"
            options={RECENCY_OPTIONS}
            value={RECENCY_OPTIONS.find(o => o.value === form.values.pbl_ai_chat_recency) || RECENCY_OPTIONS[0]}
            onChange={option => form.setFieldValue('pbl_ai_chat_recency', option?.value ?? '')}
            isClearable={false}
          />
          <HintText>
            Biarkan &quot;Tanpa batas&quot; untuk PBL — guideline yang dikutip laporan
            biasanya terbitan lama, dan batas waktu akan menyembunyikannya.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Textarea
            label="Domain yang Boleh Dicari"
            value={form.values.pbl_ai_chat_domains}
            onChange={field('pbl_ai_chat_domains')}
            rows={3}
            placeholder="pubmed.ncbi.nlm.nih.gov, who.int, kemkes.go.id"
          />
          <HintText>
            Pisahkan dengan koma atau baris baru. Kosongkan untuk mencari seluruh web.
            Tulis nama host saja tanpa https:// dan tanpa www.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Maksimal Sumber per Draf"
            options={MAX_SOURCE_OPTIONS}
            value={MAX_SOURCE_OPTIONS.find(o => o.value === String(form.values.pbl_ai_chat_max_sources)) || MAX_SOURCE_OPTIONS[2]}
            onChange={option => form.setFieldValue('pbl_ai_chat_max_sources', option?.value ?? '8')}
            isClearable={false}
          />
          <HintText>
            Nilai awal untuk setiap laporan; mahasiswa bisa menaikkan atau menurunkannya
            sendiri lewat &quot;Sumber&quot; di editor. Sumber sebuah draf baru masuk ke
            daftar Referensi kalau draf itu benar-benar dipakai.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Textarea
            label="System Prompt"
            value={form.values.pbl_ai_chat_prompt}
            onChange={field('pbl_ai_chat_prompt')}
            rows={12}
            placeholder="Instruksi untuk model yang menjawab di tab AI Chat"
          />
          <HintText>
            Prompt ini dipakai apa adanya. Tab ini tidak melakukan pencarian, jadi
            jangan menyuruh model menolak menjawab ketika tidak ada referensi — ia
            tidak akan pernah punya referensi.
          </HintText>
        </FormGroup>

        <NumberInput
          label="Biaya kredit per pesan"
          value={form.values.pbl_ai_chat_cost}
          onChange={field('pbl_ai_chat_cost')}
          min={0}
          allowDecimal
        />
      </SectionDivider>

      <SectionDivider>
        <h4>Edit dengan AI</h4>
        <p>Menyunting teks yang diblok mahasiswa di dalam bagian laporan.</p>

        <FormGroup>
          <Label htmlFor="pbl-ai-edit-enabled">Aktif</Label>
          <Toggle
            id="pbl-ai-edit-enabled"
            checked={form.values.pbl_ai_edit_enabled}
            onChange={toggle('pbl_ai_edit_enabled')}
          />
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Model"
            options={TEXT_MODEL_OPTIONS}
            value={{
              value: form.values.pbl_ai_edit_model,
              label: getModelLabel(form.values.pbl_ai_edit_model),
            }}
            onChange={option => form.setFieldValue('pbl_ai_edit_model', option?.value)}
            isClearable={false}
          />
          <HintText>Pilih model Gemini — penyuntingan teks tidak memakai model pencarian.</HintText>
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Model — Menulis Draf"
            options={SOURCED_MODEL_OPTIONS}
            value={{
              value: form.values.pbl_ai_draft_model,
              label: getModelLabel(form.values.pbl_ai_draft_model),
            }}
            onChange={option => form.setFieldValue('pbl_ai_draft_model', option?.value)}
            isClearable={false}
          />
          <HintText>
            Dipakai saat &quot;Tulis bagian dengan AI&quot;. Model Sonar mencari sambil
            menulis, jadi drafnya langsung bertanda [1], [2] dan sumbernya tersimpan
            ke Referensi laporan.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Textarea
            label="System Prompt — Menyunting Teks"
            value={form.values.pbl_ai_edit_rewrite_prompt}
            onChange={field('pbl_ai_edit_rewrite_prompt')}
            rows={12}
            placeholder="Instruksi saat AI menyunting teks yang diblok mahasiswa"
          />
          <HintText>
            Dipakai saat mahasiswa memblok teks lalu meminta revisi. Hasilnya langsung
            mengganti teks di editor, jadi minta model menjawab dengan teks suntingan
            saja, dan pertahankan aturan soal penanda sitasi.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Textarea
            label="System Prompt — Menulis Draf"
            value={form.values.pbl_ai_edit_draft_prompt}
            onChange={field('pbl_ai_edit_draft_prompt')}
            rows={12}
            placeholder="Instruksi saat AI menulis draf satu bagian dari nol"
          />
          <HintText>
            Dipakai saat bagian laporan masih kosong dan belum ada yang bisa diblok.
            Hasilnya masuk ke editor rich text, jadi batasi tag HTML yang diizinkan —
            tag di luar daftar itu muncul sebagai teks mentah di dokumen.
          </HintText>
        </FormGroup>

        <NumberInput
          label="Biaya kredit per revisi"
          value={form.values.pbl_ai_edit_cost}
          onChange={field('pbl_ai_edit_cost')}
          min={0}
          allowDecimal
        />
      </SectionDivider>

      <SectionDivider>
        <h4>Searcher</h4>
        <p>Pencarian jurnal dan sumber ilmiah lewat Perplexity.</p>

        <FormGroup>
          <Label htmlFor="pbl-searcher-enabled">Aktif</Label>
          <Toggle
            id="pbl-searcher-enabled"
            checked={form.values.pbl_searcher_enabled}
            onChange={toggle('pbl_searcher_enabled')}
          />
        </FormGroup>

        <TwoUp>
          <NumberInput
            label="Biaya kredit per pencarian"
            value={form.values.pbl_searcher_cost}
            onChange={field('pbl_searcher_cost')}
            min={0}
            allowDecimal
          />
          <NumberInput
            label="Hasil default"
            value={form.values.pbl_searcher_max_results}
            onChange={field('pbl_searcher_max_results')}
            min={1}
            max={20}
            hint="Dipakai saat mahasiswa tidak mengatur batas hasil."
          />
        </TwoUp>
      </SectionDivider>

      <SectionDivider>
        <h4>Diagram Builder</h4>
        <p>AI menyusun kotak dan panahnya, lalu mahasiswa merapikan sendiri di editor draw.io.</p>

        <FormGroup>
          <Label htmlFor="pbl-diagram-enabled">Aktif</Label>
          <Toggle
            id="pbl-diagram-enabled"
            checked={form.values.pbl_diagram_enabled}
            onChange={toggle('pbl_diagram_enabled')}
          />
        </FormGroup>

        <FormGroup>
          <Dropdown
            label="Model"
            options={TEXT_MODEL_OPTIONS}
            value={{
              value: form.values.pbl_diagram_model,
              label: getModelLabel(form.values.pbl_diagram_model),
            }}
            onChange={option => form.setFieldValue('pbl_diagram_model', option?.value)}
            isClearable={false}
          />
          <HintText>
            Model ini hanya diminta menyusun daftar kotak dan panah dalam JSON —
            tidak menggambar dan tidak mencari, jadi model Gemini biasa sudah cukup.
          </HintText>
        </FormGroup>

        <FormGroup>
          <Textarea
            label="Brief Diagram"
            value={form.values.pbl_diagram_structure_prompt}
            onChange={field('pbl_diagram_structure_prompt')}
            rows={12}
            placeholder="Ketentuan struktur diagram"
          />
          <HintText>
            Brief ini wajib menyuruh model menjawab dengan JSON berisi
            <code>nodes</code> dan <code>edges</code> — itu yang dibaca server
            untuk menata letaknya. Tulis <code>{'{{deskripsi}}'}</code> di tempat
            permintaan mahasiswa disisipkan; tanpa penanda itu, permintaannya
            ditambahkan di akhir. Jangan minta model menentukan posisi atau
            koordinat: letak dihitung server, model yang mengarang koordinat
            menghasilkan kotak bertumpuk.
          </HintText>
        </FormGroup>

        <NumberInput
          label="Biaya kredit per diagram"
          value={form.values.pbl_diagram_cost}
          onChange={field('pbl_diagram_cost')}
          min={0}
          allowDecimal
        />
      </SectionDivider>
    </SettingsModal>
  )
}

export default PblSettingsModal
