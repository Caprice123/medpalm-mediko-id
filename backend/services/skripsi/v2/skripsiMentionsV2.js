import prisma from '#prisma/client'
import { normalizeContextSelection } from '#services/skripsi/v2/skripsiReportContextV2'

// What "@" means on the way in.
//
// Three places let a student type "@" at the AI — the draft/rewrite modal, the
// Diagram Builder's prompt, and the AI Chat tab — and all three need the same
// two things done to it: work out which parts of the report travel along, and
// rewrite the "@label" the student typed into words a model understands. Doing
// that once here is also what keeps the ownership check in one place.
export const MENTION_TYPES = ['case', 'citations', 'section']

// A prompt naming twenty parts of the report is not a prompt any more.
const MAX_MENTIONS = 20

/**
 * The mentions a client may send, normalised. `null` means the caller sent no
 * mentions field at all, which is how the generate-the-whole-report run keeps
 * its plain `context` - an empty array means "the student mentioned nothing".
 */
export function normalizeMentions(raw) {
  if (!Array.isArray(raw)) return null

  const seen = new Set()
  const mentions = []

  for (const entry of raw.slice(0, MAX_MENTIONS)) {
    const type = String(entry?.type ?? '')
    const label = String(entry?.label ?? '').trim()

    if (!MENTION_TYPES.includes(type) || !label) continue

    const sectionId = type === 'section' ? Number(entry?.sectionId) : null
    if (type === 'section' && !Number.isInteger(sectionId)) continue

    const key = `${type}:${sectionId ?? ''}`
    if (seen.has(key)) continue

    seen.add(key)
    mentions.push({ type, label, sectionId })
  }

  return mentions
}

export const selectionFromMentions = (mentions) => ({
  case: mentions.some(mention => mention.type === 'case'),
  citations: mentions.some(mention => mention.type === 'citations'),
  sectionIds: mentions
    .filter(mention => mention.type === 'section')
    .map(mention => mention.sectionId),
})

/**
 * Rewrites every "@label" the student typed into the words the context block
 * uses for that piece.
 *
 * Longest label first, because one section's whole title can be the start of
 * another's: replacing "@2.2" before "@2.2 Tinjauan Pustaka" would leave the
 * rest of the title dangling. Matched by split/join rather than a regex, since
 * a title may contain regex metacharacters and does not need escaping this way.
 */
export function replaceMentions(instruction, mentions, sectionTitles = new Map()) {
  return [...mentions]
    .sort((left, right) => right.label.length - left.label.length)
    .reduce(
      (text, mention) => text.split(`@${mention.label}`).join(mentionPhrase(mention, sectionTitles)),
      String(instruction ?? ''),
    )
}

function mentionPhrase(mention, sectionTitles) {
  if (mention.type === 'case') return 'Kasus PBL'
  if (mention.type === 'citations') return 'daftar referensi laporan'

  const title = sectionTitles.get(mention.sectionId)

  // A section that no longer exists keeps the student's own words, "@" and all,
  // rather than being quietly reworded into a sentence that now names nothing.
  return title ? `bagian "${title}"` : `@${mention.label}`
}

/**
 * The whole of it, for one request: which parts of the report to include, and
 * the prompt with the labels swapped for phrases.
 *
 * `setId` is what makes this safe to call with whatever the client sent. The
 * titles come from the database rather than from the labels in the request,
 * and the lookup is scoped to this report — a mention naming a section in
 * someone else's report simply resolves to no title, so nothing of theirs is
 * ever read or named.
 *
 * With no `mentions` field at all the caller's plain `context` is used
 * unchanged, which is how the older callers (generate-the-whole-report, the
 * chat tab's checkbox picker) keep working.
 */
export async function resolveMentions({ setId, instruction, mentions, context }) {
  const mentionList = normalizeMentions(mentions)
  const selection = normalizeContextSelection(
    mentionList ? selectionFromMentions(mentionList) : (context || {}),
  )

  if (!mentionList || mentionList.length === 0) {
    return { selection, instruction: String(instruction ?? '') }
  }

  const sectionTitles = new Map()
  if (selection.sectionIds.length > 0) {
    const rows = await prisma.skripsi_sections.findMany({
      where: { set_id: setId, id: { in: selection.sectionIds } },
      select: { id: true, title: true },
    })

    for (const row of rows) sectionTitles.set(row.id, row.title)
  }

  return { selection, instruction: replaceMentions(instruction, mentionList, sectionTitles) }
}
