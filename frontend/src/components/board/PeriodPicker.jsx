import { useTranslation } from 'react-i18next';
import { CalendarDaysIcon, ChevronDownIcon } from 'lucide-react';
import { PERIODS, rangeLabel } from '@/app/board/boardLogic';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Choix de la période en haut du tableau de bord. */
export default function PeriodPicker({ value, keys, onChange }) {
  const { t, i18n } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-4 rounded-[14px] bg-board-card px-5 py-3.5 text-start shadow-board sm:w-auto"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-board-blue-soft text-board-blue-ink">
            <CalendarDaysIcon className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="grow leading-tight">
            <span className="block text-lg text-board-ink">
              {t(`board.period.${value}`)}
            </span>
            <span className="mt-1 block text-sm text-board-soft">
              {rangeLabel(keys, i18n.language)}
            </span>
          </span>
          <ChevronDownIcon
            className="h-5 w-5 text-board-soft"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {PERIODS.map((period) => (
          <DropdownMenuItem
            key={period}
            onSelect={() => onChange(period)}
            className="cursor-pointer py-2"
          >
            {t(`board.period.${period}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
