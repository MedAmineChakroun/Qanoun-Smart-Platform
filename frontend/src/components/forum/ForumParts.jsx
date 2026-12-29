import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheckIcon } from 'lucide-react';
import { DELETED_AUTHOR, excerpt, formatDate } from '@/app/forum/forumLogic';

export function CategoryBadge({ category }) {
  const { t } = useTranslation();
  return (
    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
      {t(`forum.category.${category}`)}
    </span>
  );
}

export function AnswerStatus({ count }) {
  const { t } = useTranslation();
  return count > 0 ? (
    <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
      {t('forum.answersCount', { n: count })}
    </span>
  ) : (
    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
      {t('forum.unanswered')}
    </span>
  );
}

/** Badge d'une réponse : l'API dit si l'avocat est vérifié AUJOURD'HUI. */
export function LawyerBadge({ verified }) {
  const { t } = useTranslation();
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
      <BadgeCheckIcon className="h-4 w-4" aria-hidden="true" />
      {t('forum.detail.verifiedBadge')}
    </span>
  ) : (
    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
      {t('forum.detail.unverifiedBadge')}
    </span>
  );
}

/** Avocat connecté mais pas (ou plus) vérifié : il lit le forum, il ne répond pas. */
export function NotVerifiedNotice({ status }) {
  const { t } = useTranslation();
  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      {t(status === 'code_sent' ? 'lawyer.noticeCode' : 'lawyer.notice')}{' '}
      <Link
        to="/avocat/verification"
        className="font-medium text-blue-700 hover:underline"
      >
        {t('nav.myVerification')}
      </Link>
    </p>
  );
}

/** « Par Nom · 14 déc. 2026 » dans la langue de l'interface. */
export function ByLine({ name, createdAt }) {
  const { t, i18n } = useTranslation();
  const author =
    name === DELETED_AUTHOR ? t('forum.deletedAuthor') : name || '—';
  return (
    <span className="text-sm text-gray-500">
      {t('forum.by', {
        // isolé : un nom latin dans une phrase arabe ne doit pas renverser la date
        name: `\u2068${author}\u2069`,
        date: formatDate(createdAt, i18n.language),
      })}
    </span>
  );
}

export function QuestionCard({ question }) {
  return (
    <Link
      to={`/forum/${encodeURIComponent(question.id)}`}
      className="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-gray-400 hover:shadow"
    >
      <div className="flex flex-wrap items-center gap-2">
        <CategoryBadge category={question.category} />
        <AnswerStatus count={question.answersCount} />
      </div>
      <h2 dir="auto" className="mt-3 text-lg font-semibold text-gray-900">
        {question.title}
      </h2>
      <p dir="auto" className="mt-1 text-sm text-gray-600">
        {excerpt(question.body)}
      </p>
      <div className="mt-3">
        <ByLine name={question.authorName} createdAt={question.createdAt} />
      </div>
    </Link>
  );
}
