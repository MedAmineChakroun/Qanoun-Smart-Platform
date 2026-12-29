import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { percent } from '@/app/board/boardLogic';
import { CARD } from '@/components/common/Page.jsx';

const TONES = {
  red: ['var(--board-red)', 'var(--board-red-soft)'],
  green: ['var(--board-green)', 'var(--board-green-soft)'],
  blue: ['var(--board-blue)', 'var(--board-blue-soft)'],
};
const R = 39;
const AROUND = 2 * Math.PI * R;

/** Anneau : une part d'un total. Rien à mesurer (total nul) : un tiret, pas « 0 % ». */
export function Donut({ part, total, label, tone, asNumbers = false }) {
  const { t } = useTranslation();
  const value = percent(part, total);
  const [color, soft] = TONES[tone];
  const numbers = t('board.ofTotal', { part, total });
  let text = '—';
  if (value !== null) text = asNumbers ? `${part}/${total}` : `${value} %`;
  return (
    <figure className="min-w-0 text-center">
      <div
        role="img"
        aria-label={`${label} : ${value === null ? '—' : `${value} % (${numbers})`}`}
        title={value === null ? undefined : numbers}
        className="relative mx-auto aspect-square w-full max-w-36"
      >
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={soft}
            strokeWidth="21"
          />
          {value > 0 && (
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={color}
              strokeWidth="21"
              strokeDasharray={`${(value / 100) * AROUND} ${AROUND}`}
            />
          )}
        </svg>
        <span
          dir="ltr"
          className="absolute inset-[23%] flex items-center justify-center rounded-full bg-board-card text-base font-semibold text-board-ink shadow-[0_6px_14px_rgb(0_0_0/0.12)] sm:text-xl"
        >
          {text}
        </span>
      </div>
      <figcaption className="mt-3 text-sm font-medium leading-snug text-board-ink sm:text-base">
        {label}
      </figcaption>
    </figure>
  );
}

export default function DonutsCard({ title, items }) {
  const { t } = useTranslation();
  const [asNumbers, setAsNumbers] = useState(false);
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{title}</h2>
        <label
          htmlFor="donut-numbers"
          className="flex cursor-pointer items-center gap-2 text-board-ink"
        >
          <input
            id="donut-numbers"
            type="checkbox"
            checked={asNumbers}
            onChange={(event) => setAsNumbers(event.target.checked)}
            className="h-5 w-5 accent-[var(--board-green-fill)]"
          />
          {t('board.showNumbers')}
        </label>
      </div>
      <div className="mt-7 flex justify-center gap-4 sm:gap-8 [&>*]:max-w-44 [&>*]:flex-1">
        {items.map((item) => (
          <Donut key={item.label} {...item} asNumbers={asNumbers} />
        ))}
      </div>
    </section>
  );
}
