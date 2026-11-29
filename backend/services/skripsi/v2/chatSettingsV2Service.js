import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { GetConstantsService } from '#services/constant/getConstantsService'
import { findOwnedSet } from '#services/skripsi/v2/skripsiSetOwnership'

export const RECENCY_VALUES = ['', 'day', 'week', 'month', 'year']
const MAX_DOMAINS = 20

// What the AI Chat tab is allowed to search, decided per report by the student.
//
// The admin constants are the starting point, not the rule: a faculty can set
// a sensible default for everyone, and a student whose topic needs the whole
// web can widen it without an admin. A field left unset here falls back to the
// constant, which is why `chat_recency` is nullable rather
// than defaulted — "not chosen" and "chosen to be empty" are different answers.
export class GetSkripsiChatSettingsV2Service extends BaseService {
  static async call({ setId, userId }) {
    const set = await findOwnedSet(setId, userId)

    const [settings, constants] = await Promise.all([
      prisma.skripsi_set_settings.findUnique({ where: { set_id: set.id } }),
      GetConstantsService.call(['pbl_ai_chat_recency', 'pbl_ai_chat_domains']),
    ])

    return resolveSettings(settings, constants)
  }
}

export class UpdateSkripsiChatSettingsV2Service extends BaseService {
  static async call({ setId, userId, recency, domains }) {
    const set = await findOwnedSet(setId, userId)

    if (recency !== undefined && recency !== null && !RECENCY_VALUES.includes(recency)) {
      throw new ValidationError('Rentang waktu tidak valid')
    }


    const cleanDomains = normalizeDomains(domains)

    if (cleanDomains.length > MAX_DOMAINS) {
      throw new ValidationError(`Maksimal ${MAX_DOMAINS} domain`)
    }

    const data = {
      chat_recency: recency ?? null,
      chat_domains: cleanDomains,
      updated_at: new Date(),
    }

    // The row may not exist yet: these settings are the first thing many
    // reports ever write to it.
    const settings = await prisma.skripsi_set_settings.upsert({
      where: { set_id: set.id },
      create: { set_id: set.id, ...data },
      update: data,
    })

    const constants = await GetConstantsService.call(['pbl_ai_chat_recency', 'pbl_ai_chat_domains'])

    return resolveSettings(settings, constants)
  }
}

// A host, not a URL: Perplexity matches `search_domain_filter` on the host
// alone, so a pasted address is trimmed down rather than silently matching
// nothing. Duplicates collapse, because a list showing who.int twice reads as
// a bug in the form.
export function normalizeDomains(domains) {
  const source = Array.isArray(domains)
    ? domains
    : String(domains ?? '').split(/[\n,]/)

  const seen = new Set()
  const hosts = []

  for (const raw of source) {
    const host = String(raw ?? '').trim().toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^www\./, '')

    if (!host || seen.has(host)) continue
    seen.add(host)
    hosts.push(host)
  }

  return hosts
}

// One shape for both reads and writes, and the one place the fallback rule
// lives: the student's answer when they gave one, the admin's otherwise.
function resolveSettings(settings, constants) {
  const adminDomains = normalizeDomains(constants.pbl_ai_chat_domains || '')
  const ownDomains = normalizeDomains(settings?.chat_domains)

  return {
    recency: settings?.chat_recency ?? (constants.pbl_ai_chat_recency || ''),
    domains: ownDomains.length > 0 ? ownDomains : adminDomains,
    // What the student actually chose, so the form can show an empty field as
    // empty rather than pre-filled with the admin default they never picked.
    isCustomized: Boolean(
      settings && (settings.chat_recency !== null || ownDomains.length > 0)
    ),
    adminDefaults: {
      recency: constants.pbl_ai_chat_recency || '',
      domains: adminDomains,
    },
  }
}
