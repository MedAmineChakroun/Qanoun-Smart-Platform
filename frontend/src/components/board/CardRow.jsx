import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { excerpt, formatDate } from '@/app/forum/forumLogic';
import AuthorName from '@/components/forum/AuthorName.jsx';
import { AnswerStatus, CategoryBadge } from '@/components/forum/ForumParts.jsx';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import CategoryIcon from './CategoryIcon.jsx';

function MessageCard({ item }) {
  const { i18n } = useTranslation();
  return (
    <article className="relative flex w-[calc(100vw-4rem)] max-w-[26rem] shrink-0 snap-start flex-col rounded-[14px] bg-board-card p-6 shadow-board">
      <div className="flex items-center gap-4 pe-20">
        <UserAvatar
          name={item.authorName}
          photoId={item.photoId}
          className="h-12 w-12 text-base"
        />
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight text-board-ink">
            <AuthorName name={item.authorName} />
          </p>
          <p className="text-sm text-board-soft">
            {formatDate(item.createdAt, i18n.language)}
          </p>
        </div>
      </div>
      <span
        aria-hidden="true"
        className="absolute end-5 top-5 flex h-16 w-16 items-center justify-center rounded-full bg-board-blue-soft text-board-blue-ink"
      >
        <CategoryIcon
          category={item.category}
          className="h-7 w-7"
          strokeWidth={1.75}
        />
      </span>
      <Link
        to={`/forum/${item.questionId ?? item.id}`}
        dir="auto"
        className="mt-5 text-lg font-semibold leading-snug text-board-ink after:absolute after:inset-0 hover:underline"
      >
        {item.title}
      </Link>
      <p dir="auto" className="mt-2 text-board-soft">
        {excerpt(item.body, 130)}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <CategoryBadge category={item.category} />
        {item.answersCount !== undefined && (
          <AnswerStatus count={item.answersCount} />
        )}
      </div>
    </article>
  );
}

const ARROW =
  'flex h-11 w-11 items-center justify-center rounded-[14px] bg-board-card text-board-green-ink shadow-board hover:bg-board-green-soft';

/** Rangée de messages qui défile : questions récentes, questions à traiter ou réponses reçues. */
export default function CardRow({ title, subtitle, items, emptyText }) {
  const { t, i18n } = useTranslation();
  const row = useRef(null);
  const move = (step) =>
    row.current?.scrollBy({
      left: step * 440 * (i18n.language === 'ar' ? -1 : 1),
      behavior: 'smooth',
    });
  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="!text-2xl !font-semibold">{title}</h2>
          <p className="mt-1 text-board-soft">{subtitle}</p>
        </div>
        {items.length > 1 && (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={t('board.previous')}
              className={ARROW}
            >
              <ChevronLeftIcon className="h-6 w-6 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={t('board.next')}
              className={ARROW}
            >
              <ChevronRightIcon className="h-6 w-6 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-5 rounded-[14px] bg-board-card p-6 text-board-soft shadow-board">
          {emptyText}
        </p>
      ) : (
        <div
          ref={row}
          className="scrollbar-none -mx-1 mt-5 flex snap-x scroll-px-1 gap-6 overflow-x-auto px-1 pb-3"
        >
          {items.map((item) => (
            <MessageCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
