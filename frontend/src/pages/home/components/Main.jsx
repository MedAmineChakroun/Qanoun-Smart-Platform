import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { parseWords } from '@/libs/i18n/words.js';
import { TypewriterEffect } from '../sections/TypewriterEffectSmooth';
import NewsletterForm from './NewsletterForm.jsx';
import { TypewriterEffectSmooth } from '@/components/ui/typewriter-effect';

export default function Main() {
  const { t } = useTranslation();
  const heroWords = parseWords(t('home.hero'));
  return (
    <section className="text-gray-600 body-font">
      <div className="px-6 lg:px-12 xl:px-20 flex pt-32 pb-10 md:flex-row flex-col items-center">
        <div className="lg:flex-grow md:w-2/5 flex flex-col md:items-start md:text-start mb-8 md:mb-0 items-center text-center">
          <h1 className="mb-5 items-center text-gray-900 text-wrap">
            <TypewriterEffectSmooth words={heroWords} />
          </h1>
          <p className="mb-4 xl:w-4/5 text-gray-600 text-xl">
            {t('home.heroText')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <NavLink to="/chat">
              <Button className="inline-flex items-center py-3 mt-2 font-medium text-white transition duration-500 ease-in-out transform bg-transparent border rounded-lg bg-gray-900">
                {t('home.askChat')}
              </Button>
            </NavLink>
            <NavLink to="/codes">
              <Button
                variant="secondary"
                className="inline-flex items-center py-3 mt-2 font-medium transition duration-500 ease-in-out transform bg-transparent border rounded-lg"
              >
                {t('home.codes')}
              </Button>
            </NavLink>
          </div>
        </div>
        <div className="md:ps-10 md:w-3/5 flex justify-center">
          <img
            className="w-full max-w-2xl rounded-2xl shadow-lg"
            alt={t('home.imageAlt')}
            src="/assets/tunisie.jpg"
          />
        </div>
      </div>
      <TypewriterEffect />
      <section className="relative">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <div className="py-10 md:py-14">
            <h1 className="mb-3 text-4xl md:text-5xl Avenir font-semibold text-gray-900">
              {t('home.newsletter.title')}
            </h1>
            <h1 className="mb-6 text-xl md:text-2xl font-semibold text-gray-600">
              {t('home.newsletter.text')}
            </h1>
            <NewsletterForm />
          </div>
        </div>
      </section>
    </section>
  );
}
