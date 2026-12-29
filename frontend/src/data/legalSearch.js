/**
 * Logique pure (sans React) pour les pages Recherche et Codes juridiques.
 *
 * Format d'un article (celui de la collecte de données, un article = une entrée JSON) :
 * {
 *   "code": "Code du travail", "livre": "Livre I", "titre": "Du contrat de travail",
 *   "chapitre": "", "article_num": "6",
 *   "texte_fr": "…", "texte_ar": "…",
 *   "statut": "en_vigueur" | "abroge",
 *   "section_ar": "الكتاب الأول — …", "note_fr": "Modifié par la loi n° …", "note_ar": "نقح بالقانون …"
 * }
 * texte_fr OU texte_ar peut être vide : texte absent, ou dépassé par une loi que cite l'autre langue.
 */

import { analyzeQuery, containsArabic, normalizeText } from './arabicSearch.js';

/** Minuscules, sans accents latins ni voyelles/tatweel arabes, alef et ya unifiés, apostrophes unifiées. */
export function normalize(value) {
  return normalizeText(value);
}

/** Identifiant d'URL d'un code : "Code du travail" -> "code-du-travail". */
export function slugify(value) {
  return (
    normalize(value)
      .replace(/[^a-z0-9؀-ۿ]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'code'
  );
}

/** "abrogé", "Abroge", "abrogated" -> "abroge" ; tout le reste -> "en_vigueur". */
export function normalizeStatut(value) {
  return normalize(value).startsWith('abrog') ? 'abroge' : 'en_vigueur';
}

/** Valide et complète les entrées du JSON. Accepte un tableau ou { articles: [...] }. */
export function normalizeArticles(raw) {
  const list = Array.isArray(raw) ? raw : raw?.articles;
  if (!Array.isArray(list)) {
    throw new Error(
      'Format invalide : le fichier doit contenir un tableau d’articles.',
    );
  }
  return list
    .filter((item) => item && (item.code || item.article_num))
    .map((item, index) => {
      const article = {
        id:
          item.id ??
          `${slugify(item.code)}-${item.article_num ?? index}-${index}`,
        code: String(item.code ?? 'Sans code'),
        livre: item.livre ?? '',
        titre: item.titre ?? '',
        chapitre: item.chapitre ?? '',
        article_num: String(item.article_num ?? ''),
        texte_fr: item.texte_fr ?? '',
        texte_ar: item.texte_ar ?? '',
        statut: normalizeStatut(item.statut),
        section_ar: item.section_ar ?? '',
        note_fr: item.note_fr ?? '',
        note_ar: item.note_ar ?? '',
        fr_incomplet: Boolean(item.fr_incomplet),
        fr_perime: Boolean(item.fr_perime),
        ar_perime: Boolean(item.ar_perime),
        modif: item.modif ?? null,
        source_url: item.source_url ?? '',
        exemple: Boolean(item.exemple),
      };
      article.slug = slugify(article.code);
      // Champs normalisés une seule fois (accents retirés) pour que la recherche reste rapide.
      article.fr_n = normalize(article.texte_fr);
      article.ar_n = normalize(article.texte_ar);
      article.head_n = normalize(
        [article.code, article.livre, article.titre, article.chapitre].join(
          ' ',
        ),
      );
      article.head_ar_n = normalize(article.section_ar);
      article.num_n = normalize(article.article_num).replace(/\s+/g, '-');
      return article;
    });
}

// Rang des suffixes latins d'un article : 14, 14-bis, 14-ter, 14-quater, 14-quinquies…
const SUFFIX_RANK = {
  bis: 2,
  ter: 3,
  quater: 4,
  quarter: 4,
  quinquies: 5,
  quinter: 5,
  sexies: 6,
  sexties: 6,
  septies: 7,
  octies: 8,
  nonies: 9,
  decies: 10,
};

/** "14-ter" -> [14, 3] ; "6-2" -> [6, 2] ; "10 bis" -> [10, 2] ; "5" -> [5, 0] ; non numérique -> null. */
function articleKey(value) {
  const m = /^(\d+)(?:\s*[-\s]\s*([a-zé]+|\d+))?$/i.exec(String(value).trim());
  if (!m) return null;
  const suffix = m[2];
  if (suffix === undefined) return [Number(m[1]), 0];
  const rank = /^\d+$/.test(suffix)
    ? Number(suffix)
    : SUFFIX_RANK[suffix.toLowerCase()];
  return rank === undefined ? null : [Number(m[1]), rank];
}

/** Ordre légal des numéros d'article : 2, 10, 10 bis, 10 ter, 10 quater, 11 (et 6, 6-2, 6-3). */
export function compareArticleNum(a, b) {
  const ka = articleKey(a);
  const kb = articleKey(b);
  if (ka && kb) return ka[0] - kb[0] || ka[1] - kb[1];
  const na = parseInt(a, 10);
  const nb = parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return String(a).localeCompare(String(b), 'fr', { numeric: true });
}

export function sortArticles(articles) {
  return [...articles].sort(
    (a, b) =>
      a.code.localeCompare(b.code, 'fr') ||
      compareArticleNum(a.article_num, b.article_num),
  );
}

/** Liste des codes avec leur nombre d'articles (et d'articles en vigueur). */
export function listCodes(articles) {
  const map = new Map();
  articles.forEach((article) => {
    const entry = map.get(article.slug) ?? {
      slug: article.slug,
      code: article.code,
      count: 0,
      enVigueur: 0,
      fr: 0,
      ar: 0,
    };
    entry.count += 1;
    if (article.statut === 'en_vigueur') entry.enVigueur += 1;
    if (article.texte_fr) entry.fr += 1;
    if (article.texte_ar) entry.ar += 1;
    map.set(article.slug, entry);
  });
  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code, 'fr'));
}

const REGEX_CACHE = new Map();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Début de mot : « licenci » trouve « licenciement », mais « gage » ne trouve pas « engagement ».
 * Un mot de 4 lettres ou moins doit être entier : « vol » trouve « vols », pas « volonté » ; « viol », pas « violence ».
 */
function wordStart(term) {
  if (!REGEX_CACHE.has(term)) {
    const end = /^[a-z]{1,4}$/.test(term) ? '(?:s|x|e|es)?(?![a-z0-9])' : '';
    REGEX_CACHE.set(
      term,
      new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}${end}`, 'g'),
    );
  }
  const regex = REGEX_CACHE.get(term);
  regex.lastIndex = 0;
  return regex;
}

function countMatches(text, term) {
  if (!text) return 0;
  const regex = wordStart(term);
  let count = 0;
  while (regex.exec(text) !== null) {
    count += 1;
    if (count >= 50) break;
  }
  return count;
}

const AR_LETTER = '\\u0621-\\u064a';
const AR_SUFFIX = '(?:ه|ها|هم|هما|هن|ا|ان|ين|ون|ات|ي|ته|تها|تهم)?';
const AR_REGEX_CACHE = new Map();

/** Mot arabe dans un texte normalisé : préfixes collés admis (و ف ب ل ك ال), suffixes limités pour les mots courts. */
function arabicPattern(term) {
  if (!AR_REGEX_CACHE.has(term)) {
    const word = (w, last) => {
      const body =
        w.endsWith('ه') && w.length > 3
          ? `${escapeRegExp(w.slice(0, -1))}[هت]`
          : escapeRegExp(w);
      if (!last) return `${body}${AR_SUFFIX}`;
      return w.length <= 3 ? `${body}${AR_SUFFIX}(?![${AR_LETTER}])` : body;
    };
    const words = term.split(' ');
    const body = words
      .map((w, i) => word(w, i === words.length - 1))
      .join('\\s+(?:و|ب|ل)?(?:ال|ل)?');
    AR_REGEX_CACHE.set(
      term,
      new RegExp(`(?:^|[^${AR_LETTER}])[وف]?[بلك]?(?:ال|ل)?${body}`, 'g'),
    );
  }
  const regex = AR_REGEX_CACHE.get(term);
  regex.lastIndex = 0;
  return regex;
}

function countArabic(text, terms) {
  let count = 0;
  if (!text) return 0;
  terms.forEach((term) => {
    const regex = arabicPattern(term);
    while (count < 50 && regex.exec(text) !== null) count += 1;
  });
  return count;
}

/** Un mot demandé dans un article : dans le texte de la langue de la question d'abord, sinon par le glossaire. */
function countGroup(article, group) {
  const arabicWord = group.kind !== 'literal';
  const french = () => {
    if (!article.fr_n || group.kind === 'arabic-literal') return 0;
    return group.alts.reduce(
      (sum, term) => sum + countMatches(article.fr_n, term),
      0,
    );
  };
  const arabic = () => countArabic(article.ar_n, group.ar);
  let tf;
  if (arabicWord) {
    tf = arabic();
    if (!tf) tf = article.ar_n ? 0.5 * Math.min(1, french()) : french(); // traduction seule : compte moins
  } else {
    tf = article.fr_n ? french() : arabic();
  }
  let inHead = 0;
  if (group.kind !== 'arabic-literal')
    group.alts.forEach((term) => {
      inHead += countMatches(article.head_n, term);
    });
  if (arabicWord || !article.fr_n)
    inHead += countArabic(article.head_ar_n, group.ar);
  return { tf, inHead };
}

const contextCache = new WeakMap();
function getContext(articles) {
  if (!contextCache.has(articles)) {
    const seen = new Map();
    let hasArabicText = false;
    articles.forEach((a) => {
      if (!seen.has(a.slug)) seen.set(a.slug, { slug: a.slug, code: a.code });
      if (a.texte_ar) hasArabicText = true;
    });
    contextCache.set(articles, { codes: [...seen.values()], hasArabicText });
  }
  return contextCache.get(articles);
}

/** Les articles contiennent-ils au moins un texte arabe ? (faux tant que la collecte est 100 % française) */
export function hasArabicText(articles) {
  return getContext(articles).hasArabicText;
}

function matchesArticleRef(article, ref) {
  if (article.num_n === ref.label) return 'exact';
  if (!ref.suffix && article.num_n.startsWith(`${ref.num}-`)) return 'family';
  return '';
}

/**
 * Recherche avec classement par pertinence.
 *  - Français : tous les mots saisis doivent apparaître, en début de mot (accents et majuscules ignorés).
 *  - Arabe : chaque mot est cherché dans le texte arabe officiel ; le glossaire ajoute les synonymes et permet
 *    de trouver les articles qui n'existent qu'en français. Un mot introuvable partout est signalé (meta.ignored).
 *  - Les articles disponibles en arabe seulement sont aussi trouvés par une question en français (glossaire inversé).
 *  - Numéro d'article : « article 14 ter » / « الفصل 14 ثالثا » -> l'article exact d'abord.
 *  - Nom d'un code (« مجلة الشغل », « code du travail ») : ses articles passent en premier.
 *  - rank=true : si rien ne contient tous les mots, on accepte qu'il en manque un ou plusieurs
 *    (meta.relaxed > 0) plutôt que d'afficher « aucun résultat ».
 * Renvoie { results, meta }.
 */
export function searchWithMeta(
  articles,
  { q = '', code = '', statut = '', rank = true } = {},
) {
  const context = getContext(articles);
  const analysis = analyzeQuery(q, {
    codes: context.codes,
    hasArabicText: context.hasArabicText,
  });
  const { articleRef, codeHint } = analysis;
  // Mot arabe inconnu du glossaire et absent de tous les textes arabes : inutile de l'exiger.
  const ignored = [...analysis.ignored];
  const groups = analysis.groups.filter((group) => {
    if (
      group.kind !== 'arabic-literal' ||
      articles.some((a) => countArabic(a.ar_n, group.ar) > 0)
    )
      return true;
    ignored.push(group.label);
    return false;
  });

  let pool = articles.filter(
    (a) => (!code || a.slug === code) && (!statut || a.statut === statut),
  );
  const meta = {
    groups,
    ignored,
    articleRef,
    codeHint,
    relaxed: 0,
    total: groups.length,
    hasArabicQuery: containsArabic(q),
    terms: [
      ...new Set(
        groups
          .filter((g) => g.kind !== 'arabic-literal')
          .flatMap((g) => g.alts),
      ),
    ],
    arTerms: [...new Set(groups.flatMap((g) => g.ar))],
  };

  // Seul le nom d'un code est saisi (« مجلة الشغل ») : on liste ce code.
  if (!groups.length && !articleRef && codeHint) {
    return {
      results: sortArticles(pool.filter((a) => a.slug === codeHint)),
      meta: { ...meta, empty: true },
    };
  }
  // Aucun critère exploitable : on liste tout, dans l'ordre des codes.
  if (!groups.length && !articleRef) {
    return { results: sortArticles(pool), meta: { ...meta, empty: true } };
  }

  // Numéro d'article : filtre dur (le nom d'un code cité dans la même requête restreint aussi).
  const refKind = new Map();
  if (articleRef) {
    pool = pool.filter((a) => {
      const kind = matchesArticleRef(a, articleRef);
      if (kind) refKind.set(a, kind);
      return Boolean(kind) && (!codeHint || a.slug === codeHint);
    });
  }

  const idf = [];
  const counts = groups.map((group, g) => {
    const row = pool.map((a) => countGroup(a, group));
    const df = row.filter((r) => r.tf > 0 || r.inHead > 0).length;
    idf[g] = Math.log(1 + pool.length / (1 + df));
    return row;
  });

  const scored = pool.map((article, i) => {
    let matched = 0;
    let score = 0;
    groups.forEach((_, g) => {
      const { tf, inHead } = counts[g][i];
      if (tf > 0 || inHead > 0) {
        matched += 1;
        score +=
          idf[g] * (1 + 0.6 * Math.log(Math.max(tf, 1)) + (inHead ? 1.5 : 0));
      }
    });
    // À pertinence proche, l'article qui a un texte dans la langue de la question passe devant.
    if (!(meta.hasArabicQuery ? article.texte_ar : article.texte_fr))
      score *= 0.75;
    if (codeHint && article.slug === codeHint) score += 3;
    const kind = refKind.get(article);
    if (kind === 'exact') score += 100;
    else if (kind === 'family') score += 50;
    return { article, matched, score };
  });

  // Tous les mots d'abord ; à partir de 3 mots on tolère qu'il en manque un (question rédigée en phrase).
  const total = groups.length;
  const exact = scored.filter((item) => item.matched >= total);
  let need = rank ? total - Math.floor(total / 3) : total;
  let kept = scored.filter((item) => item.matched >= need);
  if (rank) {
    const floor = Math.max(1, Math.ceil(total / 2));
    while (kept.length === 0 && need > floor) {
      need -= 1;
      kept = scored.filter((item) => item.matched >= need);
    }
  }
  meta.exactCount = exact.length;
  meta.relaxed = kept.length > exact.length ? total - need : 0;

  if (rank) {
    kept.sort(
      (x, y) =>
        y.matched - x.matched ||
        y.score - x.score ||
        x.article.code.localeCompare(y.article.code, 'fr') ||
        compareArticleNum(x.article.article_num, y.article.article_num),
    );
    return { results: kept.map((item) => item.article), meta };
  }
  return { results: sortArticles(kept.map((item) => item.article)), meta };
}

/**
 * Même recherche, sans classement : résultats dans l'ordre du code, tous les mots exigés.
 * (utilisée par le filtre « dans ce code » ; reste compatible avec l'ancienne signature)
 */
export function searchArticles(articles, options = {}) {
  return searchWithMeta(articles, { ...options, rank: false }).results;
}

// ───────────────────────── Surlignage et extrait ─────────────────────────

const ACCENT_CLASS = {
  a: 'aàâäáã',
  e: 'eéèêë',
  i: 'iîïíì',
  o: 'oôöóòõ',
  u: 'uùûüú',
  c: 'cç',
  y: 'yÿý',
  n: 'nñ',
};

function termPattern(term) {
  return [...term]
    .map((ch) => {
      if (ch === ' ') return '\\s+';
      if (ch === "'") return "['’‘`´]";
      if (ACCENT_CLASS[ch]) return `[${ACCENT_CLASS[ch]}]`;
      return escapeRegExp(ch);
    })
    .join('');
}

function highlightRegex(terms) {
  const clean = [...new Set(terms.filter((t) => t && t.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  if (!clean.length) return null;
  const pattern = (t) =>
    /^[a-z]{1,4}$/.test(t)
      ? `${termPattern(t)}(?:s|x|e|es)?(?!\\p{L})`
      : `${termPattern(t)}\\p{L}*`;
  return new RegExp(
    `(^|[^\\p{L}\\p{N}])(${clean.map(pattern).join('|')})`,
    'giu',
  );
}

const AR_CLASS = { ا: 'اأإآٱ', ي: 'يىئ', و: 'وؤ', ه: 'هة' };
const AR_MARKS = '[\\u064b-\\u0655\\u0670\\u0640]*';

/** Même mot que arabicPattern, mais dans le texte affiché (voyelles, hamza et ta marbuta conservés). */
function arabicHighlightRegex(terms) {
  const clean = [...new Set(terms.filter((t) => t && t.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  if (!clean.length) return null;
  const letter = (ch) =>
    `${AR_CLASS[ch] ? `[${AR_CLASS[ch]}]` : escapeRegExp(ch)}${AR_MARKS}`;
  const word = (w) =>
    [...w]
      .map((ch, i) =>
        ch === 'ه' && i === w.length - 1 && w.length > 3
          ? `[هةت]${AR_MARKS}`
          : letter(ch),
      )
      .join('');
  const suffix = `(?:[هاينوتم]${AR_MARKS}){0,3}(?![${AR_LETTER}])`;
  const body = clean
    .map((t) => {
      const words = t.split(' ');
      return (
        words.map(word).join('[\\u0621-\\u0655]{0,3}\\s+(?:و|ب|ل)?(?:ال|ل)?') +
        (words[words.length - 1].length <= 3
          ? suffix
          : `[${AR_LETTER}\\u064b-\\u0655]*`)
      );
    })
    .join('|');
  return new RegExp(
    `(^|[^${AR_LETTER}\\u064b-\\u0655])((?:[وف]${AR_MARKS})?(?:[بلك]${AR_MARKS})?(?:ال|ل)?(?:${body}))`,
    'gu',
  );
}

const regexFor = (text, terms) =>
  containsArabic(text)
    ? arabicHighlightRegex(terms.filter(containsArabic))
    : highlightRegex(terms.filter((t) => !containsArabic(t)));

/** Découpe un texte en morceaux { text, mark } ; mark = true pour les mots qui commencent par un terme cherché. */
export function splitHighlight(text, terms) {
  const source = String(text ?? '');
  const regex = regexFor(source, terms);
  if (!regex) return [{ text: source, mark: false }];
  const parts = [];
  let last = 0;
  let match = regex.exec(source);
  while (match !== null) {
    const start = match.index + match[1].length;
    if (start > last)
      parts.push({ text: source.slice(last, start), mark: false });
    parts.push({ text: match[2], mark: true });
    last = start + match[2].length;
    if (match[0].length === 0) regex.lastIndex += 1;
    match = regex.exec(source);
  }
  if (last < source.length)
    parts.push({ text: source.slice(last), mark: false });
  return parts;
}

/** Court extrait (≈ max caractères) centré sur la première occurrence d'un terme ; null si le texte est court. */
export function excerptAround(text, terms, max = 420) {
  const source = String(text ?? '');
  if (source.length <= max) return null;
  const regex = regexFor(source, terms);
  const found = regex ? regex.exec(source) : null;
  const at = found ? found.index + found[1].length : 0;
  let start = Math.max(0, at - Math.floor(max / 4));
  if (start > 0) {
    const space = source.indexOf(' ', start);
    if (space !== -1 && space - start < 30) start = space + 1;
  }
  let end = Math.min(source.length, start + max);
  const space = source.lastIndexOf(' ', end);
  if (end < source.length && space > start + max / 2) end = space;
  return `${start > 0 ? '… ' : ''}${source.slice(start, end).trim()}${end < source.length ? ' …' : ''}`;
}

/** Livre › titre › chapitre. "fr" ou "ar" : cette langue seulement ("" si le titre n'existe pas) ; "both" : français, sinon arabe. */
export function hierarchyLabel(article, lang = 'fr', separator = ' — ') {
  const fr = [article.livre, article.titre, article.chapitre]
    .filter(Boolean)
    .join(separator);
  const ar = article.section_ar.split(' — ').filter(Boolean).join(separator);
  if (lang === 'both') return fr || ar;
  return lang === 'ar' ? ar : fr;
}

/** Regroupe des articles triés par "Livre — Titre" en conservant l'ordre. Un article sans titre suit le précédent. */
export function groupByHierarchy(articles, lang = 'fr') {
  const groups = [];
  const index = new Map();
  let current = null;
  sortArticles(articles).forEach((article) => {
    const label = hierarchyLabel(article, lang);
    if (label || !current) {
      current = index.get(label);
      if (!current) {
        current = { label, articles: [] };
        index.set(label, current);
        groups.push(current);
      }
    }
    current.articles.push(article);
  });
  return groups;
}
