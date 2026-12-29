import { useRef } from 'react';
import { ConversationChat } from '@/components/chat/rightSideBar/ConversationChat.jsx';
import { QuestionInput } from '@/components/chat/rightSideBar/QuestionInput.jsx';
import { Toaster } from '@/components/ui/toaster.jsx';

export const ChatUI = ({
  disabled,
  conversations,
  isQuerying,
  placeholder,
  onSubmit,
  userAvatar,
}) => {
  const chatConversationsContainerRef = useRef(null);
  return (
    <div className="flex flex-1 min-h-0 w-full flex-col">
      <div
        className="flex-1 min-h-0 overflow-y-auto py-4 px-4 lg:px-16"
        ref={chatConversationsContainerRef}
      >
        <ConversationChat
          conversations={conversations}
          isQuerying={isQuerying}
          chatConversationsContainerRef={chatConversationsContainerRef}
          userAvatar={userAvatar}
        />
      </div>
      <QuestionInput
        disabled={disabled}
        onSubmit={onSubmit}
        placeholder={placeholder}
      />
      <Toaster />
    </div>
  );
};
