import { useTranslation } from 'react-i18next';
import { ArrowUpIcon } from 'lucide-react';

/** Un chiffre : icône ronde, valeur, nom, précision. `added` : nouveautés récentes (flèche verte). */
export default function StatCard({
  Icon,
  value,
  label,
  detail,
  added = 0,
  addedKey = 'board.added',
}) {
  const { t, i18n } = useTranslation();
  const format = (n) =>
    typeof n === 'number'
      ? n.toLocaleString(i18n.language === 'ar' ? 'ar-TN' : 'fr-FR')
      : n;
  return (
    <div className="flex items-center gap-5 rounded-[14px] bg-board-card p-5 shadow-board xl:flex-col xl:gap-3 xl:py-7 xl:text-center min-[1700px]:flex-row min-[1700px]:gap-6 min-[1700px]:px-7 min-[1700px]:text-start">
      <span className="flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-full bg-board-green-soft text-board-green-ink">
        <Icon className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-4xl font-bold leading-none text-board-ink">
          {format(value)}
        </p>
        <p className="mt-2 text-board-ink">{label}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-board-soft xl:justify-center min-[1700px]:justify-start">
          {added > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-board-green-ink">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-board-green-soft">
                <ArrowUpIcon className="h-3 w-3" aria-hidden="true" />
              </span>
              <bdi>{t(addedKey, { n: format(added) })}</bdi>
            </span>
          )}
          {detail && <span>{detail}</span>}
        </p>
      </div>
    </div>
  );
}
