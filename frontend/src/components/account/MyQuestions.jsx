import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchMyQuestions } from '@/app/account/accountApi';
import useAsync from '@/app/forum/useAsync';
import Page, { CARD } from '@/components/common/Page.jsx';
import { AnswerStatus, CategoryBadge } from '@/components/forum/ForumParts.jsx';
import { Button } from '@/components/ui/button';
import MessagePreview from './MessagePreview.jsx';

export function QuestionList({ questions }) {
  const { t } = useTranslation();
  if (questions.length === 0)
    return <p className="mt-3 text-board-soft">{t('account.noQuestions')}</p>;
  return (
    <ul className="mt-2 divide-y divide-board-line">
      {questions.map((question) => (
        <MessagePreview
          key={question.id}
          to={`/forum/${question.id}`}
          title={question.title}
          createdAt={question.createdAt}
          hidden={question.hidden}
          hiddenReason={question.hiddenReason}
        >
          <CategoryBadge category={question.category} />
          <AnswerStatus count={question.answersCount} />
          {question.newAnswers > 0 && (
            <span className="rounded-full bg-board-green-fill px-3 py-1 text-xs font-semibold text-white">
              {t('account.newAnswers', { n: question.newAnswers })}
            </span>
          )}
        </MessagePreview>
      ))}
    </ul>
  );
}

/** Page « Mes questions » du citoyen. */
export default function MyQuestions() {
  const { t } = useTranslation();
  const { data, loading, error } = useAsync(fetchMyQuestions);
  return (
    <Page
      title={t('account.myQuestions')}
      actions={
        <Button asChild className="h-12 px-6 text-base">
          <Link to="/forum/nouvelle">{t('forum.ask')}</Link>
        </Button>
      }
      busy={loading && !data}
      error={error}
    >
      {data && (
        <section className={CARD}>
          <QuestionList questions={data} />
        </section>
      )}
    </Page>
  );
}
