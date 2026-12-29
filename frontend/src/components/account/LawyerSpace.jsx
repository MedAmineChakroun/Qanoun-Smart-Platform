import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarClockIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  StarIcon,
} from 'lucide-react';
import { useFavorites } from '@/app/account/FavoritesContext.jsx';
import { fetchLawyerSpace } from '@/app/account/accountApi';
import { daysLeft } from '@/app/account/accountLogic';
import { buckets, perDay, series, sum, tunisDay } from '@/app/board/boardLogic';
import { CATEGORIES, formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import CardRow from '@/components/board/CardRow.jsx';
import CategoryBars from '@/components/board/CategoryBars.jsx';
import { Donut } from '@/components/board/Donuts.jsx';
import LineChart from '@/components/board/LineChart.jsx';
import StatCard from '@/components/board/StatCard.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import LawyerStatusBadge from '@/components/lawyers/LawyerStatusBadge.jsx';

const RENEW_SOON = 30; // jours
const DAY = 86_400_000;

function VerificationCard({ profile, left }) {
  const { t, i18n } = useTranslation();
  const verified = profile.status === 'verified';
  const whole = Math.round((profile.verifiedUntil - profile.verifiedAt) / DAY);
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{t('nav.myVerification')}</h2>
        <LawyerStatusBadge status={profile.status} />
      </div>
      <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
        {verified && (
          <div className="w-40 shrink-0">
            <Donut
              label={t('board.daysLeft')}
              part={left ?? 0}
              total={whole > 0 ? whole : 365}
              tone={left <= RENEW_SOON ? 'red' : 'green'}
            />
          </div>
        )}
        <div className="space-y-3">
          <p>
            {verified
              ? t('account.lawyer.until', {
                  date: formatDate(profile.verifiedUntil, i18n.language),
                  n: left ?? 0,
                })
              : t(
                  profile.status === 'code_sent'
                    ? 'lawyer.noticeCode'
                    : 'lawyer.notice',
                )}
          </p>
          {verified && left !== null && left <= RENEW_SOON && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {t('account.lawyer.renewSoon')}
            </p>
          )}
          <Link
            to="/avocat/verification"
            className="inline-block font-medium text-board-blue-ink hover:underline"
          >
            {t('account.lawyer.openVerification')}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Tableau de bord de l'avocat : questions à traiter, ses réponses, la fin de sa vérification. */
export default function LawyerSpace() {
  const { t } = useTranslation();
  const { ids } = useFavorites();
  const { data, loading, error } = useAsync(fetchLawyerSpace);

  const months = buckets(tunisDay(Date.now()), '12m');
  const answers = series(
    perDay((data?.answers ?? []).map((answer) => answer.createdAt)),
    months,
  );
  const left =
    data?.profile.status === 'verified'
      ? daysLeft(data.profile.verifiedUntil)
      : null;

  return (
    <Page
      title={t('admin.dashboard.title')}
      subtitle={t('board.hello.lawyer')}
      busy={loading && !data}
      error={error}
    >
      {data && (
        <>
          <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              Icon={MessageCircleQuestionIcon}
              value={data.unanswered.length}
              label={t('board.nav.toAnswer')}
              detail={t(
                data.domains.length > 0
                  ? 'board.inMyDomains'
                  : 'board.allDomains',
              )}
            />
            <StatCard
              Icon={MessagesSquareIcon}
              value={data.answers.length}
              label={t('board.nav.myAnswers')}
              added={answers[answers.length - 1]}
              addedKey="board.addedMonth"
            />
            <StatCard
              Icon={CalendarClockIcon}
              value={left ?? '—'}
              label={t('board.daysLeft')}
              detail={t('nav.myVerification')}
            />
            <StatCard
              Icon={StarIcon}
              value={ids.length}
              label={t('board.nav.favorites')}
            />
          </section>

          <div className="grid grid-cols-1 gap-7 2xl:grid-cols-2">
            <VerificationCard profile={data.profile} left={left} />
            <section className={CARD}>
              <h2>{t('board.nav.myAnswers')}</h2>
              <p className="mt-1 text-board-soft">{t('board.period.12m')}</p>
              <LineChart
                keys={months}
                lines={[
                  {
                    name: t('board.answers'),
                    values: answers,
                    color: 'var(--board-blue)',
                  },
                ]}
                label={`${t('board.nav.myAnswers')} : ${sum(answers)}`}
                height={200}
                area
              />
            </section>
          </div>

          <CardRow
            title={t('board.nav.toAnswer')}
            subtitle={t('board.toAnswerHelp')}
            items={data.unanswered.slice(0, 8).map((question) => ({
              ...question,
              answersCount: undefined,
            }))}
            emptyText={t('account.lawyer.noUnanswered')}
          />

          <CategoryBars
            title={t('board.waitingByCategory')}
            data={CATEGORIES.map((name) => ({
              name,
              value: data.unanswered.filter((q) => q.category === name).length,
            }))}
            emptyText={t('account.lawyer.noUnanswered')}
          />
        </>
      )}
    </Page>
  );
}
