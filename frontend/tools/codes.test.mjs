// `node --test tools/codes.test.mjs` : pages des codes, une seule langue à la fois.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fillHeadings } from './convert-articles.mjs';
import { groupByHierarchy, hierarchyLabel, normalizeArticles, searchArticles } from '../src/data/legalSearch.js';
import { articleLink } from '../src/app/chat/askLogic.js';

const articles = normalizeArticles(JSON.parse(fs.readFileSync('public/data/articles.json', 'utf8')));
const slugs = [...new Set(articles.map((a) => a.slug))];
const of = (slug) => articles.filter((a) => a.slug === slug);
const ARABIC = /[\u0600-\u06ff]/;

test('en français : aucun titre en arabe, dans les 8 codes', () => {
  assert.equal(slugs.length, 8);
  for (const slug of slugs)
    for (const group of groupByHierarchy(of(slug), 'fr')) assert.doesNotMatch(group.label, ARABIC, slug);
  for (const a of articles) {
    assert.doesNotMatch(hierarchyLabel(a, 'fr'), ARABIC, a.id);
    assert.doesNotMatch(a.texte_fr, ARABIC, a.id);
  }
});

test('en arabe : aucun titre en français, dans les 8 codes', () => {
  for (const a of articles) assert.doesNotMatch(hierarchyLabel(a, 'ar'), /[a-z]{4,}/i, a.id);
});

test('regroupement : aucun article perdu, ordre du code conservé', () => {
  for (const slug of slugs) {
    for (const lang of ['fr', 'ar', 'both']) {
      const groups = groupByHierarchy(of(slug), lang);
      assert.equal(groups.flatMap((g) => g.articles).length, of(slug).length, `${slug} ${lang}`);
      assert.ok(groups.slice(1).every((g) => g.label), `${slug} ${lang} : groupe sans titre au milieu`);
    }
  }
});

test('les premiers articles ont leur titre officiel en français', () => {
  const first = (slug) => groupByHierarchy(of(slug), 'fr')[0].label;
  assert.equal(first('code-de-commerce'), 'LIVRE PREMIER DU COMMERCE EN GENERAL — TITRE PREMIER DES COMMERÇANTS');
  assert.match(first('code-des-obligations-et-des-contrats'), /DES CAUSES DES OBLIGATIONS/);
});

test('titres ajoutés : jamais à la place d’un titre existant, ni après le dernier article prévu', () => {
  const headings = [{ code: 'CX', jusqua: 5, titre: 'TITRE A' }];
  const out = fillHeadings([
    { code: 'CX', article: '5-bis' }, { code: 'CX', article: '6' },
    { code: 'CX', article: '2', titre: 'TITRE B' }, { code: 'CY', article: '1' },
  ], headings);
  assert.deepEqual(out.map((r) => r.titre), ['TITRE A', undefined, 'TITRE B', undefined]);
});

test('une source du chat ouvre son code, filtré sur le bon article', () => {
  for (const [sigle, num] of [['CT', '14-bis'], ['CSP', '5'], ['CP', '218'], ['COC', '242']]) {
    const url = new URL(articleLink(sigle, num), 'http://site');
    const found = searchArticles(of(url.pathname.split('/').pop()), { q: url.searchParams.get('q') });
    assert.ok(found.some((a) => a.article_num === num), `${sigle} ${num}`);
    assert.ok(found.length <= 6, `${sigle} ${num} : ${found.length} articles`);
  }
});
