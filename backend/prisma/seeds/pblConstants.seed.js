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
    // An image model takes one prompt, with no system/user split, so what the
    // admin edits is the whole drawing brief. `{{deskripsi}}` is where the
    // student's topic is substituted in — what a student types is a topic
    // ("patofisiologi crush syndrome"), not a brief, and this is what turns it
    // into one.
    key: 'pbl_diagram_prompt',
    fallback: `Buat diagram edukatif untuk mahasiswa kedokteran berdasarkan permintaan berikut:
"{{deskripsi}}"

Ketentuan gambar:
- Gaya flowchart/diagram ilmiah yang bersih, bukan ilustrasi artistik.
- Latar putih polos, garis dan panah tegas, kotak-kotak rapi.
- Semua teks dalam Bahasa Indonesia, ejaan medis yang benar, huruf besar jelas dan mudah dibaca.
- Tanpa watermark, tanpa logo, tanpa tangan atau figur manusia dekoratif.
- Susun alurnya dari atas ke bawah agar mudah diikuti.`,
    description: 'Brief gambar Diagram Builder; {{deskripsi}} diganti permintaan mahasiswa',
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
