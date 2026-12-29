import React, { useCallback } from 'react';
import logo from '/assets/logo.png';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QuestionCard } from '@/components/chat/mainBar/QuestionCard.jsx';
import { QuestionInput } from '@/components/chat/rightSideBar/QuestionInput.jsx';
import { questionSamples } from '@/components/chat/data/questionSamples.jsx';
import { useChat } from '@/context/chatContext.jsx';

function MainBar() {
  const { t } = useTranslation();
  const { user, startChat } = useChat();
  const navigate = useNavigate();

  const handleSubmit = useCallback(
    (value) => {
      if (!user || !value?.trim()) return;
      const id = startChat(value.trim());
      navigate(`/chat/${id}`);
    },
    [user, startChat, navigate],
  );

  return (
    <div className="flex flex-1 min-h-0 w-full flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-4">
        <div className="flex flex-col items-center justify-center gap-2">
          <img src={logo} alt="" className="w-20 h-20 opacity-35" />
          <h2 className="text-2xl text-center">{t('chat.help')}</h2>
        </div>
        <div className="mx-auto mt-4 grid max-w-5xl gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {questionSamples.map((question) => (
            <QuestionCard
              key={question.id}
              questionText={t(`chat.samples.${question.id}`)}
              onClickCard={handleSubmit}
              icon={question.icon}
            />
          ))}
        </div>
      </div>
      <QuestionInput
        onSubmit={handleSubmit}
        placeholder={t('chat.askPlaceholder')}
      />
    </div>
  );
}

export default MainBar;
