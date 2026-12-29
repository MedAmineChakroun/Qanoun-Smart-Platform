/* eslint-disable camelcase */
/* eslint-disable no-unsafe-optional-chaining */
import { createSlice } from '@reduxjs/toolkit';
import { v4 as uuidv4 } from 'uuid';
import { MessageRole } from '@/enums/MessageRole.js';

const conversationsSlice = createSlice({
  name: 'conversations',
  initialState: {
    currentConversation: null,
    conversations: [],
  },
  reducers: {
    startConversation: (state, action) => {
      const newConversation = {
        id: action.payload.conversation_id,
        messages: [
          {
            id: uuidv4(),
            role: 'user',
            message: action.payload.question,
          },
        ],
      };
      state.currentConversation = action.payload.conversation_id;
      state.conversations.push(newConversation);
    },
    initializeConversation: (state, action) => {
      const { conversation_id, messages } = action.payload;
      const conversation = state.conversations.find(
        (c) => c.id === conversation_id,
      );
      if (conversation) {
        conversation.messages = messages;
      } else {
        state.conversations.push({
          id: conversation_id,
          messages,
        });
      }
    },
    setCurrentConversation: (state, action) => {
      state.currentConversationId = action.payload;
    },
    addMessage: (state, action) => {
      const { conversationId, role, message, answered, category } =
        action.payload;
      const conversation = state.conversations.find(
        (c) => c.id === conversationId,
      );
      if (conversation) {
        const entry = { id: uuidv4(), role, message };
        // `answered` : vraie réponse (pas un message d'erreur) ; `category` : catégorie proposée pour le forum
        if (answered) Object.assign(entry, { answered, category });
        const lastIndex = conversation.messages.length - 1;
        // Question reposée : la nouvelle réponse remplace la précédente (les réponses arrivent en une seule fois).
        if (
          role === MessageRole.ASSISTANT &&
          conversation.messages[lastIndex]?.role === role
        ) {
          conversation.messages[lastIndex] = entry;
        } else {
          conversation.messages.push(entry);
        }
      }
    },
    /** Avis de la personne sur une réponse : true, false, ou null s'il est retiré. */
    setHelpful: (state, action) => {
      const { conversationId, messageId, helpful } = action.payload;
      const entry = state.conversations
        .find((c) => c.id === conversationId)
        ?.messages.find((m) => m.id === messageId);
      if (entry) entry.helpful = helpful;
    },
    setUserHistory: (state, action) => {
      state.conversations = action.payload;
    },
    deleteConversationFromHistory: (state, action) => {
      state.conversations = state.conversations.filter(
        (c) => c.id !== action.payload.conversationId,
      );
    },
  },
});

export const {
  startConversation,
  addMessage,
  initializeConversation,
  setCurrentConversation,
  setHelpful,
  setUserHistory,
  deleteConversationFromHistory,
} = conversationsSlice.actions;

export default conversationsSlice.reducer;
