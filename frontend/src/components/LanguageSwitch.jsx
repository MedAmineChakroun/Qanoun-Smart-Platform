import { useTranslation } from 'react-i18next';
import { setLegalLang } from '@/components/legal/useLegalLang.js';
import { LANGUAGES } from '@/libs/i18n/i18n.js';
import { cn } from '@/utils/utils';

/** Français / العربية : langue du site et des articles de loi. Le choix est mémorisé. */
export default function LanguageSwitch({ className }) {
  const { t, i18n } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t('lang.switch')}
      className={cn(
        'inline-flex rounded-lg border border-gray-300 bg-white p-0.5',
        className,
      )}
    >
      {LANGUAGES.map((language) => {
        const active = i18n.language === language.code;
        return (
          <button
            key={language.code}
            type="button"
            lang={language.code}
            aria-pressed={active}
            onClick={() => setLegalLang(language.code)}
            className={cn(
              'rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-gray-600 hover:bg-gray-100',
            )}
          >
            {language.label}
          </button>
        );
      })}
    </div>
  );
}
