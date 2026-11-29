import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { NotFoundError } from '#errors/notFoundError'
import { ValidationError } from '#errors/validationError'
import { SkripsiAIService } from '#services/skripsi/ai/skripsiAIService'
import { SkripsiResearchModeV3 } from '#services/skripsi/ai/skripsiResearchModeV3'
import { SkripsiResearchV2Handler } from '#services/skripsi/handlers/skripsiResearchV2Handler'
import { deductUserCredits, getCreditBreakdown } from '#utils/creditUtils'
import { checkAccessAndDeductCredit } from '#services/shared/checkAccessAndDeductCreditService'

export class SendMessageService extends BaseService {
  static async call({ tabId, userId, message, modeType = 'validated', onStream, onComplete, onError, checkClientConnected, streamAbortSignal }) {
    if (!message || message.trim() === '') {
      throw new ValidationError('Message cannot be empty')
    }

    // Verify ownership through the set
    const tab = await prisma.skripsi_tabs.findFirst({
      where: {
        id: tabId
      },
      include: {
        skripsi_set: true
      }
    })

    if (!tab || tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Tab not found')
    }

    // Get mode from tab type (ai_researcher_1/2/3 → ai_researcher)
    const mode = this.getMode(tab.tab_type)

    // Fetch constants for access control
    const constants = await prisma.constants.findMany({
      where: {
        key: {
          in: [
            'skripsi_access_type',
            `skripsi_${mode}_enabled`,
            `skripsi_${mode}_cost`
          ]
        }
      }
    })
    const constantsMap = {}
    constants.forEach(c => { constantsMap[c.key] = c.value })

    // Check if specific mode is enabled
    const modeEnabled = constantsMap[`skripsi_${mode}_enabled`] === 'true'
    if (!modeEnabled) {
      throw new ValidationError(`Mode ${mode} sedang tidak aktif`)
    }

    // Check access (subscription and/or credits) without deducting
    await checkAccessAndDeductCredit(prisma, {
      userId,
      userRole: 'user',
      accessTypeKey: 'skripsi_access_type',
      creditCostKey: `skripsi_${mode}_cost`,
      deductCredit: false,
      description: '',
      featureKey: 'skripsi_builder',
    })

    // Still need messageCost for deduction on first chunk
    const accessType = constantsMap.skripsi_access_type || 'free'
    const requiresCredits = accessType === 'credits' || accessType === 'subscription_and_credits'
    let messageCost = 0
    // if (requiresCredits) {
    //   messageCost = parseFloat(constantsMap[`skripsi_${mode}_cost`]) || 0
    // }

    // Get AI response with streaming
    try {
      // Research mode for ai_researcher tabs → V3 (tutor) or V2 (others)
      if (modeType === 'research' && mode === 'ai_researcher' && onStream) {
        const result = await SkripsiResearchModeV3.call({
          tabId,
          userId,
          message: message.trim(),
          tabType: tab.tab_type
        })

        return await SkripsiResearchV2Handler.handle({
          tabId,
          setId: tab.set_id,
          userId,
          userMessageContent: message.trim(),
          stream: result.stream,
          sources: result.sources,
          noResults: result.noResults,
          modeType,
          messageCost,
          requiresCredits,
          onStream,
          onComplete,
          onError,
          checkClientConnected,
          streamAbortSignal
        })
      }

      const result = await SkripsiAIService.call({
        tabId,
        message: message.trim(),
        tabType: tab.tab_type,
        modeType: modeType // Pass mode type (research or validated)
      })
      console.log(result)

      // Handle streaming response
      if (onStream && result.stream) {
        // Use provider from result to determine which handler to call
        if (result.provider === "perplexity") {
          return await this.handlePerplexityStreamingResponse({
            tabId,
            setId: tab.set_id,
            userId,
            userMessageContent: message.trim(),
            modeType,
            stream: result.stream,
            messageCost,
            requiresCredits,
            onStream,
            onComplete,
            onError,
            checkClientConnected,
            streamAbortSignal
          })
        } else if (result.provider === "gemini") {
          return await this.handleStreamingResponse({
            tabId,
            setId: tab.set_id,
            userId,
            userMessageContent: message.trim(),
            modeType,
            stream: result.stream,
            sources: result.sources, // For validated mode
            messageCost,
            requiresCredits,
            onStream,
            onComplete,
            onError,
            checkClientConnected,
            streamAbortSignal
          })
        }
      }

      // Non-streaming fallback (shouldn't reach here with current implementation)
      throw new ValidationError('Streaming is required for Skripsi Builder')
    } catch (error) {
      if (onError) {
        onError(error)
        return
      }
      throw error
    }
  }

  /**
   * Get mode from tab type (ai_researcher_1/2/3 → ai_researcher)
   */
  static getMode(tabType) {
    if (tabType.startsWith('ai_researcher')) {
      return 'ai_researcher'
    }
    return tabType
  }

  /**
   * Handle streaming response from Perplexity (Research mode)
   */
  // `requireCitations` defaults to true because this handler was written for
  // the Searcher, where an answer with no source is worthless and the domain
  // filter is the reason there is none. The plain AI Chat tab now streams
  // through here too, and for it the rule is wrong: "jelaskan lagi lebih
  // sederhana" or "terima kasih" are answered without any search, and throwing
  // that answer away would show the student an error about a trusted-domain
  // filter their tab does not even have.
  static async handlePerplexityStreamingResponse({ tabId, setId, userId, userMessageContent, modeType, stream, messageCost, requiresCredits, onStream, onComplete, onError, checkClientConnected, streamAbortSignal, requireCitations = true }) {
    let fullResponseFromAI = ''
    let sentContentToClient = ''
    let streamAborted = false
    let clientStillConnected = true
    let accumulatedChunk = '' // Buffer to accumulate 20 characters
    let userMessage = null
    let aiMessage = null
    const citations = []
    const sentCitations = new Set()

    const CHARS_PER_CHUNK = 20
    const TYPING_SPEED_MS = 1

    // Track if first chunk has been sent (for credit deduction)
    let isFirstChunk = true
    let newBalance = null
    let creditBreakdown = null
    let firstContentChunkReceived = false
    const NO_CITATIONS_FALLBACK = 'Maaf, tidak ada informasi yang tersedia karena tidak ditemukan referensi dari trusted domain filter yang dikonfigurasi dalam pengaturan.'

    try {
      // CREATE MESSAGE RECORDS FIRST (before streaming)
      userMessage = await prisma.skripsi_messages.create({
        data: {
          tab_id: tabId,
          sender_type: 'user',
          content: userMessageContent,
          mode_type: modeType,
          status: 'completed',
          created_at: new Date()
        }
      })

      aiMessage = await prisma.skripsi_messages.create({
        data: {
          tab_id: tabId,
          sender_type: 'ai',
          content: '', // Empty initially
          mode_type: modeType,
          status: 'streaming', // Mark as streaming
          created_at: new Date()
        }
      })

      // SEND MESSAGE IDs IMMEDIATELY to frontend
      try {
        onStream({
          type: 'started',
          data: {
            userMessage: {
              id: userMessage.id,
              senderType: userMessage.sender_type,
              content: userMessage.content,
              modeType: userMessage.mode_type,
              createdAt: userMessage.created_at.toISOString()
            },
            aiMessage: {
              id: aiMessage.id,
              senderType: aiMessage.sender_type,
              content: aiMessage.content,
              modeType: aiMessage.mode_type,
              createdAt: aiMessage.created_at.toISOString()
            }
          }
        })
        console.log('✅ Sent message IDs to frontend:', { userMessageId: userMessage.id, aiMessageId: aiMessage.id })
      } catch (e) {
        console.log('Could not send started event - client disconnected')
      }

      // Process Perplexity stream chunks with pacing
      for await (const chunk of stream) {
        // Check if stream was aborted BEFORE processing chunk (client disconnected)
        if (streamAbortSignal && streamAbortSignal.aborted) {
          console.log('Stream aborted - client disconnected')
          streamAborted = true
          clientStillConnected = false
          break
        }

        // Double check with function if available
        if (checkClientConnected && !checkClientConnected()) {
          console.log('Client disconnected - stopping stream processing')
          streamAborted = true
          clientStillConnected = false
          break
        }

        // Extract citations FIRST before processing content
        let foundCitations = null

        if (chunk.search_results && chunk.search_results.length > 0) {
          foundCitations = chunk.search_results
        } else if (chunk.citations && chunk.citations.length > 0) {
          foundCitations = chunk.citations.map(url => ({ url, title: url.substring(0, 200), date: null }))
        } else if (chunk.choices?.[0]?.message?.citations && chunk.choices[0].message.citations.length > 0) {
          foundCitations = chunk.choices[0].message.citations.map(url => ({ url, title: url.substring(0, 200), date: null }))
        } else if (chunk.choices?.[0]?.delta?.citations && chunk.choices[0].delta.citations.length > 0) {
          foundCitations = chunk.choices[0].delta.citations.map(url => ({ url, title: url.substring(0, 200), date: null }))
        }

        if (foundCitations && Array.isArray(foundCitations)) {
          foundCitations.forEach(citation => {
            const citationUrl = typeof citation === 'string' ? citation : citation.url
            const citationTitle = typeof citation === 'string' ? citation.substring(0, 200) : (citation.title || citation.url.substring(0, 200))
            const citationDate = typeof citation === 'string' ? null : (citation.date || null)

            if (!sentCitations.has(citationUrl)) {
              sentCitations.add(citationUrl)
              citations.push({ url: citationUrl, title: citationTitle, date: citationDate })

              try {
                onStream({ type: 'citation', data: { url: citationUrl, title: citationTitle, date: citationDate } })
                console.log('📤 Sent citation to client:', citationUrl)
              } catch (e) {
                console.log('❌ Failed to send citation:', e)
              }
            }
          })
        }

        const content = chunk.choices?.[0]?.delta?.content || ''

        if (content) {
          // First content chunk — check citations before proceeding
          if (!firstContentChunkReceived) {
            firstContentChunkReceived = true
            if (requireCitations && citations.length === 0) {
              console.log('⚠️  No citations before first content chunk — aborting and using fallback message')
              fullResponseFromAI = NO_CITATIONS_FALLBACK
              accumulatedChunk = NO_CITATIONS_FALLBACK
              break
            }
          }

          fullResponseFromAI += content
          accumulatedChunk += content

          // Send chunk when we have 20+ characters
          while (accumulatedChunk.length >= CHARS_PER_CHUNK) {
            // Check abort BEFORE processing this chunk
            if (streamAbortSignal && streamAbortSignal.aborted) {
              console.log('Stream aborted - not sending accumulated chunk')
              streamAborted = true
              break
            }

            const chunkToSend = accumulatedChunk.substring(0, CHARS_PER_CHUNK)
            accumulatedChunk = accumulatedChunk.substring(CHARS_PER_CHUNK)

            // Deduct credits on FIRST chunk
            console.log(isFirstChunk)
            console.log(requiresCredits)
            console.log(messageCost)
            if (isFirstChunk && requiresCredits && messageCost > 0) {
              const result = await prisma.$transaction(tx => deductUserCredits(tx, userId, messageCost, `Skripsi Builder - 1 pesan`))
              newBalance = result.newBalance
              creditBreakdown = await getCreditBreakdown(userId)
            }

            // Try to send chunk to client
            try {
              const chunkData = {
                type: 'chunk',
                data: {
                  content: chunkToSend
                }
              }

              // Include userQuota in first chunk
              if (isFirstChunk) {
                if (newBalance !== null) {
                  chunkData.data.userQuota = {
                    balance: newBalance,
                    permanentBalance: creditBreakdown?.permanentBalance ?? newBalance,
                    expiringBuckets: creditBreakdown?.expiringBuckets ?? []
                  }
                }
                isFirstChunk = false // Always mark first chunk as sent
              }

              onStream(chunkData, () => {
                // Only add to sentContentToClient if callback fires (client still connected)
                sentContentToClient += chunkToSend
              })
            } catch (e) {
              // Client disconnected mid-chunk - don't add to sentContentToClient
              console.log('Client disconnected during chunk send - chunk not sent')
              streamAborted = true
              clientStillConnected = false
              break
            }

            // Check abort status before delay
            if (streamAbortSignal && streamAbortSignal.aborted) {
              console.log('Stream aborted during pacing delay')
              streamAborted = true
              break
            }

            // Delay for 20 chars: 20 * 10ms = 300ms
            const delay = CHARS_PER_CHUNK * TYPING_SPEED_MS
            await new Promise(resolve => setTimeout(resolve, delay))
          }
        }

        if (streamAborted) break
      }

      // Send any remaining accumulated characters
      if (accumulatedChunk.length > 0 && !streamAborted) {
        try {
          onStream({
            type: 'chunk',
            data: {
              content: accumulatedChunk
            }
          }, () => {
              sentContentToClient += accumulatedChunk
          })
        } catch (e) {
          console.log('Client disconnected during final chunk send')
          streamAborted = true
        }
      }

      // Final check: if client disconnected during streaming, mark as aborted
      if (!streamAborted && checkClientConnected && !checkClientConnected()) {
        console.log('Client disconnected - detected after stream loop')
        streamAborted = true
      }

      // Stream ended (either completed or aborted)
      // Save what we have sent to the client
      const contentToSave = streamAborted ? sentContentToClient : fullResponseFromAI

      console.log(`Stream ${streamAborted ? 'aborted' : 'completed'}.`)
      console.log(`  - Full AI response: ${fullResponseFromAI.length} chars`)
      console.log(`  - Sent to client: ${sentContentToClient.length} chars`)
      console.log(`  - Accumulated buffer: ${accumulatedChunk.length} chars`)
      console.log(`  - Content to send to frontend: ${contentToSave.length} chars`)

      // DON'T save to database yet - let frontend finalize
      // Message stays in 'streaming' status until frontend calls /finalize
      console.log('⏸️  Not saving to DB - waiting for frontend to finalize')

      // Only the sources the answer actually cited are kept, and the markers
      // are renumbered to match.
      //
      // Perplexity hands back everything it looked at — ten results for an
      // answer that cites four, the rest being whatever else ranked, including
      // Scribd uploads and other students' BAB II. Saving all ten gave a list
      // where [1] [3] [8] in the text sat next to entries 1 through 10, so a
      // reader had to count to find the one a claim came from, and half the
      // list supported nothing.
      //
      // The helper is the research handler's, unchanged and already in use on
      // that path; `content_replace` is likewise an event the client already
      // knows how to apply.
      let sources = []
      let contentAfterRenumber = contentToSave

      if (citations.length > 0) {
        const uniqueCitations = Array.from(
          new Map(citations.map(c => [c.url, c])).values()
        )

        const { filteredSources, renumberedContent } = SkripsiResearchV2Handler.filterAndRenumberSources(
          contentToSave,
          uniqueCitations.map(citation => ({
            sourceType: 'web_search',
            title: citation.title || citation.url.substring(0, 200),
            content: citation.url.substring(0, 500),
            url: citation.url,
          })),
        )

        contentAfterRenumber = renumberedContent

        if (filteredSources.length > 0) {
          // Scored by position so the panel keeps the order the markers run in.
          sources = filteredSources.map((src, index) => ({ ...src, score: 1.0 - (index * 0.1) }))

          await prisma.skripsi_message_sources.createMany({
            data: sources.map(src => ({
              message_id: aiMessage.id,
              source_type: src.sourceType,
              title: src.title,
              content: src.content,
              url: src.url,
              score: src.score
            }))
          })
        }

        // The client finalises with its own buffer, so it has to be told the
        // text changed or it would save the pre-renumber version.
        if (renumberedContent !== contentToSave) {
          try {
            onStream({ type: 'content_replace', data: { content: renumberedContent } })
          } catch {
            // A client that has gone away cannot be corrected; the row it
            // finalises is the one it already has.
          }
        }
      }

      // Streaming complete - deduct credits
      try {

        // Deduct credits if cost > 0
        if (messageCost > 0) {
          // Credits already deducted when first chunk was sent
        }

        // Update tab and set timestamps
        await prisma.skripsi_tabs.update({
          where: { id: tabId },
          data: { updated_at: new Date() }
        })

        await prisma.skripsi_sets.update({
          where: { id: setId },
          data: { updated_at: new Date() }
        })

        // Send completion with camelCase fields (like chatbot)
        onComplete({
          userMessage: {
            id: userMessage.id,
            senderType: userMessage.sender_type,
            content: userMessage.content,
            modeType: modeType,
            createdAt: userMessage.created_at.toISOString()
          },
          aiMessage: {
            id: aiMessage.id,
            senderType: aiMessage.sender_type,
            // The renumbered text, not the row — the row is still the empty
            // placeholder until the client finalises, and the markers in it
            // would otherwise be the model's original numbering.
            content: contentAfterRenumber,
            modeType: modeType,
            createdAt: aiMessage.created_at.toISOString()
          },
          sources: sources
        })
      } catch (dbError) {
        console.error('Database error after streaming:', dbError)
        if (onError) {
          onError(new Error(`Failed to save message: ${dbError.message}`))
        }
        throw dbError
      }
    } catch (error) {
      console.error('Perplexity streaming error:', error)
      if (onError) {
        onError(error)
      }
      throw error
    }
  }

  /**
   * Handle streaming response from Gemini
   */
  static async handleStreamingResponse({ tabId, setId, userId, userMessageContent, modeType, stream, sources, messageCost, requiresCredits, onStream, onComplete, onError, checkClientConnected, streamAbortSignal }) {
    let fullResponseFromAI = ''
    let sentContentToClient = ''
    let streamAborted = false
    let clientStillConnected = true
    let accumulatedChunk = '' // Buffer to accumulate 20 characters
    let userMessage = null
    let aiMessage = null
    let firstContentChunkReceived = false
    const NO_CITATIONS_FALLBACK = 'Maaf, tidak ada referensi yang ditemukan untuk pertanyaan ini. Silakan coba dengan pertanyaan yang berbeda.'

    const CHARS_PER_CHUNK = 20
    const TYPING_SPEED_MS = 1

    // Track if first chunk has been sent (for credit deduction)
    let isFirstChunk = true
    let newBalance = null
    let creditBreakdown = null

    try {
      // CREATE MESSAGE RECORDS FIRST (before streaming)
      userMessage = await prisma.skripsi_messages.create({
        data: {
          tab_id: tabId,
          sender_type: 'user',
          content: userMessageContent,
          mode_type: modeType,
          status: 'completed',
          created_at: new Date()
        }
      })

      aiMessage = await prisma.skripsi_messages.create({
        data: {
          tab_id: tabId,
          sender_type: 'ai',
          content: '', // Empty initially
          mode_type: modeType,
          status: 'streaming', // Mark as streaming
          created_at: new Date()
        }
      })

      // Save sources if any (for validated mode)
      if (sources && sources.length > 0) {
        await prisma.skripsi_message_sources.createMany({
          data: sources.map(src => ({
            message_id: aiMessage.id,
            source_type: src.sourceType || 'summary_note',
            title: src.title,
            content: src.content || '',
            url: src.url,
            score: src.score || 0
          }))
        })
      }

      // SEND MESSAGE IDs IMMEDIATELY to frontend
      try {
        onStream({
          type: 'started',
          data: {
            userMessage: {
              id: userMessage.id,
              senderType: userMessage.sender_type,
              content: userMessage.content,
              modeType: userMessage.mode_type,
              createdAt: userMessage.created_at.toISOString()
            },
            aiMessage: {
              id: aiMessage.id,
              senderType: aiMessage.sender_type,
              content: aiMessage.content,
              modeType: aiMessage.mode_type,
              createdAt: aiMessage.created_at.toISOString(),
              sources: sources // Include sources for validated mode
            }
          }
        })
        console.log('✅ Sent message IDs to frontend:', { userMessageId: userMessage.id, aiMessageId: aiMessage.id })
      } catch (e) {
        console.log('Could not send started event - client disconnected')
      }

      // Process Gemini stream chunks with pacing
      for await (const chunk of stream) {
        // Check if stream was aborted BEFORE processing chunk (client disconnected)
        if (streamAbortSignal && streamAbortSignal.aborted) {
          console.log('Stream aborted - client disconnected')
          streamAborted = true
          clientStillConnected = false
          break
        }

        // Double check with function if available
        if (checkClientConnected && !checkClientConnected()) {
          console.log('Client disconnected - stopping stream processing')
          streamAborted = true
          clientStillConnected = false
          break
        }

        const text = chunk.text

        if (text) {
          fullResponseFromAI += text
          accumulatedChunk += text

          // Send chunk when we have 20+ characters
          while (accumulatedChunk.length >= CHARS_PER_CHUNK) {
            const chunkToSend = accumulatedChunk.substring(0, CHARS_PER_CHUNK)
            accumulatedChunk = accumulatedChunk.substring(CHARS_PER_CHUNK)

            // Deduct credits on FIRST chunk
            if (isFirstChunk && requiresCredits && messageCost > 0) {
              const result = await prisma.$transaction(tx => deductUserCredits(tx, userId, messageCost, `Skripsi Builder - 1 pesan`))
              newBalance = result.newBalance
              creditBreakdown = await getCreditBreakdown(userId)
            }

            // Try to send chunk to client
            try {
              const chunkData = {
                type: 'chunk',
                data: {
                  content: chunkToSend
                }
              }

              // Include userQuota in first chunk
              if (isFirstChunk) {
                if (newBalance !== null) {
                  chunkData.data.userQuota = {
                    balance: newBalance,
                    permanentBalance: creditBreakdown?.permanentBalance ?? newBalance,
                    expiringBuckets: creditBreakdown?.expiringBuckets ?? []
                  }
                }
                isFirstChunk = false // Always mark first chunk as sent
              }

              onStream(chunkData, () => {
                // Only add to sentContentToClient if callback fires (client still connected)
                sentContentToClient += chunkToSend
              })
            } catch (e) {
              // Client disconnected mid-chunk - don't add to sentContentToClient
              console.log('Client disconnected during chunk send - chunk not sent')
              streamAborted = true
              clientStillConnected = false
              break
            }

            // Check abort status before delay
            if (streamAbortSignal && streamAbortSignal.aborted) {
              console.log('Stream aborted during pacing delay')
              streamAborted = true
              break
            }

            // Delay for 20 chars: 20 * 10ms = 300ms
            const delay = CHARS_PER_CHUNK * TYPING_SPEED_MS
            await new Promise(resolve => setTimeout(resolve, delay))
          }
        }

        if (streamAborted) break
      }

      // Send any remaining accumulated characters
      if (accumulatedChunk.length > 0 && !streamAborted) {
        try {
          onStream({
            type: 'chunk',
            data: {
              content: accumulatedChunk
            }
          }, () => {
            sentContentToClient += accumulatedChunk
          })
        } catch (e) {
          console.log('Client disconnected during final chunk send')
          streamAborted = true
        }
      }

      // Stream ended (either completed or aborted)
      // Save what we have sent to the client
      const contentToSave = streamAborted ? sentContentToClient : fullResponseFromAI

      console.log(`Stream ${streamAborted ? 'aborted' : 'completed'}.`)
      console.log(`  - Full AI response: ${fullResponseFromAI.length} chars`)
      console.log(`  - Sent to client: ${sentContentToClient.length} chars`)
      console.log(`  - Accumulated buffer: ${accumulatedChunk.length} chars`)
      console.log(`  - Saving: ${contentToSave.length} chars`)
      console.log(`  - chunks sent to client: ${sentContentToClient}`)
      console.log(`  - sent to client: ${contentToSave}`)
      console.log(`  - response AI: ${fullResponseFromAI}`)

      // DON'T save to database yet - let frontend finalize
      // Message stays in 'streaming' status until frontend calls /finalize
      console.log('⏸️  Not saving to DB - waiting for frontend to finalize')

      // Streaming complete - deduct credits
      try {

        // Deduct credits if cost > 0
        if (messageCost > 0) {
          // Credits already deducted when first chunk was sent
        }

        // Update tab and set timestamps
        await prisma.skripsi_tabs.update({
          where: { id: tabId },
          data: { updated_at: new Date() }
        })

        await prisma.skripsi_sets.update({
          where: { id: setId },
          data: { updated_at: new Date() }
        })

        // Send completion with camelCase fields (like chatbot)
        onComplete({
          userMessage: {
            id: userMessage.id,
            senderType: userMessage.sender_type,
            content: userMessage.content,
            modeType: modeType,
            createdAt: userMessage.created_at.toISOString()
          },
          aiMessage: {
            id: aiMessage.id,
            senderType: aiMessage.sender_type,
            content: aiMessage.content,
            modeType: modeType,
            createdAt: aiMessage.created_at.toISOString()
          }
        })
      } catch (dbError) {
        console.error('Database error after streaming:', dbError)
        // Even if DB operations fail, we got the AI response
        // Send error to client with the response we have
        if (onError) {
          onError(new Error(`Failed to save message: ${dbError.message}`))
        }
        throw dbError
      }
    } catch (error) {
      console.error('Streaming error:', error)
      if (onError) {
        onError(error)
      }
      throw error
    }
  }
}
