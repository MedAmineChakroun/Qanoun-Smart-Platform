import { motion, stagger, useAnimate, useInView } from 'framer-motion';
import { useEffect } from 'react';
import { cn } from '@/utils';

// L'arabe est cursif : un mot découpé lettre par lettre perdrait ses liaisons.
// Les mots arabes restent donc entiers (ils apparaissent d'un seul bloc).
const ARABIC = /[\u0600-\u06FF]/;
const splitChars = (text) => (ARABIC.test(text) ? [text] : text.split(''));

export const TypewriterEffect = ({ words, className, cursorClassName }) => {
  // split text inside of words into array of characters
  const wordsArray = words.map((word) => ({
    ...word,
    text: splitChars(word.text),
  }));

  const [scope, animate] = useAnimate();
  const isInView = useInView(scope);
  useEffect(() => {
    if (isInView) {
      animate(
        'span',
        {
          display: 'inline-block',
          opacity: 1,
          width: 'fit-content',
        },
        {
          duration: 0.3,
          delay: stagger(0.1),
          ease: 'easeInOut',
        },
      );
    }
  }, [isInView]);

  const renderWords = () => (
    <motion.div ref={scope} className="inline">
      {wordsArray.map((word, idx) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={`word-${idx}`} className="inline-block">
          {word.text.map((char, index) => (
            <motion.span
              initial={{}}
              // eslint-disable-next-line react/no-array-index-key
              key={`char-${index}`}
              className={cn(
                `dark:text-white text-black opacity-0 hidden`,
                word.className,
              )}
            >
              {char}
            </motion.span>
          ))}
          &nbsp;
        </div>
      ))}
    </motion.div>
  );
  return (
    <div
      className={cn(
        'text-base sm:text-xl md:text-3xl lg:text-5xl font-bold text-center',
        className,
      )}
    >
      {renderWords()}
      <motion.span
        initial={{
          opacity: 0,
        }}
        animate={{
          opacity: 1,
        }}
        transition={{
          duration: 0.8,
          repeat: Infinity,
          repeatType: 'reverse',
        }}
        className={cn(
          'inline-block rounded-sm w-[4px] h-4 md:h-6 lg:h-10 bg-blue-500',
          cursorClassName,
        )}
      />
    </div>
  );
};

/** Titre animé : les mots apparaissent l'un après l'autre. Le texte passe à la ligne s'il manque de place. */
export const TypewriterEffectSmooth = ({
  words,
  className,
  cursorClassName,
}) => (
  <div
    className={cn(
      'my-6 text-2xl sm:text-3xl xl:text-5xl font-bold leading-tight xl:leading-tight',
      className,
    )}
  >
    {words.map((word, idx) => (
      <motion.span
        // eslint-disable-next-line react/no-array-index-key
        key={`word-${idx}`}
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, delay: 0.3 + idx * 0.25 }}
        className={cn('dark:text-white text-black', word.className)}
      >
        {word.text}{' '}
      </motion.span>
    ))}
    <motion.span
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8, repeat: Infinity, repeatType: 'reverse' }}
      className={cn(
        'inline-block align-middle rounded-sm w-[4px] h-6 xl:h-10 bg-blue-500',
        cursorClassName,
      )}
    />
  </div>
);
