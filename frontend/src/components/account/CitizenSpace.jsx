import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BellIcon,
  CheckCheckIcon,
  MessageCircleQuestionIcon,
  StarIcon,
} from 'lucide-react';
import { useFavorites } from '@/app/account/FavoritesContext.jsx';
import { fetchMyAnswers, fetchMyQuestions } from '@/app/account/accountApi';
import { questionStats } from '@/app/account/accountLogic';
import { CATEGORIES } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import CardRow from '@/components/board/CardRow.jsx';
import CategoryBars from '@/components/board/CategoryBars.jsx';
import DonutsCard from '@/components/board/Donuts.jsx';
import StatCard from '@/components/board/StatCard.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import { Button } from '@/components/ui/button';
import { QuestionList } from './MyQuestions.jsx';

const load = async () => {
  const [questions, answers] = await Promise.all([
    fetchMyQuestions(),
    fetchMyAnswers(),
  ]);
  return { questions, answers };
};

/** Tableau de bord du citoyen : ses questions, les réponses reçues, ses favoris. */
export default function CitizenSpace() {
  const { t } = useTranslation();
  const { ids } = useFavorites();
  const { data, loading, error } = useAsync(load);
  const questions = data?.questions ?? [];
  const answers = data?.answers ?? [];
  const stats = questionStats(questions);
  const received = questions.reduce((total, q) => total + q.answersCount, 0);

  return (
    <Page
      title={t('admin.dashboard.title')}
      subtitle={t('board.hello.citizen')}
      actions={
        <Button asChild className="h-12 px-6 text-base">
          <Link to="/forum/nouvelle">{t('forum.ask')}</Link>
        </Button>
      }
      busy={loading && !data}
      error={error}
    >
      {data && (
        <>
          <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              Icon={MessageCircleQuestionIcon}
              value={stats.total}
              label={t('account.stats.questions')}
            />
            <StatCard
              Icon={CheckCheckIcon}
              value={stats.answered}
              label={t('account.stats.answered')}
            />
            <StatCard
              Icon={BellIcon}
              value={stats.newAnswers}
              label={t('account.stats.newAnswers')}
            />
            <StatCard
              Icon={StarIcon}
              value={ids.length}
              label={t('board.nav.favorites')}
            />
          </section>

          {questions.length > 0 && (
            <div className="grid grid-cols-1 gap-7 2xl:grid-cols-2">
              <DonutsCard
                title={t('board.shares')}
                items={[
                  {
                    label: t('board.share.answered'),
                    part: stats.answered,
                    total: stats.total,
                    tone: 'green',
                  },
                  {
                    label: t('board.share.read'),
                    part: received - stats.newAnswers,
                    total: received,
                    tone: 'blue',
                  },
                ]}
              />
              <CategoryBars
                title={t('board.byCategory')}
                data={CATEGORIES.map((name) => ({
                  name,
                  value: questions.filter((q) => q.category === name).length,
                }))}
              />
            </div>
          )}

          <CardRow
            title={t('board.received')}
            subtitle={t('board.receivedHelp')}
            items={answers}
            emptyText={t('board.noReceived')}
          />

          <section className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>{t('account.myQuestions')}</h2>
              {questions.length > 5 && (
                <Link
                  to="/espace/questions"
                  className="font-medium text-board-blue-ink hover:underline"
                >
                  {t('board.seeAll')}
                </Link>
              )}
            </div>
            <QuestionList questions={questions.slice(0, 5)} />
          </section>
        </>
      )}
    </Page>
  );
}
