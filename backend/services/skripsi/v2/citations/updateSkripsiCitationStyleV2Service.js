import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { findOwnedSet } from '#services/skripsi/v2/skripsiSetOwnership'
import { CITATION_STYLES } from '#services/skripsi/v2/citations/citationFormats'

// Changing the report's citation style, and nothing else.
//
// It used to be stored only as a side effect of generating the daftar pustaka,
// which was fine while a marker was plain text a student had typed. It is not
// fine now: every marker in the report renders from this value, so "[3]" has to
// become "(Smith, 2019)" the moment the style is picked, whether or not the
// reference section is regenerated afterwards.
//
// Deliberately not touching that section: it may hold text the student wrote by
// hand, and a dropdown must not overwrite it. "Kumpulkan referensi" is what
// rewrites the list, and it reads this value.
export class UpdateSkripsiCitationStyleV2Service extends BaseService {
  static async call({ setId, userId, style }) {
    if (!CITATION_STYLES.includes(style)) {
      throw new ValidationError('Gaya sitasi tidak valid')
    }

    const set = await findOwnedSet(setId, userId)

    return prisma.skripsi_sets.update({
      where: { id: set.id },
      data: { citation_style: style, updated_at: new Date() },
      select: { id: true, citation_style: true },
    })
  }
}
