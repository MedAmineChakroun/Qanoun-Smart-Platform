// `node tools/export-glossary.mjs [fichier.json]` : exporte le glossaire arabe -> français en JSON.
// Le service d'Aymen (src/query_expand.py) lit ce fichier : une seule source de vérité pour le site et le chat.
import fs from 'node:fs';
import { AR_ARTICLE_SUFFIX, AR_STOPWORDS, CODE_ALIASES, GLOSSARY_LINES, SYNONYMES_FR } from '../src/data/glossaireArFr.js';
import { parseGlossary } from '../src/data/arabicSearch.js';

export function buildGlossaryJson() {
  return {
    version: 1,
    note: 'Généré par tools/export-glossary.mjs à partir de src/data/glossaireArFr.js. Ne pas modifier à la main.',
    entries: parseGlossary(GLOSSARY_LINES).map((e) => ({ ar: e.ar, fr: e.frDisplay })),
    stopwords: AR_STOPWORDS,
    codeAliases: CODE_ALIASES.map((c) => ({ ar: c.ar, fr: c.fr[0] })),
    articleSuffix: AR_ARTICLE_SUFFIX,
    synonymesFr: parseGlossary(SYNONYMES_FR).map((e) => ({ mots: e.ar, loi: e.frDisplay })),
  };
}

if (process.argv[1] && process.argv[1].endsWith('export-glossary.mjs')) {
  const out = process.argv[2] ?? 'glossaire_ar_fr.json';
  fs.writeFileSync(out, `${JSON.stringify(buildGlossaryJson(), null, 1)}\n`);
  console.log(`écrit : ${out}`);
}
