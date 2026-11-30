import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { findOwnedSet } from '#services/skripsi/v2/skripsiSetOwnership'

export const RECENCY_VALUES = ['', 'day', 'week', 'month', 'year']
const MAX_DOMAINS = 20
// How many sources one AI draft may cite. The floor is not 1: a PBL section
// makes several claims and a single source behind all of them is worse than no
// setting at all. The ceiling is where the reference list starts being longer
// than the paragraph it supports.
export const MIN_MAX_SOURCES = 3
export const MAX_MAX_SOURCES = 15
export const DEFAULT_MAX_SOURCES = 8

// What this report's AI is allowed to search, decided per report by the student
// who owns it.
//
// There is deliberately no faculty-wide default behind this. A PBL topic is
// what decides the useful net — one that only exists in Indonesian
// repositories and one answered entirely by PubMed need opposite settings, and
// an admin value sitting underneath means the student's report searched
// somewhere they never chose. So an unset field is the plain default below, not
// somebody else's answer.
export class GetSkripsiChatSettingsV2Service extends BaseService {
  static async call({ setId, userId }) {
    const set = await findOwnedSet(setId, userId)

    const settings = await prisma.skripsi_set_settings.findUnique({ where: { set_id: set.id } })

    return resolveSettings(settings)
  }
}

export class UpdateSkripsiChatSettingsV2Service extends BaseService {
  static async call({ setId, userId, recency, domains, maxSources }) {
    const set = await findOwnedSet(setId, userId)

    if (recency !== undefined && recency !== null && !RECENCY_VALUES.includes(recency)) {
      throw new ValidationError('Rentang waktu tidak valid')
    }

    const cleanDomains = normalizeDomains(domains)

    if (cleanDomains.length > MAX_DOMAINS) {
      throw new ValidationError(`Maksimal ${MAX_DOMAINS} domain`)
    }

    const cleanMaxSources = normalizeMaxSources(maxSources)

    const data = {
      chat_recency: recency ?? null,
      chat_domains: cleanDomains,
      chat_max_sources: cleanMaxSources,
      updated_at: new Date(),
    }

    // The row may not exist yet: these settings are the first thing many
    // reports ever write to it.
    const settings = await prisma.skripsi_set_settings.upsert({
      where: { set_id: set.id },
      create: { set_id: set.id, ...data },
      update: data,
    })

    return resolveSettings(settings)
  }
}

// An out-of-range number is a bug in the form, not a choice to honour: it is
// rejected rather than clamped, so a client sending 500 hears about it instead
// of silently getting 15.
function normalizeMaxSources(value) {
  if (value === undefined || value === null || value === '') return null

  const count = Number(value)

  if (!Number.isInteger(count) || count < MIN_MAX_SOURCES || count > MAX_MAX_SOURCES) {
    throw new ValidationError(`Maksimal sumber harus antara ${MIN_MAX_SOURCES} dan ${MAX_MAX_SOURCES}`)
  }

  return count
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

// One shape for both reads and writes. A null column means the student never
// chose, which reads as the default — the form shows it as what it is, an
// empty field, so "belum dipilih" and "dipilih kosong" still look the same on
// screen but mean the same thing now too.
function resolveSettings(settings) {
  return {
    recency: settings?.chat_recency ?? '',
    domains: normalizeDomains(settings?.chat_domains),
    maxSources: settings?.chat_max_sources ?? DEFAULT_MAX_SOURCES,
  }
}
