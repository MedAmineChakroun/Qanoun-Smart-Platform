import { useTranslation } from 'react-i18next';
import { cn } from '@/utils.js';
import useLegalLang, { LEGAL_LANGS, setLegalLang } from './useLegalLang.js';

/** Français, arabe, ou les deux textes côte à côte. Le choix est mémorisé dans le navigateur. */
export default function LangToggle() {
  const { t } = useTranslation();
  const lang = useLegalLang();
  return (
    <div
      role="group"
      aria-label={t('legal.langAria')}
      className="inline-flex rounded-lg border border-gray-300 bg-white p-1"
    >
      {LEGAL_LANGS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={lang === value}
          onClick={() => setLegalLang(value)}
          className={cn(
            'rounded-md px-3 py-1 text-sm font-medium transition-colors',
            lang === value
              ? 'bg-gray-900 text-white'
              : 'text-gray-600 hover:bg-gray-100',
          )}
        >
          {t(`legal.codes.${value}`)}
        </button>
      ))}
    </div>
  );
}
