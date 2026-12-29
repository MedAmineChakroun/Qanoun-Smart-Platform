// Convertit le jeu de données de la collecte vers les fichiers lus par les pages des codes.
//
//   node tools/convert-articles.mjs <dossier data/raw du service IA>
//   node tools/convert-articles.mjs ../ia/data/raw
//
// Lit  : articles_en_vigueur.jsonl (français), articles_fr_ajouts.jsonl (textes complétés, nouveaux codes),
//        titres_fr.json (titres absents du jeu de données), articles_ar.jsonl (arabe), corrections.json,
//        modifications.json (lois récentes), codes.json
// Écrit: public/data/articles.json et src/data/codesInfo.js (fiche de chaque code)
// À relancer après chaque mise à jour des textes (procédure A7).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** "abrogé", "Abrogés"… -> "abroge" ; tout le reste -> "en_vigueur". */
const toStatut = (value) => (/^abrog/i.test(clean(value).normalize('NFD').replace(/[̀-ͯ]/g, '')) ? 'abroge' : 'en_vigueur');

/** Numéro affiché, avec une seule orthographe des suffixes : « 14-quinter » -> « 14-quinquies ». */
export function normalizeNum(value) {
  return clean(value)
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/quinter/g, 'quinquies')
    .replace(/quarter/g, 'quater')
    .replace(/sexties/g, 'sexies');
}

const hierarchyAr = (rec) => [rec.livre, rec.titre, rec.chapitre, rec.section].map(clean).filter(Boolean).join(' — ');

/** Un enregistrement français de la collecte -> un article du frontend (null s'il n'a ni code ni texte). */
export function convertRecord(rec) {
  const texte = String(rec?.texte ?? '').trim();
  const code = clean(rec?.code_name) || clean(rec?.code);
  if (!code || !texte) return null;
  const arabic = clean(rec?.langue).toLowerCase() === 'ar';
  // chapitre + section + sous-section sont regroupés (le frontend n'a qu'un niveau « chapitre »)
  const chapitre = [rec.chapitre, rec.section, rec.sous_section].map(clean).filter(Boolean).join(' — ');
  const article = {
    id: clean(rec.id) || undefined,
    code,
    livre: arabic ? '' : clean(rec.livre),
    titre: arabic ? '' : clean(rec.titre),
    chapitre: arabic ? '' : chapitre,
    // `article` est le numéro tel qu'imprimé ("14-ter") ; `article_num` n'est que sa partie numérique
    article_num: normalizeNum(rec.article ?? rec.article_num),
    texte_fr: arabic ? '' : texte,
    texte_ar: arabic ? texte : '',
    statut: toStatut(rec.statut),
  };
  if (arabic) {
    article.section_ar = hierarchyAr(rec);
    if (clean(rec.note_modification)) article.note_ar = clean(rec.note_modification);
  } else {
    // Loi modificative citée par le code (« Modifié par la loi n° 2016-36 du 29 avril 2016 »).
    const note = clean(rec.note_modification).replace(/\(\*?$/, '').trim();
    if (note) article.note_fr = note;
    if (rec.fr_incomplet) article.fr_incomplet = true;
  }
  return article;
}

/** Texte d'un fichier .jsonl (une ligne = un article) ou d'un tableau JSON -> enregistrements. */
export function parseRecords(text) {
  const trimmed = text.replace(/^﻿/, '').trim();
  if (!trimmed) return [];
  return trimmed.startsWith('[')
    ? JSON.parse(trimmed)
    : trimmed.split(/\r?\n/).filter((line) => line.trim()).map((line) => JSON.parse(line));
}

export function convertText(text) {
  const articles = [];
  let skipped = 0;
  for (const rec of parseRecords(text)) {
    const article = convertRecord(rec);
    if (article) articles.push(article);
    else skipped += 1;
  }
  return { articles, skipped };
}

/**
 * Ajoute les textes arabes aux articles français (même code, même numéro).
 * Un texte arabe marqué « a_jour: false » (dépassé par une loi que cite l'édition française) n'est pas repris.
 * Un article sans texte français à jour est ajouté en arabe seulement.
 */
export function mergeArabic(articles, arabicRecords) {
  const key = (code, num) => `${code}|${num}`;
  const index = new Map(articles.map((a) => [key(a.code, a.article_num), a]));
  const stats = { merged: 0, added: 0, outdated: 0 };
  const out = [...articles];
  arabicRecords.forEach((rec) => {
    if (rec.a_jour === false) {
      stats.outdated += 1;
      const current = index.get(key(clean(rec.code_name), normalizeNum(rec.article)));
      if (current) current.ar_perime = true;
      return;
    }
    const ar = convertRecord({ ...rec, langue: 'ar' });
    if (!ar) return;
    ar.edition_ar = rec.edition_date;
    const fr = index.get(key(ar.code, ar.article_num));
    if (fr?.statut === 'abroge') {
      stats.outdated += 1; // abrogé d'après l'édition française, plus récente
    } else if (fr) {
      fr.texte_ar = ar.texte_ar;
      fr.section_ar = ar.section_ar;
      fr.edition_ar = ar.edition_ar;
      if (ar.note_ar) fr.note_ar = ar.note_ar;
      stats.merged += 1;
    } else {
      out.push(ar);
      stats.added += 1;
    }
  });
  return { articles: out, stats };
}

/** Lois postérieures aux éditions du jeu de données : « Code du travail|28 » -> { etat, loi_fr, loi_ar, url }. */
export function applyChanges(articles, laws, nameOf) {
  const byKey = new Map(articles.map((a) => [`${a.code}|${a.article_num}`, a]));
  let count = 0;
  for (const law of [...laws].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const info = { loi_fr: law.loi_fr, loi_ar: law.loi_ar, url: law.url };
    for (const [field, etat] of [['abroges', 'abroge'], ['remplaces', 'remplace'], ['partiels', 'partiel']]) {
      for (const num of law[field] ?? []) {
        const article = byKey.get(`${nameOf(law.code)}|${num}`);
        // une édition plus récente que la loi en tient déjà compte ; il suffit d'un texte affiché plus ancien
        const outdated = article && [[article.texte_fr, article.edition_fr], [article.texte_ar, article.edition_ar]]
          .some(([text, edition]) => text && (edition ?? '') < (law.date ?? '9999'));
        if (outdated) {
          article.modif = { etat, ...info };
          if (etat === 'abroge') article.statut = 'abroge';
          count += 1;
        }
      }
    }
  }
  return count;
}

const sortKey = (num) => {
  const [main, ...rest] = String(num).split('-');
  const order = ['bis', 'ter', 'quater', 'quinquies', 'sexies', 'septies', 'octies'];
  return [Number(main) || 0, ...rest.map((part) => Number(part) || order.indexOf(part) + 2)];
};
const compareNums = (a, b) => {
  const [x, y] = [sortKey(a), sortKey(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  }
  return 0;
};

/** Trie chaque code et donne aux articles en arabe seulement la place (livre, titre, chapitre) de leur voisin français. */
export function arrange(articles, headings = new Map()) {
  const codes = [...new Set(articles.map((a) => a.code))];
  return codes.flatMap((code) => {
    const list = articles.filter((a) => a.code === code).sort((a, b) => compareNums(a.article_num, b.article_num));
    let last = null;
    list.forEach((article) => {
      if (article.texte_fr) last = article;
      else {
        const place = headings.get(`${code}|${article.article_num}`) ?? last;
        if (place) Object.assign(article, { livre: place.livre, titre: place.titre, chapitre: place.chapitre });
      }
    });
    return list;
  });
}

/** codes.json -> module lu par le site (noms FR/AR, promulgation, dates des éditions officielles). */
export function codesModule(codes) {
  return `// Généré par tools/convert-articles.mjs à partir de data/raw/codes.json. Ne pas modifier à la main.\n`
    + `export const CODES_INFO = ${JSON.stringify(codes, null, 2)};\n`;
}

/** titres_fr.json : titres officiels des premiers articles, absents du jeu de données. N'écrase aucun titre existant. */
export function fillHeadings(records, headings) {
  const byCode = new Map(headings.map((h) => [h.code, h]));
  return records.map((rec) => {
    const h = byCode.get(clean(rec.code));
    const known = clean(rec.livre) || clean(rec.titre) || clean(rec.chapitre) || clean(rec.section);
    if (!h || known || !(Number.parseInt(rec.article, 10) <= h.jusqua)) return rec;
    return { ...rec, livre: h.livre ?? '', titre: h.titre ?? '', chapitre: h.chapitre ?? '' };
  });
}

function main() {
  const [rawDir] = process.argv.slice(2);
  const outDir = 'public/data';
  if (!rawDir || !fs.existsSync(rawDir) || !fs.statSync(rawDir).isDirectory()) {
    console.error('Usage : node tools/convert-articles.mjs <dossier data/raw>');
    process.exit(1);
  }
  const read = (name) => {
    const file = path.join(rawDir, name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  };
  const corrections = new Map(parseRecords(read('corrections.json')).map((c) => [c.id, c]));
  const additions = new Map(parseRecords(read('articles_fr_ajouts.jsonl')).map((rec) => [rec.id, rec]));
  const base = parseRecords(read('articles_en_vigueur.jsonl'));
  const known = new Set(base.map((rec) => rec.id));
  const records = [...base, ...[...additions.values()].filter((rec) => !known.has(rec.id))]
    .map((rec) => ({ ...rec, ...(additions.get(rec.id) ?? {}), ...(corrections.get(rec.id) ?? {}) }));
  // texte français dépassé (« a_jour: false ») : seule sa place dans le code est gardée
  const { articles: old } = convertText(JSON.stringify(records.filter((rec) => rec.a_jour === false)));
  const headings = new Map(old.map((a) => [`${a.code}|${a.article_num}`, a]));
  const usable = fillHeadings(records.filter((rec) => rec.a_jour !== false), parseRecords(read('titres_fr.json') || '[]'));
  const { articles: french, skipped } = convertText(JSON.stringify(usable));
  const editions = new Map(usable.map((rec) => [clean(rec.id), rec.edition_date]));
  french.forEach((article) => {
    article.edition_fr = editions.get(article.id);
  });
  const { articles: merged, stats } = mergeArabic(french, parseRecords(read('articles_ar.jsonl')));
  const articles = arrange(merged, headings);
  articles.forEach((article) => {
    if (!article.texte_fr && headings.has(`${article.code}|${article.article_num}`)) article.fr_perime = true;
  });
  const names = new Map(parseRecords(read('codes.json') || '[]').map((c) => [c.sigle, c.fr]));
  const changed = applyChanges(articles, parseRecords(read('modifications.json') || '[]'), (sigle) => names.get(sigle));
  articles.forEach((article) => {
    delete article.edition_fr;
    delete article.edition_ar;
  });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'articles.json'), JSON.stringify(articles));
  const codesText = read('codes.json');
  if (codesText) fs.writeFileSync('src/data/codesInfo.js', codesModule(JSON.parse(codesText)));
  console.log(`${articles.length} articles écrits (${skipped} ignorés) ; ${stats.merged} avec texte arabe ajouté, `
    + `${stats.added} en arabe seulement, ${stats.outdated} textes arabes dépassés, non affichés.`);
  console.log(`${changed} articles signalés : une loi plus récente les a abrogés, remplacés ou modifiés (modifications.json).`);
  for (const code of [...new Set(articles.map((a) => a.code))]) {
    const list = articles.filter((a) => a.code === code);
    console.log(`  - ${code} : ${list.length} (français ${list.filter((a) => a.texte_fr).length}, arabe ${list.filter((a) => a.texte_ar).length})`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
