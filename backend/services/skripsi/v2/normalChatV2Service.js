import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { RouterUtils } from '#utils/aiUtils/routerUtils'
import { GetConstantsService } from '#services/constant/getConstantsService'
import { buildReportContext } from '#services/skripsi/v2/skripsiReportContextV2'
import { resolveMentions } from '#services/skripsi/v2/skripsiMentionsV2'
import { GetSkripsiChatSettingsV2Service } from '#services/skripsi/v2/chatSettingsV2Service'

// The AI Chat tab's answer, in normal mode: the configured prompt, its own
// model, the recent turns of this tab, and — this is the part V1 never had —
// whatever the student attached from their own report.
//
// The model is read from `pbl_ai_chat_model` and now defaults to Perplexity's
// `sonar`. The tab used to answer from Gemini with no retrieval at all, which
// is exactly the complaint it came back with: every answer was unsourced, and
// a student cannot put an unsourced claim in a PBL report. Perplexity searches
// as it answers, so the citations arrive with the stream and
// `handlePerplexityStreamingResponse` persists them as the message's sources.
//
// The prompt itself lives in `pbl_ai_chat_prompt` and is used exactly as the
// admin typed it. DEFAULT_PROMPT is only what a database that was never seeded
// falls back to, so the tab still answers before anyone has opened the panel.
//
// Its last paragraph is load-bearing, not boilerplate: it is what makes the
// model mark its claims with [n] in the order its own sources arrive, which is
// what the frontend turns into the links under each answer. Worth keeping in
// whatever an admin replaces it with — a Perplexity answer that writes no
// markers still carries sources, but nothing in the text points at them.
const DEFAULT_PROMPT = [
  'Kamu adalah asisten AI yang mendampingi mahasiswa kedokteran menyusun laporan PBL (Problem-Based Learning).',
  '',
  'Peranmu:',
  '- Menjelaskan konsep klinis dan mekanisme penyakit yang relevan dengan kasus',
  '- Membantu menyusun kerangka pembahasan dan alur argumen laporan',
  '- Meninjau struktur, koherensi, dan kualitas penulisan akademis',
  '- Membantu merumuskan learning issue dan menajamkan pertanyaan',
  '- Memberi masukan konstruktif atas bagian laporan yang dilampirkan mahasiswa',
  '',
  'Panduan:',
  '- Gunakan bahasa Indonesia formal dan akademis',
  '- Jawab langsung dan runtut; pakai poin bila itu memudahkan pembaca',
  '- Jika mahasiswa melampirkan isi laporannya, jadikan itu rujukan utama, dan jangan mengarang isi bagian yang masih kosong',
  '- Katakan terus terang bila kamu tidak yakin, dan sebutkan apa yang perlu mahasiswa verifikasi ke sumber primer',
  '- Utamakan jurnal, guideline resmi dan buku teks kedokteran sebagai sumber',
  '- Jangan memakai notasi LaTeX, rumus matematika, atau blok $$...$$; tulis alur sebab-akibat sebagai kalimat biasa atau daftar bernomor dengan tanda panah (→)',
  '',
  'Setiap klaim klinis wajib diberi penanda sitasi [1], [2] sesuai urutan sumber yang kamu pakai. Jangan menulis klaim klinis tanpa penanda, dan jangan membuat penanda untuk sumber yang tidak kamu pakai.',
].join('\n')

//
// Kept out of SkripsiAIService on purpose. That service is shared with V1 and
// its generic branch is what the paraphraser and the diagram builder fall
// through to; teaching it about sections and cases would put V2's concerns in
// V1's path. Everything here is additive: with no context selected it produces
// exactly what that branch produced.
export class NormalChatV2Service extends BaseService {
  static async call({ tabId, setId, setUniqueId, userId, message, context, mentions = null }) {
    const tab = await prisma.skripsi_tabs.findUnique({
      where: { id: tabId },
      include: {
        messages: {
          orderBy: { id: 'asc' },
          take: 50,
        },
      },
    })

    if (!tab) {
      throw new ValidationError('Tab tidak ditemukan')
    }

    const constants = await GetConstantsService.call([
      'skripsi_ai_researcher_enabled',
      'pbl_ai_chat_model',
      'pbl_ai_chat_prompt',
      'skripsi_ai_researcher_context_messages',
    ])

    if (constants.skripsi_ai_researcher_enabled !== 'true') {
      throw new ValidationError('Mode chat sedang tidak aktif')
    }

    const basePrompt = constants.pbl_ai_chat_prompt || DEFAULT_PROMPT

    const modelName = constants.pbl_ai_chat_model || 'sonar'
    const ModelService = RouterUtils.call(modelName)
    if (!ModelService) {
      throw new ValidationError(`Model ${modelName} tidak didukung`)
    }

    // "@Kasus PBL" in the question means both "attach it" and "say it in
    // words" — the same two jobs the draft modal's "@" does.
    const resolved = await resolveMentions({ setId, instruction: message, mentions, context })
    const systemPrompt = await this.buildSystemPrompt({ basePrompt, setId, context: resolved.selection })

    const contextMessages = parseInt(constants.skripsi_ai_researcher_context_messages || '20')

    // An answer row is created empty and only filled once the client calls
    // finalize, so a stream the user stopped — or one that failed before its
    // first chunk — leaves a blank turn behind. Gemini ignores those, but
    // Perplexity rejects the whole request ("message N: content cannot be
    // empty"), and either way a blank turn is not context worth paying for.
    const history = tab.messages
      .filter(msg => msg.content && msg.content.trim().length > 0)
      .slice(-contextMessages)

    // The student's own settings for this report, already resolved against the
    // admin defaults. Read rather than passed in, because the same answer has
    // to apply whether the message came from the editor or anywhere else.
    const searchSettings = await GetSkripsiChatSettingsV2Service.call({ setId: setUniqueId, userId })

    const stream = await ModelService.generateStreamWithHistory(
      modelName,
      systemPrompt,
      history,
      resolved.instruction,
      buildSearchOptions(searchSettings),
    )

    // The provider is what tells the caller which streaming handler can read
    // this stream. Left absent it falls through to the Gemini handler, which
    // reads `chunk.text` — undefined on every other provider, so the answer
    // arrives as 0 characters with no error raised anywhere.
    return { stream, provider: RouterUtils.getProvider(modelName) }
  }

  // The report is given as reference material, never as something to echo: a
  // student who attaches a section wants it read, not read back to them.
  static async buildSystemPrompt({ basePrompt, setId, context }) {
    const hasSelection = context.includeCase
      || context.includeCitations
      || context.sectionIds.length > 0

    if (!hasSelection) return basePrompt

    const set = await prisma.skripsi_sets.findUnique({
      where: { id: setId },
      select: { id: true, title: true, case_text: true, citation_style: true },
    })

    if (!set) return basePrompt

    const reportContext = await buildReportContext({ set, selection: context })
    if (!reportContext) return basePrompt

    return [
      basePrompt,
      '',
      '--- KONTEKS LAPORAN MAHASISWA ---',
      'Berikut isi laporan yang sedang dikerjakan. Gunakan sebagai rujukan saat menjawab.',
      'Jangan menyalin ulang bagian ini ke dalam jawaban kecuali diminta, dan jangan mengarang isi bagian yang ditandai masih kosong.',
      '',
      reportContext,
      '--- AKHIR KONTEKS ---',
    ].join('\n')
  }
}

// What the chat is allowed to search: the student's choice for this report,
// falling back to the admin default where they made none. Every provider but
// Perplexity ignores both, so a site still on Gemini is unaffected.
function buildSearchOptions({ recency, domains }) {
  const options = {
    // Perplexity's own default is one month, built for news. Blank means no
    // limit at all, which is what a guideline from 2009 needs — null is what
    // removes the parameter rather than sending an empty string.
    search_recency_filter: recency || null,
  }

  // An empty filter array is itself a 400, so the key is only set when there
  // is something in it.
  if (domains.length > 0) options.search_domain_filter = domains

  return options
}
