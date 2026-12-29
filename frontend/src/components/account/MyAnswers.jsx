import { useTranslation } from 'react-i18next';
import { fetchLawyerSpace } from '@/app/account/accountApi';
import useAsync from '@/app/forum/useAsync';
import Page, { CARD } from '@/components/common/Page.jsx';
import { CategoryBadge } from '@/components/forum/ForumParts.jsx';
import MessagePreview from './MessagePreview.jsx';

/** Page « Mes réponses » de l'avocat, y compris celles que l'administrateur a masquées. */
export default function MyAnswers() {
  const { t } = useTranslation();
  const { data, loading, error } = useAsync(fetchLawyerSpace);
  return (
    <Page
      title={t('board.nav.myAnswers')}
      busy={loading && !data}
      error={error}
    >
      {data && (
        <section className={CARD}>
          <h2>{t('account.lawyer.answers', { n: data.answers.length })}</h2>
          {data.answers.length === 0 && (
            <p className="mt-3 text-board-soft">
              {t('account.lawyer.noAnswers')}
            </p>
          )}
          <ul className="mt-2 divide-y divide-board-line">
            {data.answers.map((answer) => (
              <MessagePreview
                key={answer.id}
                to={`/forum/${answer.questionId}`}
                title={answer.title}
                text={answer.body}
                createdAt={answer.createdAt}
                hidden={answer.hidden}
                hiddenReason={answer.hiddenReason}
              >
                <CategoryBadge category={answer.category} />
              </MessagePreview>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
