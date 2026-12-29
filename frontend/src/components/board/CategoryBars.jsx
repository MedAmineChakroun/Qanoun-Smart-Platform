import { useTranslation } from 'react-i18next';
import { ticks } from '@/app/board/boardLogic';
import { CARD } from '@/components/common/Page.jsx';

/** Barres verticales : une par domaine du droit. `data` : [{ name, value }]. */
export default function CategoryBars({ title, subtitle, data, emptyText }) {
  const { t } = useTranslation();
  const scale = ticks(Math.max(...data.map((d) => d.value), 1));
  const top = scale[scale.length - 1];
  const empty = data.every((d) => d.value === 0);

  return (
    <section className={`${CARD} flex flex-col`}>
      <h2>{title}</h2>
      {subtitle && <p className="mt-1 text-board-soft">{subtitle}</p>}
      {empty && (
        <p className="flex min-h-40 grow items-center justify-center text-center text-board-soft">
          {emptyText}
        </p>
      )}
      {!empty && (
        // téléphone : sept colonnes sont trop étroites pour leurs noms, les barres se couchent
        <ul className="mt-5 space-y-3 sm:hidden">
          {data.map(({ name, value }) => (
            <li key={name} className="flex items-center gap-3 text-sm">
              <span className="w-20 shrink-0 text-board-soft">
                {t(`forum.categoryShort.${name}`)}
              </span>
              <span className="flex min-w-0 grow items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3 rounded-e bg-board-blue"
                  style={{ width: `${(value / top) * 88}%` }}
                />
                <strong className="font-semibold">{value}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!empty && (
        <div className="mt-7 hidden min-h-60 grow gap-2 sm:flex">
          <div
            aria-hidden="true"
            className="relative mb-7 w-6 shrink-0 text-end text-sm text-board-soft"
          >
            {scale.map((value) => (
              <span
                key={value}
                className="absolute end-0 -translate-y-1/2"
                style={{ top: `${100 - (value / top) * 100}%` }}
              >
                {value}
              </span>
            ))}
          </div>
          <div className="relative flex min-w-0 grow">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-7 top-0"
            >
              {scale.map((value) => (
                <span
                  key={value}
                  className="absolute inset-x-0 h-px bg-board-line"
                  style={{ top: `${100 - (value / top) * 100}%` }}
                />
              ))}
            </div>
            <ul className="relative flex min-w-0 grow">
              {data.map(({ name, value }) => (
                <li
                  key={name}
                  aria-label={`${t(`forum.category.${name}`)} : ${value}`}
                  title={`${t(`forum.category.${name}`)} : ${value}`}
                  className="group flex min-w-0 flex-1 flex-col items-center"
                >
                  <span className="relative flex w-full min-h-0 grow items-end justify-center">
                    <span
                      className="relative w-3.5 rounded-t bg-board-blue transition-opacity group-hover:opacity-80"
                      style={{ height: `${(value / top) * 100}%` }}
                    >
                      {value > 0 && (
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-sm font-semibold text-board-ink">
                          {value}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="mt-2 h-5 whitespace-nowrap text-xs text-board-soft">
                    {t(`forum.categoryShort.${name}`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
