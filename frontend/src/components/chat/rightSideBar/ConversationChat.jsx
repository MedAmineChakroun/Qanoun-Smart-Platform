import { useEffect } from 'react';
import { IconLoader } from '@tabler/icons-react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChatMessage } from '@/components/chat/rightSideBar/ChatMessage.jsx';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useChat } from '@/context/chatContext.jsx';
import { MessageRole } from '@/enums/MessageRole.js';

export const ConversationChat = ({
  conversations,
  isQuerying,
  chatConversationsContainerRef,
  userAvatar,
}) => {
  const { t } = useTranslation();
  const { uuid: id } = useParams();
  const { askAgain } = useChat();
  const messages = conversations ?? [];
  const last = messages[messages.length - 1];
  const lastQuestion = messages
    .filter((m) => m.role === MessageRole.USER)
    .pop();

  // Une longue réponse se lit depuis le début : on place la dernière question en haut de l'écran.
  useEffect(() => {
    const container = chatConversationsContainerRef.current;
    const questions =
      container?.querySelectorAll('[data-role="question"]') ?? [];
    questions[questions.length - 1]?.scrollIntoView({ block: 'start' });
  }, [conversations, chatConversationsContainerRef]);

  return (
    <div>
      <ScrollArea className="h-full w-full">
        {messages.map((chatEntry, index) => (
          <div
            key={`chatbot-message-${chatEntry.id}`}
            data-role={
              chatEntry.role === MessageRole.USER ? 'question' : 'reponse'
            }
          >
            <ChatMessage
              message={chatEntry}
              conversationId={id}
              question={
                messages[index - 1]?.role === MessageRole.USER
                  ? messages[index - 1].message
                  : ''
              }
              userAvatar={userAvatar}
              onRegenerate={
                chatEntry === last && lastQuestion && id && !isQuerying
                  ? () => askAgain(id, lastQuestion.message)
                  : undefined
              }
            />
          </div>
        ))}
        {isQuerying && (
          <div className="flex flex-col items-center gap-2 mt-4">
            <IconLoader variant="dots" className="h-8 w-8 animate-spin" />
            <p className="text-sm text-gray-500 text-center">
              {t('chat.thinking')}
            </p>
          </div>
        )}
      </ScrollArea>
    </div>
  );
};
