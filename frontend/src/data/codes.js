/** Fiche de chaque code : nom dans la langue de l'interface, promulgation, date des éditions officielles. */
import { CODES_INFO } from './codesInfo.js';
import { slugify } from './legalSearch.js';

const BY_SLUG = new Map(
  CODES_INFO.map((info) => [
    slugify(info.fr),
    { ...info, slug: slugify(info.fr) },
  ]),
);
const BY_SIGLE = new Map(
  [...BY_SLUG.values()].map((info) => [info.sigle, info]),
);

export const codeBySlug = (slug) => BY_SLUG.get(slug) ?? null;
export const codeBySigle = (sigle) =>
  BY_SIGLE.get(String(sigle ?? '').toUpperCase()) ?? null;

/** Nom d'un code en français ou en arabe ; `fallback` (nom du jeu de données) si le code est inconnu. */
export function codeLabel(slug, lang, fallback = '') {
  const info = codeBySlug(slug);
  if (!info) return fallback;
  return lang === 'ar' ? info.ar : info.fr;
}

const AR_SUFFIX = {
  bis: 'مكرر',
  ter: 'ثالثا',
  quater: 'رابعا',
  quinquies: 'خامسا',
  sexies: 'سادسا',
  septies: 'سابعا',
};

/** Numéro d'article dans la langue affichée : « 14-ter » -> « 14 ثالثا » (« 14-ter » s'afficherait à l'envers). */
export function articleLabel(num, lang) {
  if (lang !== 'ar') return String(num ?? '');
  return String(num ?? '').replace(/-([a-z]+)$/, (all, suffix) =>
    AR_SUFFIX[suffix] ? ` ${AR_SUFFIX[suffix]}` : all,
  );
}

/** « 2023-04-04 » -> « 04/04/2023 » (même écriture en français et dans l'interface arabe tunisienne). */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
