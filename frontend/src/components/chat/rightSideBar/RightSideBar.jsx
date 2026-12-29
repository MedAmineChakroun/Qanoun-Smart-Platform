import React, { useCallback, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChatUI } from '@/components/chat/rightSideBar/ChatUI.jsx';
import { useChat } from '@/context/chatContext.jsx';

const RightSideBar = () => {
  const { t } = useTranslation();
  const { user, isQuerying, hydrated, continueChat } = useChat();
  const navigate = useNavigate();
  const { uuid } = useParams();
  const conversation = useSelector((state) =>
    state.conversations.conversations.find((c) => c.id === uuid),
  );

  // Discussion inconnue (supprimée, autre compte…) : retour à l'accueil du chat,
  // mais seulement une fois l'historique de l'utilisateur chargé.
  useEffect(() => {
    if (hydrated && !conversation) navigate('/chat');
  }, [hydrated, conversation, navigate]);

  const handleSubmit = useCallback(
    (value) => {
      if (!value?.trim()) return;
      continueChat(uuid, value.trim());
    },
    [uuid, continueChat],
  );

  if (!conversation) return null;

  return (
    <ChatUI
      userAvatar={user.imageUrl}
      isQuerying={isQuerying}
      onSubmit={handleSubmit}
      placeholder={t('chat.typePlaceholder')}
      disabled={isQuerying}
      conversations={conversation.messages}
    />
  );
};

export default RightSideBar;
