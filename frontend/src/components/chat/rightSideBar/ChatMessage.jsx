import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@radix-ui/react-avatar';
import { CopyIcon } from '@radix-ui/react-icons';
import {
  RefreshCcwIcon,
  ScaleIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from 'lucide-react';
import { localize } from '@/app/auth/authLogic';
import { forumDraft } from '@/app/chat/askLogic.js';
import { canAsk } from '@/app/forum/forumLogic';
import { useChat } from '@/context/chatContext.jsx';
import { useCopyToClipboard } from '@/utils/hooks/useCopyToClipboard.js';
import { MessageRole } from '@/enums/MessageRole.js';
import { useToast } from '@/components/ui/use-toast';
import Typewriter from '@/components/chat/typeWriter/typewriter.jsx';

export const ChatMessage = ({
  message,
  conversationId,
  question,
  userAvatar,
  onRegenerate,
}) => {
  const { t } = useTranslation();
  const { user, rate } = useChat();
  const navigate = useNavigate();
  const messageRef = useRef(null);
  const [, copy] = useCopyToClipboard();
  const isBot = message.role !== MessageRole.USER;

  const [sending, setSending] = useState(false);
  const { toast } = useToast();
  const canRate = message.answered && question;

  /** Un second clic sur le même bouton retire l'avis. */
  const giveOpinion = async (helpful) => {
    const next = message.helpful === helpful ? null : helpful;
    setSending(true);
    let description = t(next === null ? 'chat.opinionRemoved' : 'chat.thanks');
    try {
      await rate(conversationId, message, question, next);
    } catch (error) {
      description = localize(t, error.messages?.[0] ?? 'auth.err.generic');
    }
    setSending(false);
    toast({
      description,
      style: { backgroundColor: '#f0f9ff', color: '#111827' },
    });
  };

  const copyToast = () => {
    toast({
      description: t('chat.copied'),
      style: { backgroundColor: '#f4ecbc', color: '#111827' },
    });
  };

  function handleCopy() {
    copy(messageRef.current?.innerText ?? '');
    copyToast();
  }

  return (
    <div className="flex items-start mt-4 mr-4">
      <Avatar className="mr-4 flex-shrink-0">
        <AvatarImage
          src={isBot ? '/assets/logo.png' : userAvatar || '/assets/user.png'}
          alt="avatar"
          className="h-8 w-8 rounded-full"
        />
        <AvatarFallback className="bg-black rounded-full p-1 h-8 flex items-center justify-center">
          {isBot ? 'B' : 'Y'}
        </AvatarFallback>
      </Avatar>
      <div className="flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex flex-row gap-2" />
        </div>
        <div className="bg-gray-100 rounded-lg p-2 mt-1 w-full">
          <div
            ref={messageRef}
            dir="auto"
            className="break-words text-start leading-normal"
          >
            <Typewriter markdownText={message.message} />
          </div>
        </div>
        <span className="text-xs text-gray-500 ">
          {isBot && (
            <div className="flex flex-wrap items-center gap-2 gap-x-2 mt-2">
              <button
                type="button"
                aria-label={t('chat.copy')}
                title={t('chat.copy')}
                onClick={handleCopy}
                className="flex items-center gap-1 text-gray-500 hover:text-gray-700"
              >
                <CopyIcon className="hover:text-zinc-900 cursor-pointer" />
              </button>
              {canRate &&
                [
                  [true, 'chat.like', ThumbsUpIcon],
                  [false, 'chat.dislike', ThumbsDownIcon],
                ].map(([helpful, key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={t(key)}
                    aria-pressed={message.helpful === helpful}
                    title={t(key)}
                    disabled={sending}
                    onClick={() => giveOpinion(helpful)}
                    className="flex items-center gap-1 text-gray-500 hover:text-gray-700"
                  >
                    <Icon
                      className={`w-4 h-4 ${message.helpful === helpful ? 'fill-current' : ''}`}
                    />
                  </button>
                ))}
              {onRegenerate && (
                <button
                  type="button"
                  aria-label={t('chat.regenerate')}
                  title={t('chat.regenerate')}
                  onClick={onRegenerate}
                  className="flex items-center gap-1 text-gray-500 hover:text-gray-700"
                >
                  <RefreshCcwIcon className="w-4 h-4" />
                </button>
              )}
              {canRate && canAsk(user) && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/forum/nouvelle', {
                      state: { draft: forumDraft(question, message.category) },
                    })
                  }
                  className="ms-2 inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-100"
                >
                  <ScaleIcon className="h-4 w-4" aria-hidden="true" />
                  {t('chat.askLawyer')}
                </button>
              )}
            </div>
          )}
        </span>
      </div>
    </div>
  );
};
