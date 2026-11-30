import { memo } from 'react'
import { FaPaperPlane, FaStop } from 'react-icons/fa'
import MentionMenu from '../../../MentionMenu'
import { useChatComposer } from './hooks/useChatComposer'
import {
  ChatInputArea,
  ChatInputWrapper,
  ChatInput,
  SendButton,
} from './ChatComposer.styles'

const ChatComposer = memo(({ onSend, onStop, isStreaming }) => {
  const { value, canSend, mention, handleChange, handleKeyDown, submit } = useChatComposer({
    onSend,
    isStreaming,
  })

  return (
    <ChatInputArea>
      <ChatInputWrapper>
        {mention.isMenuOpen && (
          <MentionMenu
            matches={mention.matches}
            activeIndex={mention.activeIndex}
            onHover={mention.setActiveIndex}
            onPick={mention.pick}
          />
        )}
        <ChatInput
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Ketik pesan... @ untuk menyebut bagian laporan, Enter untuk kirim"
          disabled={isStreaming}
        />

        {isStreaming ? (
          <SendButton onClick={onStop} $variant="stop" title="Hentikan jawaban">
            <FaStop />
          </SendButton>
        ) : (
          <SendButton onClick={submit} disabled={!canSend} title="Kirim pesan">
            <FaPaperPlane />
          </SendButton>
        )}
      </ChatInputWrapper>
    </ChatInputArea>
  )
})

ChatComposer.displayName = 'ChatComposer'

export default ChatComposer
