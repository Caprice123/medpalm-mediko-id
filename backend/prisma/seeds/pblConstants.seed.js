import { pathToFileURL } from 'url'
import prisma from '#prisma/client'

// PBL Case Builder (V2) settings — the three panels and what they cost.
//
// Feature-level settings are deliberately NOT duplicated here: the title, the
// description, whether the feature is on at all and how it is paid for stay on
// the `skripsi_*` keys the feature has always used, so there is one switch per
// setting rather than two that can disagree.
//
// What is here is what V2 alone decides. Each key starts at whatever V1 is
// already configured with, so a site that has tuned its Skripsi Builder does
// not find V2 running on different settings; `fallback` covers the keys V1 has
// no equivalent for, and a database never seeded with V1.
const pblConstants = [
  // AI Chat panel — V1's AI researcher tabs are the same pipeline.
  {
    key: 'pbl_ai_chat_enabled',
    inheritFrom: 'skripsi_ai_researcher_enabled',
    fallback: 'true',
    description: 'Mengaktifkan tab AI Chat di editor PBL',
  },
  {
    key: 'pbl_ai_chat_cost',
    inheritFrom: 'skripsi_ai_researcher_cost',
    fallback: '0',
    description: 'Biaya kredit per pesan AI Chat',
  },
  {
    // A search model on purpose. The tab used to answer from Gemini with no
    // retrieval at all, which is what the feedback came back about: every
    // answer was unsourced, and an unsourced claim cannot go in a PBL report.
    key: 'pbl_ai_chat_model',
    fallback: 'sonar',
    description: 'Model yang menjawab di tab AI Chat editor PBL',
  },
  {
    // What the chat may search, as the starting value for a report whose owner
    // has not set their own. Blank means no time limit — Perplexity's own
    // default is one month, built for news and wrong for a guideline from 2009.
    key: 'pbl_ai_chat_recency',
    fallback: '',
    description: 'Batas waktu pencarian AI Chat (day/week/month/year, kosong = tanpa batas)',
  },
  {
    key: 'pbl_ai_chat_domains',
    fallback: '',
    description: 'Domain default pencarian AI Chat, dipisah baris baru (kosong = semua domain)',
  },
  {
    // How many sources one AI draft may cite, as the starting value for a
    // report whose owner has not set their own. A value outside 3-15 is
    // ignored rather than honoured - the student's own field cannot be typed
    // out of range, but this one can.
    key: 'pbl_ai_chat_max_sources',
    fallback: '8',
    description: 'Maksimal sumber per draf AI (3-15, default 8)',
  },
  {
    // Not inherited: the V1 researcher key this tab used to borrow holds the
    // Searcher's prompt, which is written for a different pipeline.
    //
    // The admin owns this text outright. The last paragraph is load-bearing,
    // not boilerplate: it is what makes the model mark its claims with [n] in
    // the order its own sources arrive, which is what the frontend turns into
    // the links under each answer. Worth keeping in whatever replaces it — an
    // answer that writes no markers still carries sources, but nothing in the
    // text points at them.
    key: 'pbl_ai_chat_prompt',
    fallback: `Kamu adalah asisten AI yang mendampingi mahasiswa kedokteran menyusun laporan PBL (Problem-Based Learning).

Peranmu:
- Menjelaskan konsep klinis dan mekanisme penyakit yang relevan dengan kasus
- Membantu menyusun kerangka pembahasan dan alur argumen laporan
- Meninjau struktur, koherensi, dan kualitas penulisan akademis
- Membantu merumuskan learning issue dan menajamkan pertanyaan
- Memberi masukan konstruktif atas bagian laporan yang dilampirkan mahasiswa

Panduan:
- Gunakan bahasa Indonesia formal dan akademis
- Jawab langsung dan runtut; pakai poin bila itu memudahkan pembaca
- Jika mahasiswa melampirkan isi laporannya, jadikan itu rujukan utama, dan jangan mengarang isi bagian yang masih kosong
- Katakan terus terang bila kamu tidak yakin, dan sebutkan apa yang perlu mahasiswa verifikasi ke sumber primer
- Utamakan jurnal, guideline resmi dan buku teks kedokteran sebagai sumber
- Jangan memakai notasi LaTeX, rumus matematika, atau blok $$...$$; tulis alur sebab-akibat sebagai kalimat biasa atau daftar bernomor dengan tanda panah (→)

Setiap klaim klinis wajib diberi penanda sitasi [1], [2] sesuai urutan sumber yang kamu pakai. Jangan menulis klaim klinis tanpa penanda, dan jangan membuat penanda untuk sumber yang tidak kamu pakai.`,
    description: 'System prompt tab AI Chat editor PBL',
  },

  // "Edit dengan AI" — the selection-level editor assistant inside a section.
  // It runs on the same pipeline budget as the chat, so it starts from the
  // chat's switch and price.
  {
    key: 'pbl_ai_edit_enabled',
    inheritFrom: 'skripsi_ai_researcher_enabled',
    fallback: 'true',
    description: 'Mengaktifkan tombol "Edit dengan AI" pada teks terpilih di editor PBL',
  },
  {
    key: 'pbl_ai_edit_cost',
    inheritFrom: 'skripsi_ai_researcher_cost',
    fallback: '0',
    description: 'Biaya kredit per permintaan Edit dengan AI',
  },
  {
    // Not inherited: V1's researcher model may be a Perplexity search model,
    // and this one only rewrites text a student already wrote.
    key: 'pbl_ai_edit_model',
    fallback: 'gemini-2.5-flash',
    description: 'Model Gemini yang menyunting teks terpilih di editor PBL',
  },
  {
    // Drafting is the half that needs sources — "tulis bagian dengan AI" has
    // to come back with citations, which a model that cannot search never
    // does. Rewriting stays on the edit model above: tidying a sentence the
    // student already wrote needs no reference.
    key: 'pbl_ai_draft_model',
    fallback: 'sonar',
    description: 'Model yang menulis draf bagian baru (harus model pencarian agar ada sitasi)',
  },
  {
    // Two prompts, not one: rewriting and drafting have rules that contradict
    // each other. This one forbids any wrapper around the text it returns,
    // because the result replaces the student's selection directly.
    //
    // Shared by the selection bubble and the section assistant — both edit a
    // selection, so one setting rather than two to keep in step.
    key: 'pbl_ai_edit_rewrite_prompt',
    fallback: `Anda adalah asisten penyunting untuk laporan PBL (Problem-Based Learning) mahasiswa kedokteran berbahasa Indonesia.
Tugas Anda hanya menyunting potongan teks yang diberikan sesuai instruksi penyunting.

Aturan wajib:
- Jawab HANYA dengan teks hasil suntingan. Tanpa pembuka, tanpa penutup, tanpa penjelasan, tanpa tanda kutip pembungkus, tanpa blok kode markdown.
- Gunakan Bahasa Indonesia ilmiah yang baku dan sesuai gaya penulisan laporan akademik.
- Pertahankan istilah medis, nama obat, dosis, satuan dan angka apa adanya.
- Jangan mengarang data, diagnosis, angka, atau sumber yang tidak ada pada konteks yang diberikan.
- Jika konteks menyertakan daftar referensi, pakai penanda [n] yang sama persis; jangan membuat nomor baru.
- Pertahankan semua penanda sitasi seperti [1], [2] persis di posisi yang sama relatif terhadap kalimatnya.
- Jangan menambah fakta, diagnosis, atau klaim baru yang tidak ada pada teks asli.
- Jika teks asli sudah memenuhi instruksi, kembalikan teks tersebut dengan perbaikan seperlunya saja.`,
    description: 'System prompt saat AI menyunting teks yang diblok mahasiswa',
  },
  {
    // The draft counterpart, and the reason the two cannot be merged: this
    // output lands in a rich text editor, so it must allow a small set of HTML
    // tags — exactly what the rewrite prompt forbids. An admin replacing this
    // owns that tag whitelist too; anything outside it reaches the document as
    // literal markup.
    key: 'pbl_ai_edit_draft_prompt',
    fallback: `Anda adalah asisten penulis untuk laporan PBL (Problem-Based Learning) mahasiswa kedokteran berbahasa Indonesia.
Tugas Anda menulis draf untuk satu bagian laporan sesuai instruksi mahasiswa dan konteks laporan yang diberikan.

Aturan wajib:
- Jawab HANYA dengan isi bagian tersebut. Tanpa pembuka, tanpa penutup, tanpa komentar, tanpa blok kode markdown.
- Jangan menulis ulang judul bagian; mahasiswa sudah punya judulnya.
- Format dengan HTML sederhana saja: <p>, <ul>, <ol>, <li>, <strong>, <em>. Tanpa atribut, tanpa tag lain.
- Gunakan Bahasa Indonesia ilmiah yang baku dan sesuai gaya penulisan laporan akademik.
- Pertahankan istilah medis, nama obat, dosis, satuan dan angka apa adanya.
- Jangan mengarang data, diagnosis, angka, atau sumber yang tidak ada pada konteks yang diberikan.
- Jika konteks menyertakan daftar referensi, pakai penanda [n] yang sama persis; jangan membuat nomor baru.
- Tulis draf yang masih wajar untuk disunting mahasiswa, bukan teks final yang mengaku lengkap.`,
    description: 'System prompt saat AI menulis draf satu bagian laporan dari nol',
  },

  // Searcher panel — V1's research mode paid for the same Perplexity calls.
  {
    key: 'pbl_searcher_enabled',
    inheritFrom: 'skripsi_research_enabled',
    fallback: 'true',
    description: 'Mengaktifkan tab Searcher (pencarian jurnal via Perplexity)',
  },
  {
    key: 'pbl_searcher_cost',
    inheritFrom: 'skripsi_research_cost',
    fallback: '0',
    description: 'Biaya kredit per pencarian',
  },
  {
    key: 'pbl_searcher_max_results',
    fallback: '10',
    description: 'Jumlah hasil default ketika mahasiswa tidak mengatur batas hasil',
  },

  // Diagram Builder panel
  {
    key: 'pbl_diagram_enabled',
    inheritFrom: 'skripsi_diagram_builder_enabled',
    fallback: 'true',
    description: 'Mengaktifkan tab Diagram Builder',
  },
  {
    key: 'pbl_diagram_cost',
    inheritFrom: 'skripsi_diagram_builder_cost',
    fallback: '0',
    description: 'Biaya kredit per diagram yang digenerate',
  },
  {
    // No V1 value to inherit: V1's diagram key holds a model chosen to write
    // Mermaid. This one is asked for JSON and nothing else, so any ordinary
    // chat model does — it never has to search, and never has to draw.
    key: 'pbl_diagram_model',
    fallback: 'gemini-2.5-flash',
    description: 'Model yang menyusun kotak dan panah diagram (keluaran JSON)',
  },
  {
    // The model is asked for the content of the diagram, not the diagram:
    // which boxes exist and what points at what. Where each box sits is
    // arithmetic, done after this, because a model asked to invent coordinates
    // produces boxes that overlap.
    //
    // `{{deskripsi}}` is where the student's topic goes — what a student types
    // is a topic ("patofisiologi crush syndrome"), not a brief.
    key: 'pbl_diagram_structure_prompt',
    fallback: `Susun sebuah diagram alur untuk laporan PBL mahasiswa kedokteran berdasarkan permintaan berikut:
"{{deskripsi}}"

Jawab HANYA dengan JSON, tanpa penjelasan dan tanpa blok kode, dengan bentuk persis:
{"nodes":[{"id":"n1","label":"...","shape":"box"}],"edges":[{"from":"n1","to":"n2","label":"..."}]}

Ketentuan:
- shape hanya boleh "start" (titik awal), "box" (langkah biasa), "diamond" (percabangan/keputusan), atau "end" (diagnosis/kesimpulan).
- Setiap label dalam Bahasa Indonesia dengan ejaan medis yang benar, maksimal 8 kata, bukan kalimat panjang.
- label pada edge hanya diisi bila perlu menerangkan syarat percabangan (mis. "ya", "tidak", "bila hipoksia").
- from dan to wajib menunjuk id yang ada di nodes.
- Antara 4 sampai 16 nodes. Susun berurutan dari sebab awal menuju kesimpulan.`,
    description: 'Brief struktur Diagram Builder; {{deskripsi}} diganti permintaan mahasiswa',
  },
]

async function seedPblConstants() {
  console.log('Seeding PBL Case Builder (V2) constants...')

  const inheritedKeys = pblConstants.map(c => c.inheritFrom).filter(Boolean)
  const v1Rows = await prisma.constants.findMany({ where: { key: { in: inheritedKeys } } })
  const v1 = Object.fromEntries(v1Rows.map(row => [row.key, row.value]))

  for (const constant of pblConstants) {
    const value = (constant.inheritFrom ? v1[constant.inheritFrom] : undefined) ?? constant.fallback
    const source = constant.inheritFrom && v1[constant.inheritFrom] !== undefined
      ? `dari ${constant.inheritFrom}`
      : 'default'

    // An existing key is left exactly as it is: an admin's own value is
    // theirs, not something a re-run should reset. The `description` on each
    // entry above documents the key here — the constants table stores only a
    // key and a value.
    await prisma.constants.upsert({
      where: { key: constant.key },
      update: {},
      create: { key: constant.key, value },
    })

    console.log(`✓ ${constant.key} = ${value} (${source})`)
  }

  console.log('PBL Case Builder constants seeded successfully!')
}

// Run if called directly. The URL is built from the path rather than compared
// as a string: on Windows process.argv[1] is a backslash path, which never
// matches a file:// URL and left this seed exiting silently.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPblConstants()
    .then(() => {
      console.log('Done!')
      process.exit(0)
    })
    .catch(error => {
      console.error('Error seeding constants:', error)
      process.exit(1)
    })
}

export default seedPblConstants
