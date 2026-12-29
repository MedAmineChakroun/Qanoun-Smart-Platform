import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalNav from '@/components/legal/LegalNav.jsx';
import { CONTACT_EMAIL } from '@/data/contact.js';

/** Chaque partie : un titre et des phrases courtes (traductions `privacy.<nom>.title` et `.items`). */
export const SECTIONS = [
  'who',
  'account',
  'public',
  'chat',
  'browser',
  'duration',
  'rights',
  'value',
];

export default function Privacy() {
  const { t } = useTranslation();
  document.title = `${t('privacy.title')} - Qanoun-AI`;
  return (
    <div className="min-h-screen bg-[#F1F1F1] text-gray-900">
      <LegalNav />
      <main className="text-start mx-auto max-w-3xl space-y-5 px-4 py-8">
        <div>
          <h1 className="text-3xl font-semibold">{t('privacy.title')}</h1>
          <p className="mt-1 text-gray-600">{t('privacy.subtitle')}</p>
        </div>
        {SECTIONS.map((name) => (
          <section
            key={name}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-semibold">
              {t(`privacy.${name}.title`)}
            </h2>
            <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-gray-800">
              {t(`privacy.${name}.items`, { returnObjects: true }).map(
                (item) => (
                  <li key={item}>{item}</li>
                ),
              )}
              {name === 'who' && (
                <li>
                  {CONTACT_EMAIL ? (
                    <>
                      {t('privacy.contact')}{' '}
                      <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        dir="ltr"
                        className="text-blue-700 underline"
                      >
                        {CONTACT_EMAIL}
                      </a>
                    </>
                  ) : (
                    t('privacy.noContact')
                  )}
                </li>
              )}
            </ul>
            {name === 'rights' && (
              <Link
                to="/profil"
                className="mt-4 inline-block font-medium text-blue-700 hover:underline"
              >
                {t('privacy.openProfile')}
              </Link>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
