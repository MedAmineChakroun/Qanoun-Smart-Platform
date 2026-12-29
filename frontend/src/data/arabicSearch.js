/**
 * Recherche bilingue dans les textes juridiques : analyse de la requête (arabe, française ou mixte).
 *
 * Chaque mot devient un « groupe » avec ses équivalents français (alts) et arabes (ar), grâce au glossaire
 * (glossaireArFr.js) lu dans les deux sens. Le classement des articles est dans legalSearch.js.
 * Le même algorithme (sens arabe -> français) est reproduit en Python pour le service de réponse
 * (src/query_expand.py) : les cas de tools/fixtures/expand-cases.json sont vérifiés des deux côtés.
 */
import {
  AR_ARTICLE_SUFFIX,
  AR_STOPWORDS,
  CODE_ALIASES,
  GLOSSARY_LINES,
  SYNONYMES_FR,
} from './glossaireArFr.js';

const ARABIC_LETTER = /[\u0600-\u06FF]/;
const DIACRITICS = /[\u0617-\u061A\u064B-\u0655\u0670\u06D6-\u06ED\u0640]/g;

export function containsArabic(value) {
  return ARABIC_LETTER.test(String(value ?? ''));
}

/** Voyelles brèves et tatweel retirés, hamza/ya/ta marbuta unifiés, chiffres arabes -> 0-9. */
export function normalizeAr(value) {
  return String(value ?? '')
    .replace(DIACRITICS, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[؟،؛]/g, ' ');
}

/** Minuscules, sans accents, « œ » -> « oe », apostrophes typographiques -> « ' », espaces simples. */
export function foldLatin(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/[’‘`´]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalisation commune à l'indexation et à la recherche (français + arabe). */
export function normalizeText(value) {
  return foldLatin(normalizeAr(value));
}

// ───────────────────────── Glossaire ─────────────────────────

const stripDefinite = (word) =>
  word.startsWith('ال') && word.length - 2 >= 2 ? word.slice(2) : word;
const stemPhrase = (phrase) =>
  normalizeAr(phrase).split(/\s+/).filter(Boolean).map(stripDefinite).join(' ');

/** Lit les lignes « variantes arabes = termes français » -> [{ ar, fr, frDisplay }]. */
export function parseGlossary(lines) {
  const entries = [];
  lines.forEach((line) => {
    const [left, right] = String(line).split(' = ');
    if (!left || !right) return;
    const ar = left
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean);
    const frDisplay = right
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!ar.length || !frDisplay.length) return;
    entries.push({ ar, frDisplay, fr: frDisplay.map(foldLatin) });
  });
  return entries;
}

const ENTRIES = parseGlossary(GLOSSARY_LINES);
const INDEX = new Map(); // clé arabe normalisée -> entrée
const CONFLICTS = [];
let MAX_PHRASE = 1;
ENTRIES.forEach((entry) => {
  entry.ar.forEach((variant) => {
    const keys = new Set([
      normalizeAr(variant).split(/\s+/).filter(Boolean).join(' '),
      stemPhrase(variant),
    ]);
    keys.forEach((key) => {
      if (!key) return;
      const known = INDEX.get(key);
      if (known && known !== entry)
        CONFLICTS.push({ key, a: known.ar[0], b: entry.ar[0] });
      else INDEX.set(key, entry);
      MAX_PHRASE = Math.max(MAX_PHRASE, key.split(' ').length);
    });
  });
});
const STOP = new Set(
  AR_STOPWORDS.map((w) => stripDefinite(normalizeAr(w))).concat(
    AR_STOPWORDS.map(normalizeAr),
  ),
);

// Sens français -> arabe : pour les codes dont seul le texte arabe est disponible.
const frMatches = (term, token) =>
  term === token ||
  (token.length >= 5 && !/[ '-]/.test(term) && term.startsWith(token)) ||
  (term.length >= 3 &&
    token.startsWith(term) &&
    (token.length - term.length <= 2 || term.length >= 5));

const SYNONYMS = new Map();
parseGlossary(SYNONYMES_FR).forEach((entry) =>
  entry.ar.forEach((word) => SYNONYMS.set(foldLatin(word), entry)),
);

/** « héritage » -> « succession », « héritier » : mots de la loi à chercher en plus du mot saisi. */
export const legalSynonyms = (token) => SYNONYMS.get(token) ?? null;

/** Mots arabes (normalisés, sans « ال ») équivalents d'un mot français ; [] si le glossaire ne le connaît pas. */
export function arabicEquivalents(token) {
  const out = new Set();
  ENTRIES.forEach((entry) => {
    if (entry.fr.some((term) => frMatches(term, token)))
      entry.ar.forEach((v) => out.add(stemPhrase(v)));
  });
  return [...out];
}

export const glossaryEntries = ENTRIES;
export const glossaryConflicts = CONFLICTS;

const PREFIXES = [
  'وال',
  'بال',
  'كال',
  'فال',
  'لل',
  'ال',
  'و',
  'ف',
  'ب',
  'ل',
  'ك',
];
const SUFFIXES = ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'ه', 'ا'];

/** Formes possibles d'un mot arabe : tel quel, sans préfixe (و/ب/ل/ال…), sans suffixe (pluriel, pronom). */
export function wordForms(word) {
  const forms = [];
  const push = (form) => {
    if (form && form.length >= 2 && !forms.includes(form)) forms.push(form);
  };
  push(word);
  let layer = [word];
  for (let round = 0; round < 2; round += 1) {
    const next = [];
    layer.forEach((form) => {
      PREFIXES.forEach((prefix) => {
        if (form.startsWith(prefix) && form.length - prefix.length >= 2) {
          const stem = form.slice(prefix.length);
          if (!forms.includes(stem)) next.push(stem);
          push(stem);
        }
      });
    });
    layer = next;
  }
  [...forms].forEach((form) => {
    SUFFIXES.forEach((suffix) => {
      if (form.endsWith(suffix) && form.length - suffix.length >= 3)
        push(form.slice(0, -suffix.length));
    });
    // ta marbuta devant un pronom : « تصفيتها » -> « تصفية »
    ['تها', 'تهم', 'ته'].forEach((suffix) => {
      if (form.endsWith(suffix) && form.length - suffix.length >= 3)
        push(`${form.slice(0, -suffix.length)}ه`);
    });
  });
  return forms;
}

/** Mot arabe à chercher dans un texte arabe : sans « ال » ni préposition collée (« بالعقد » -> « عقد »). */
export function arabicCore(word) {
  const w = normalizeAr(word).trim();
  const m = /^(?:وال|بال|كال|فال|ولل|لل|ال)(.{2,})$/.exec(w);
  return m ? m[1] : w;
}

const isStopword = (word) =>
  word.length < 2 || wordForms(word).some((form) => STOP.has(form));

// ───────────────────────── Analyse d'une requête ─────────────────────────

const FR_STOPWORDS = new Set(
  "a au aux avec ce ces dans de des du d en et il la le les l ou par pour qu que qui sur un une est ont sont se son sa ses n'est y quel quelle quels quelles comment quand combien pourquoi peut peut-on peuvent doit doivent faut etre avoir fait faire cas tunisie tunisien tunisienne selon entre apres avant pendant plus moins tout tous toute toutes meme si ne pas n s c on je mon ma mes elle ils elles leur leurs cette cet lors chaque obtenir demander savoir causes raisons conditions".split(
    ' ',
  ),
);

const SUFFIX_WORDS = {
  bis: 'bis',
  ter: 'ter',
  quater: 'quater',
  quinquies: 'quinquies',
  sexies: 'sexies',
  septies: 'septies',
  quinter: 'quinter',
};
const AR_SUFFIX_NORMALIZED = Object.fromEntries(
  Object.entries(AR_ARTICLE_SUFFIX).map(([k, v]) => [normalizeAr(k), v]),
);
const ARTICLE_REF = new RegExp(
  '(?:^|\\s)(?:article|art\\.?|' +
    ['فصل', 'الفصل', 'مادة', 'المادة'].map(normalizeAr).join('|') +
    ')\\s*(?:عدد|رقم|n°|no|num)?\\s*(\\d{1,4})' +
    '(?:\\s*[-–]?\\s*(' +
    [
      ...Object.keys(AR_SUFFIX_NORMALIZED),
      ...Object.keys(SUFFIX_WORDS),
      '\\d{1,2}',
    ].join('|') +
    '))?(?=$|\\s|[.,;:)])',
  'iu',
);

/** « الفصل 14 ثالثا » / « article 14 ter » -> { num: '14', suffix: 'ter', label: '14-ter' }. */
export function parseArticleRef(query) {
  const q = normalizeText(query);
  const match = ARTICLE_REF.exec(q);
  const bare = match
    ? null
    : /^(\d{1,4})(?:[-\s](bis|ter|quater|quinquies|sexies|septies|\d{1,2}))?$/.exec(
        q.trim(),
      );
  const found = match ?? bare;
  if (!found) return { ref: null, rest: query };
  const num = found[1];
  let suffix = found[2] ? found[2].toLowerCase() : '';
  suffix = AR_SUFFIX_NORMALIZED[suffix] ?? SUFFIX_WORDS[suffix] ?? suffix;
  const rest = match ? q.replace(match[0], ' ') : '';
  return {
    ref: { num, suffix, label: suffix ? `${num}-${suffix}` : num },
    rest,
  };
}

/**
 * Analyse une requête (arabe, française ou mixte).
 * codes : [{ slug, code }] (facultatif) pour reconnaître « مجلة الشغل » / « code du travail ».
 * hasArabicText : true si les articles ont un texte arabe (alors un mot arabe inconnu est cherché tel quel).
 */
export function analyzeQuery(
  query,
  { codes = [], hasArabicText = false } = {},
) {
  const parsed = parseArticleRef(query);
  let rest = normalizeText(parsed.rest);
  const groups = [];
  const ignored = [];
  let codeHint = '';

  // 1. Nom d'un code (arabe ou français) -> priorité à ce code, puis retiré de la requête.
  const findCode = (nameFr) =>
    codes.find((c) => foldLatin(c.code) === foldLatin(nameFr));
  CODE_ALIASES.forEach((alias) => {
    alias.ar.forEach((arName) => {
      const key = normalizeAr(arName);
      if (!codeHint && rest.includes(key)) {
        const target = findCode(alias.fr[0]);
        if (target) {
          codeHint = target.slug;
          rest = rest.replace(key, ' ');
        }
      }
    });
  });
  [...codes]
    .sort((a, b) => b.code.length - a.code.length)
    .forEach((c) => {
      const key = foldLatin(c.code);
      if (!codeHint && rest.includes(key)) {
        codeHint = c.slug;
        rest = rest.replace(key, ' ');
      }
    });

  // Les puces affichées à l'écran reprennent les mots tels que l'utilisateur les a écrits (avec ة, أ…).
  const original = new Map();
  String(query ?? '')
    .split(/[\s.,;:!?()«»"“”/\\؟،]+/)
    .forEach((word) => word && original.set(normalizeText(word), word));
  const labelOf = (word) => original.get(word) ?? word;

  // 2. Mots : expressions du glossaire (la plus longue d'abord), sinon mot français / arabe inconnu.
  const tokens = rest.split(/[\s.,;:!?()«»"“”/\\]+/).filter(Boolean);
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (!containsArabic(token)) {
      if (!FR_STOPWORDS.has(token) && token.length > 0) {
        const synonyms = legalSynonyms(token);
        const alts = [...new Set([token, ...(synonyms?.fr ?? [])])];
        groups.push({
          kind: 'literal',
          label: token,
          alts,
          altsDisplay: [...new Set([token, ...(synonyms?.frDisplay ?? [])])],
          ar: [...new Set(alts.flatMap(arabicEquivalents))],
        });
      }
      i += 1;
      continue;
    }
    let matched = null;
    for (
      let n = Math.min(MAX_PHRASE, tokens.length - i);
      n >= 1 && !matched;
      n -= 1
    ) {
      const slice = tokens.slice(i, i + n);
      if (slice.some((w) => !containsArabic(w))) continue;
      const perWord = slice.map((w) => wordForms(w).slice(0, 10));
      const stack = [['', 0]];
      while (stack.length && !matched) {
        const [prefix, depth] = stack.pop();
        if (depth === n) {
          const entry = INDEX.get(prefix);
          if (entry) matched = { entry, n };
          continue;
        }
        for (let k = perWord[depth].length - 1; k >= 0; k -= 1) {
          stack.push([
            depth === 0 ? perWord[depth][k] : `${prefix} ${perWord[depth][k]}`,
            depth + 1,
          ]);
        }
      }
    }
    if (matched) {
      groups.push({
        kind: 'glossary',
        label: tokens
          .slice(i, i + matched.n)
          .map(labelOf)
          .join(' '),
        alts: matched.entry.fr,
        altsDisplay: matched.entry.frDisplay,
        ar: [
          ...new Set([
            tokens
              .slice(i, i + matched.n)
              .map(arabicCore)
              .join(' '),
            ...matched.entry.ar.map(stemPhrase),
          ]),
        ],
      });
      i += matched.n;
    } else if (isStopword(token)) {
      i += 1;
    } else if (hasArabicText) {
      groups.push({
        kind: 'arabic-literal',
        label: labelOf(token),
        alts: [token],
        altsDisplay: [token],
        ar: [arabicCore(token)],
      });
      i += 1;
    } else {
      ignored.push(labelOf(token));
      i += 1;
    }
  }

  // 3. Doublons de groupes (même mot demandé deux fois).
  const seen = new Set();
  const unique = groups.filter((g) => {
    const key = `${g.kind}:${g.alts.join('/')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { groups: unique, ignored, articleRef: parsed.ref, codeHint };
}

/** Termes français (affichables) déduits d'une requête arabe : sert à expliquer la recherche à l'utilisateur. */
export function frenchTerms(analysis) {
  return analysis.groups
    .filter((g) => g.kind === 'glossary')
    .flatMap((g) => g.altsDisplay);
}
