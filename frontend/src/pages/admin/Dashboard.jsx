import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  DownloadIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  UsersIcon,
} from 'lucide-react';
import { fetchDashboard } from '@/app/admin/adminApi';
import { saveCsv, todoList, toCsv } from '@/app/admin/adminLogic';
import {
  bucketLabel,
  buckets,
  byCategory,
  rangeLabel,
  series,
  sum,
} from '@/app/board/boardLogic';
import { CATEGORIES } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import EmailModeNotice from '@/components/admin/EmailModeNotice.jsx';
import CardRow from '@/components/board/CardRow.jsx';
import CategoryBars from '@/components/board/CategoryBars.jsx';
import DonutsCard from '@/components/board/Donuts.jsx';
import LineChart from '@/components/board/LineChart.jsx';
import PeriodPicker from '@/components/board/PeriodPicker.jsx';
import StatCard from '@/components/board/StatCard.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';

/** Ce qui attend une décision de l'administrateur. */
function Todo({ items }) {
  const { t } = useTranslation();
  return (
    <section className={`${CARD} flex flex-wrap items-center gap-3`}>
      <h2 className="me-2">{t('admin.dashboard.todo')}</h2>
      {items.length === 0 && (
        <p className="text-board-soft">{t('admin.dashboard.nothing')}</p>
      )}
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          className="inline-flex items-center gap-2 rounded-full bg-board-red-soft px-4 py-2 font-medium text-board-red-ink hover:underline"
        >
          <strong>{item.count}</strong>
          {t(`admin.dashboard.todoItems.${item.key}`)}
          <ArrowRightIcon
            className="h-4 w-4 rtl:rotate-180"
            aria-hidden="true"
          />
        </Link>
      ))}
    </section>
  );
}

/** Questions et réponses, mois par mois, avec les mêmes nombres dans un tableau. */
function ForumYear({ activity }) {
  const { t, i18n } = useTranslation();
  const months = buckets(activity.today, '12m');
  const lines = [
    {
      name: t('board.questions'),
      values: series(activity.questions, months),
      color: 'var(--board-blue)',
      soft: 'var(--board-blue-soft)',
    },
    {
      name: t('board.answers'),
      values: series(activity.answers, months),
      color: 'var(--board-red)',
      soft: 'var(--board-red-soft)',
    },
  ];
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{t('board.forumYear')}</h2>
        <ul className="flex gap-5 text-board-soft">
          {lines.map((line) => (
            <li key={line.name} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 rounded-full"
                style={{ backgroundColor: line.color }}
              />
              {line.name}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4">
        <LineChart
          keys={months}
          lines={lines}
          label={t('board.forumYear')}
          height={320}
          peaks
        />
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-board-blue-ink hover:underline">
          {t('admin.dashboard.table')}
        </summary>
        <table className="mt-3 w-full max-w-md">
          <thead>
            <tr className="border-b border-board-line text-board-soft">
              <th className="py-2 text-start font-medium">
                {t('board.month')}
              </th>
              {lines.map((line) => (
                <th key={line.name} className="py-2 text-start font-medium">
                  {line.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {months.map((month, i) => (
              <tr key={month} className="border-b border-board-line">
                <td className="py-1.5">
                  {bucketLabel(month, i18n.language, true)}
                </td>
                {lines.map((line) => (
                  <td key={line.name}>{line.values[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** Accueil de l'administrateur : décisions en attente, chiffres, activité, dernières questions. */
export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const { data, loading, error } = useAsync(fetchDashboard);
  const [period, setPeriod] = useState('30d');

  const activity = data?.activity;
  const keys = activity ? buckets(activity.today, period) : [];
  const signups = series(activity?.signups, keys);
  const added = {
    signups: sum(signups),
    questions: sum(series(activity?.questions, keys)),
  };

  const exportCsv = () =>
    saveCsv(
      `activite-qanoun-ai-${activity.today}.csv`,
      toCsv(
        [
          t(period === '12m' ? 'board.month' : 'board.day'),
          t('admin.dashboard.signups'),
          t('board.questions'),
          t('board.answers'),
        ],
        keys.map((key, i) => [
          key,
          signups[i],
          series(activity.questions, keys)[i],
          series(activity.answers, keys)[i],
        ]),
      ),
    );

  return (
    <Page
      title={t('admin.dashboard.title')}
      subtitle={t('board.hello.admin')}
      actions={
        data && <PeriodPicker value={period} keys={keys} onChange={setPeriod} />
      }
      busy={loading && !data}
      error={error}
    >
      {data && (
        <>
          <EmailModeNotice mode={data.emailMode} />
          <Todo items={todoList(data)} />

          <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              Icon={UsersIcon}
              value={data.users.total}
              label={t('admin.dashboard.users')}
              added={added.signups}
              detail={t('board.suspended', { n: data.users.suspended })}
            />
            <StatCard
              Icon={BadgeCheckIcon}
              value={data.lawyers.verified}
              label={t('admin.dashboard.lawyers')}
              detail={t('board.waiting', {
                n: data.lawyers.pending + data.lawyers.codeSent,
              })}
            />
            <StatCard
              Icon={MessageCircleQuestionIcon}
              value={data.forum.questions}
              label={t('admin.dashboard.forum')}
              added={added.questions}
              detail={t('board.noAnswer', { n: data.forum.unanswered })}
            />
            <StatCard
              Icon={MailIcon}
              value={data.newsletter.confirmed}
              label={t('admin.dashboard.letter')}
              detail={t('admin.dashboard.letterDetail', data.newsletter)}
            />
          </section>

          <div className="grid grid-cols-1 gap-7 2xl:grid-cols-2">
            <DonutsCard
              title={t('board.shares')}
              items={[
                {
                  label: t('board.share.answered'),
                  part: data.forum.questions - data.forum.unanswered,
                  total: data.forum.questions,
                  tone: 'red',
                },
                {
                  label: t('admin.dashboard.lawyers'),
                  part: data.lawyers.verified,
                  total: data.users.lawyers,
                  tone: 'green',
                },
                {
                  label: t('board.share.confirmed'),
                  part: data.newsletter.confirmed,
                  total: data.newsletter.confirmed + data.newsletter.waiting,
                  tone: 'blue',
                },
              ]}
            />
            <section className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2>{t('admin.dashboard.signups')}</h2>
                  <p className="mt-1 text-board-soft">
                    {rangeLabel(keys, i18n.language)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-2 rounded-[14px] border border-board-blue px-4 py-2 font-semibold text-board-blue-ink hover:bg-board-blue-soft"
                >
                  <DownloadIcon className="h-5 w-5" aria-hidden="true" />
                  {t('board.export')}
                </button>
              </div>
              <LineChart
                keys={keys}
                lines={[
                  {
                    name: t('admin.dashboard.signups'),
                    values: signups,
                    color: 'var(--board-blue)',
                  },
                ]}
                label={`${t('admin.dashboard.signups')} : ${added.signups}`}
                height={200}
                area
              />
            </section>
          </div>

          <div className="grid grid-cols-1 gap-7 2xl:grid-cols-[minmax(0,1fr)_30rem]">
            <ForumYear activity={activity} />
            <CategoryBars
              title={t('board.byCategory')}
              subtitle={t(`board.period.${period}`)}
              data={byCategory(activity.categories, keys, CATEGORIES)}
              emptyText={t('board.noQuestionPeriod')}
            />
          </div>

          <CardRow
            title={t('board.recent')}
            subtitle={t('board.recentHelp')}
            items={data.recent}
            emptyText={t('board.noQuestion')}
          />
        </>
      )}
    </Page>
  );
}
