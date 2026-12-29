// `node --test tools/convert.test.mjs` : conversion du jeu de données de la collecte vers public/data/articles.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertRecord, convertText, mergeArabic, normalizeNum } from './convert-articles.mjs';
import { compareArticleNum, normalizeArticles, slugify } from '../src/data/legalSearch.js';

const rec = {
  id: 'CT-14-ter', code: 'CT', code_name: 'Code du travail', article: '14-ter', article_num: 14,
  livre: 'LIVRE PREMIER FORMATION DES RAPPORTS DE TRAVAIL', titre: '', chapitre: 'Chapitre II  Les obligations',
  section: 'Section 1', sous_section: '', statut: 'en vigueur', texte: '  Le contrat de travail…  ', langue: 'fr',
  edition_date: '2023-04-04',
};

test('un enregistrement devient un article du frontend', () => {
  const a = convertRecord(rec);
  assert.deepEqual(a, {
    id: 'CT-14-ter', code: 'Code du travail', livre: 'LIVRE PREMIER FORMATION DES RAPPORTS DE TRAVAIL', titre: '',
    chapitre: 'Chapitre II Les obligations — Section 1', article_num: '14-ter',
    texte_fr: 'Le contrat de travail…', texte_ar: '', statut: 'en_vigueur',
  });
});

test('le numéro imprimé est gardé (14-ter), pas sa partie numérique', () => {
  assert.equal(convertRecord(rec).article_num, '14-ter');
  assert.equal(convertRecord({ ...rec, article: undefined }).article_num, '14');
});

test('texte arabe, statut abrogé, enregistrement vide', () => {
  const ar = convertRecord({ ...rec, langue: 'ar', texte: 'نص' });
  assert.equal(ar.texte_ar, 'نص');
  assert.equal(ar.texte_fr, '');
  assert.equal(convertRecord({ ...rec, statut: 'abrogé' }).statut, 'abroge');
  assert.equal(convertRecord({ ...rec, statut: 'Abrogés' }).statut, 'abroge');
  assert.equal(convertRecord({ ...rec, texte: '  ' }), null);
  assert.equal(convertRecord({ ...rec, code: '', code_name: '' }), null);
  assert.equal(convertRecord(null), null);
});

test('lecture d\'un .jsonl (BOM, lignes vides) ou d\'un tableau JSON', () => {
  const line = JSON.stringify(rec);
  const jsonl = `\uFEFF${line}\n\n${JSON.stringify({ ...rec, id: 'CT-15', article: '15' })}\n${JSON.stringify({ ...rec, texte: '' })}\n`;
  const { articles, skipped } = convertText(jsonl);
  assert.equal(articles.length, 2);
  assert.equal(skipped, 1);
  assert.equal(convertText(`[${line}]`).articles.length, 1);
});

test('le résultat est accepté par les pages Recherche et Codes', () => {
  const { articles } = convertText(JSON.stringify([rec, { ...rec, id: 'CT-15', article: '15' }]));
  const normalized = normalizeArticles(articles);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].slug, slugify('Code du travail'));
  assert.equal(normalized[0].statut, 'en_vigueur');
  assert.equal(normalized[0].exemple, false);
  assert.equal(normalized[0].id, 'CT-14-ter');
});

test('ordre légal des numéros : 14, 14-bis, 14-ter, 14-quater, 14-quinquies, 15 ; 6, 6-2, 6-10', () => {
  const sorted = (list) => [...list].sort(compareArticleNum);
  assert.deepEqual(sorted(['15', '14-quater', '14-ter', '14', '14-quinter', '14-bis']), ['14', '14-bis', '14-ter', '14-quater', '14-quinter', '15']);
  assert.deepEqual(sorted(['6-10', '6-2', '7', '6', '6-3']), ['6', '6-2', '6-3', '6-10', '7']);
  assert.deepEqual(sorted(['10 bis', '9', '10', '11']), ['9', '10', '10 bis', '11']);
  assert.deepEqual(sorted(['3', '2', '10', '1']), ['1', '2', '3', '10']);
  assert.deepEqual(sorted(['12', 'préliminaire', '2']).slice(0, 2), ['2', '12']); // numéros inconnus : pas d'exception
});

test('fusion arabe : même numéro, texte périmé écarté, code arabe seul ajouté, suffixes unifiés', () => {
  const { articles } = convertText(JSON.stringify([rec, { ...rec, id: 'CT-14-quinter', article: '14-quinter' }, { ...rec, id: 'CT-15', article: '15' }]));
  const ar = (over) => ({ code_name: 'Code du travail', article: '14-ter', langue: 'ar', texte: 'نص', statut: 'en vigueur', a_jour: true, livre: 'الكتاب الأول', ...over });
  const { articles: out, stats } = mergeArabic(articles, [
    ar(), ar({ article: '14-quinquies', texte: 'خامسا' }), ar({ article: '15', a_jour: false }), ar({ code_name: 'Code pénal', article: '258', texte: 'سرقة' }),
  ]);
  assert.deepEqual(stats, { merged: 2, added: 1, outdated: 1 });
  assert.equal(out.find((a) => a.article_num === '14-ter').texte_ar, 'نص');
  assert.equal(out.find((a) => a.article_num === '14-quinquies').texte_ar, 'خامسا');
  assert.equal(out.find((a) => a.article_num === '15').texte_ar, '');
  assert.equal(out.at(-1).code, 'Code pénal');
  assert.equal(out.at(-1).texte_fr, '');
  assert.equal(normalizeNum('410 quarter'), '410-quater');
});
