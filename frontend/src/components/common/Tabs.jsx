import { cn } from '@/utils/utils';

/** Onglets d'une liste. `tabs` : [{ key, label }] déjà traduits. */
export default function Tabs({ label, tabs, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={value === tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            'rounded-[14px] border px-4 py-2 font-medium',
            value === tab.key
              ? 'border-board-green-fill bg-board-green-fill text-white'
              : 'border-board-line bg-board-card text-board-ink hover:bg-board-green-soft',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
