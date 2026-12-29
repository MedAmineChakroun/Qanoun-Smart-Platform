import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { excerpt, formatDate } from '@/app/forum/forumLogic';

/** Une ligne de l'espace personnel : titre, date, étiquettes, et le motif si le message a été masqué. */
export default function MessagePreview({
  to,
  title,
  text,
  createdAt,
  hidden = false,
  hiddenReason = '',
  children,
}) {
  const { t, i18n } = useTranslation();
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <span className="text-xs text-gray-500">
          {formatDate(createdAt, i18n.language)}
        </span>
      </div>
      {hidden ? (
        <p dir="auto" className="mt-2 font-medium text-gray-700">
          {title}
        </p>
      ) : (
        <Link
          to={to}
          dir="auto"
          className="mt-2 block font-medium text-board-blue-ink hover:underline"
        >
          {title}
        </Link>
      )}
      {text && (
        <p dir="auto" className="mt-1 text-sm text-gray-600">
          {excerpt(text)}
        </p>
      )}
      {hidden && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {t('account.hidden')} <bdi>{hiddenReason}</bdi>
        </p>
      )}
    </li>
  );
}
