import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDispatch, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { getFreshToken } from '@/app/authToken.js';
import { askRequest, removeFeedback, sendFeedback } from '@/app/chat/askApi.js';
import {
  ASK_TIMEOUT_MS,
  askErrorKey,
  buildHistory,
  formatAnswer,
  forumCategory,
  loadConversations,
  saveConversations,
} from '@/app/chat/askLogic.js';
import {
  addMessage,
  deleteConversationFromHistory,
  setCurrentConversation,
  setHelpful,
  setUserHistory,
  startConversation,
} from '@/app/state/conversation/conversationSlice.js';
import { MessageRole } from '@/enums/MessageRole.js';

const ChatContext = createContext(null);

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Chat : pose les questions à l'API d'Amine (POST /chat/ask, qui interroge le service d'Aymen) et garde l'historique.
 * Le service d'IA ne garde pas l'historique : il est enregistré dans ce navigateur, séparément pour chaque utilisateur.
 */
export const ChatProvider = ({ children }) => {
  const { user: authUser } = useAuth();
  const { t, i18n } = useTranslation();
  const dispatch = useDispatch();
  const store = useStore();
  // les composants du chat lisent user.id et user.imageUrl
  const user = useMemo(
    () => (authUser ? { ...authUser, imageUrl: undefined } : null),
    [authUser],
  );
  const [isQuerying, setIsQuerying] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const userIdRef = useRef(null);
  userIdRef.current = user?.id ?? null;

  const persist = useCallback(
    (userId) =>
      saveConversations(
        getStorage(),
        userId,
        store.getState().conversations.conversations,
      ),
    [store],
  );

  // Au changement d'utilisateur : on charge SON historique (et jamais celui du précédent).
  useEffect(() => {
    dispatch(setUserHistory(loadConversations(getStorage(), user?.id)));
    setHydrated(true);
  }, [user?.id, dispatch]);

  // Titres et noms de codes dans la langue de la RÉPONSE (une réponse arabe cite « مجلة الشغل، الفصل 14 »).
  const labels = useCallback(
    (answerLang) => {
      const lang = answerLang === 'ar' ? 'ar' : 'fr';
      return {
        sourcesTitle: t('chat.sources', { lng: lang }),
        noAnswer: t('chat.noAnswer', { lng: lang }),
        articleAbbr: t('chat.articleAbbr', { lng: lang }),
        faqDraft: t('chat.faqDraft', { lng: lang }),
        written: t('chat.written', { lng: lang }),
        lang,
      };
    },
    [t],
  );

  const sendQuestion = useCallback(
    async (conversationId, question) => {
      const askedBy = userIdRef.current;
      if (!askedBy) return;
      setIsQuerying(true);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
      const conversation = () =>
        store
          .getState()
          .conversations.conversations.find((c) => c.id === conversationId);
      let text;
      let ok = false;
      let category;
      try {
        const token = await getFreshToken();
        const result = await askRequest({
          question,
          conversationId,
          history: buildHistory(conversation()?.messages),
          token,
          signal: controller.signal,
        });
        text = formatAnswer(result, labels(result.lang || i18n.language));
        category = forumCategory(question, result.sources);
        ok = true;
      } catch (error) {
        text = t(askErrorKey(error));
      }
      clearTimeout(timer);
      setIsQuerying(false);
      if (userIdRef.current !== askedBy) return; // la session a changé pendant l'attente
      dispatch(
        addMessage({
          conversationId,
          role: MessageRole.ASSISTANT,
          message: text,
          answered: ok,
          category,
        }),
      );
      if (ok) persist(askedBy);
    },
    [dispatch, i18n.language, labels, persist, store, t],
  );

  /** Nouvelle discussion : renvoie son identifiant (pour ouvrir /chat/:id). */
  const startChat = useCallback(
    (question) => {
      const id = uuidv4();
      dispatch(startConversation({ conversation_id: id, question }));
      dispatch(setCurrentConversation(id));
      persist(userIdRef.current);
      sendQuestion(id, question);
      return id;
    },
    [dispatch, persist, sendQuestion],
  );

  /** Nouvelle question dans une discussion existante. */
  const continueChat = useCallback(
    (conversationId, question) => {
      dispatch(
        addMessage({
          conversationId,
          role: MessageRole.USER,
          message: question,
        }),
      );
      persist(userIdRef.current);
      sendQuestion(conversationId, question);
    },
    [dispatch, persist, sendQuestion],
  );

  /** Repose une question déjà posée (après une erreur, par exemple) : la nouvelle réponse remplace la dernière. */
  const askAgain = useCallback(
    (conversationId, question) => sendQuestion(conversationId, question),
    [sendQuestion],
  );

  /** Avis sur une réponse ; `helpful` null = avis retiré. Lève une erreur si l'API refuse. */
  const rate = useCallback(
    async (conversationId, message, question, helpful) => {
      if (helpful === null) await removeFeedback(message.id);
      else
        await sendFeedback({
          id: message.id,
          helpful,
          question,
          answer: message.message,
        });
      dispatch(setHelpful({ conversationId, messageId: message.id, helpful }));
      persist(userIdRef.current);
    },
    [dispatch, persist],
  );

  const deleteChat = useCallback(
    (conversationId) => {
      dispatch(deleteConversationFromHistory({ conversationId }));
      persist(userIdRef.current);
    },
    [dispatch, persist],
  );

  const value = useMemo(
    () => ({
      user,
      isQuerying,
      hydrated,
      startChat,
      continueChat,
      askAgain,
      rate,
      deleteChat,
    }),
    [
      user,
      isQuerying,
      hydrated,
      startChat,
      continueChat,
      askAgain,
      rate,
      deleteChat,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

export const useChat = () => useContext(ChatContext);
