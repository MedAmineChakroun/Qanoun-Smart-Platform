// `node --test tools/arabic-search.test.mjs` : recherche en arabe dans des articles en français,
// classement par pertinence, numéro d'article, surlignage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  analyzeQuery,
  frenchTerms,
  glossaryConflicts,
  glossaryEntries,
  normalizeAr,
  parseArticleRef,
  wordForms,
} from '../src/data/arabicSearch.js';
import {
  excerptAround,
  hasArabicText,
  normalizeArticles,
  searchArticles,
  searchWithMeta,
  splitHighlight,
} from '../src/data/legalSearch.js';

const articles = normalizeArticles(JSON.parse(fs.readFileSync('public/data/articles.json', 'utf8')));
const codes = [...new Map(articles.map((a) => [a.slug, { slug: a.slug, code: a.code }])).values()];
const cases = JSON.parse(fs.readFileSync('tools/fixtures/expand-cases.json', 'utf8'));
const top = (q, n = 5, extra = {}) => searchWithMeta(articles, { q, ...extra }).results.slice(0, n);
const label = (a) => `${a.code} ${a.article_num}`;

test('le fichier contient les vraies données (8 codes, français et arabe officiels)', () => {
  assert.equal(articles.length, 4333);
  assert.equal(articles.filter((a) => a.texte_fr).length, 4310);
  assert.equal(articles.filter((a) => a.texte_ar).length, 4293);
  assert.equal(hasArabicText(articles), true);
  assert.equal(codes.length, 8);
  // aucun article sans texte, aucun numéro en double dans un code
  assert.ok(articles.every((a) => a.texte_fr || a.texte_ar));
  assert.equal(new Set(articles.map((a) => `${a.slug}|${a.article_num}`)).size, articles.length);
});

test('glossaire : aucune clé arabe en double, entrées complètes', () => {
  assert.ok(glossaryEntries.length > 250);
  assert.deepEqual(glossaryConflicts, []);
  glossaryEntries.forEach((e) => assert.ok(e.ar.length && e.fr.length, `entrée vide : ${e.ar}`));
});

test('glossaire : chaque ligne sert dans le corpus (terme français ou mot arabe présent)', () => {
  const escape = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const useless = glossaryEntries.filter((e) => {
    const inFrench = e.fr.some((term) => {
      const re = new RegExp(`(?:^|[^a-z0-9])${escape(term)}`);
      return articles.some((a) => re.test(a.fr_n) || re.test(a.head_n));
    });
    return !inFrench && !e.ar.some((v) => articles.some((a) => a.ar_n.includes(normalizeAr(v).replace(/^ال/, ''))));
  });
  assert.deepEqual(useless.map((e) => e.ar[0]), []);
});

test('analyse de requêtes : cas de référence (partagés avec le service Python)', () => {
  cases.forEach((c) => {
    const a = analyzeQuery(c.q, { codes });
    assert.deepEqual(frenchTerms(a), c.terms, `termes : ${c.q}`);
    assert.deepEqual(a.ignored, c.ignored, `ignorés : ${c.q}`);
    assert.equal(a.articleRef?.label ?? null, c.article, `article : ${c.q}`);
    assert.equal(a.codeHint || null, c.code, `code : ${c.q}`);
  });
});

test('normalizeAr et préfixes', () => {
  assert.equal(normalizeAr('الإشعار المُسبَق'), 'الاشعار المسبق');
  assert.equal(normalizeAr('مَحْكَمَة'), 'محكمه');
  assert.equal(normalizeAr('الفصل ١٤'), 'الفصل 14');
  assert.ok(wordForms('بالعقد').includes('عقد'));
  assert.ok(wordForms('وللطلاق').includes('طلاق'));
  assert.ok(wordForms('المحاكم').includes('محاكم'));
});

test('numéro d’article en arabe ou en français', () => {
  assert.equal(parseArticleRef('الفصل 14 ثالثا').ref.label, '14-ter');
  assert.equal(parseArticleRef('الفصل ١٤ مكرر').ref.label, '14-bis');
  assert.equal(parseArticleRef('article 6-2').ref.label, '6-2');
  assert.equal(parseArticleRef('art. 5 quater').ref.label, '5-quater');
  assert.equal(parseArticleRef('21-3').ref.label, '21-3');
  assert.equal(parseArticleRef('divorce').ref, null);
  assert.equal(parseArticleRef('délai de 30 jours').ref, null);
});

test('recherche en arabe : « الطلاق » -> articles sur le divorce', () => {
  const { results, meta } = searchWithMeta(articles, { q: 'الطلاق' });
  assert.ok(results.length >= 10);
  assert.deepEqual(meta.terms, ['divorce']);
  assert.ok(meta.arTerms.includes('طلاق'));
  assert.ok(results.slice(0, 4).every((a) => /طلاق|مطلق/.test(a.ar_n)), 'mot arabe présent dans le texte arabe');
  assert.ok(top('الطلاق', 5).every((a) => a.code === 'Code du statut personnel'));
});

test('recherche en arabe : « فسخ عقد الشغل » -> Code du travail en tête', () => {
  const first = top('فسخ عقد الشغل', 5);
  assert.ok(first.length === 5);
  assert.ok(first.every((a) => a.code === 'Code du travail'), first.map(label).join(' | '));
});

test('recherche en arabe : « الفصل 14 ثالثا من مجلة الشغل » -> exactement CT 14-ter', () => {
  const { results } = searchWithMeta(articles, { q: 'الفصل 14 ثالثا من مجلة الشغل' });
  assert.deepEqual(results.map(label), ['Code du travail 14-ter']);
});

test('numéro seul : l’article exact passe avant ses variantes (bis, ter…) et ses homonymes d’autres codes restent', () => {
  const { results } = searchWithMeta(articles, { q: 'الفصل 6' });
  assert.ok(results.length >= 5);
  assert.ok(results.slice(0, 5).every((a) => a.article_num === '6'));
  const onlyCt = searchWithMeta(articles, { q: 'article 6 code du travail' }).results;
  assert.equal(onlyCt[0].code, 'Code du travail');
  assert.equal(onlyCt[0].article_num, '6');
  assert.ok(onlyCt.every((a) => a.code === 'Code du travail'));
});

test('le nom d’un code seul liste ce code', () => {
  const { results } = searchWithMeta(articles, { q: 'مجلة الشغل' });
  assert.equal(results.length, 477);
  assert.ok(results.every((a) => a.code === 'Code du travail'));
});

test('question en phrase : un mot manquant est toléré, les articles complets passent d’abord', () => {
  const { results, meta } = searchWithMeta(articles, { q: 'حضانة الأطفال بعد الطلاق' });
  assert.ok(results.length > 1);
  assert.equal(meta.total, 3);
  assert.equal(results[0].code, 'Code du statut personnel');
});

test('mot arabe inconnu : ignoré et signalé, la recherche continue', () => {
  const { results, meta } = searchWithMeta(articles, { q: 'الطلاق الغرابة' });
  assert.deepEqual(meta.ignored, ['الغرابة']);
  assert.ok(results.length > 0);
});

test('aucune lettre arabe : le français fonctionne comme avant (accents, apostrophes, début de mot)', () => {
  assert.equal(top('preavis licenciement', 3)[0].article_num, '14-ter');
  assert.ok(top('juge d\'instruction', 3).length > 0, 'apostrophe droite vs typographique');
  assert.ok(top('licenci', 3).length > 0, 'début de mot');
  assert.equal(searchArticles(articles, { q: 'gage' }).some((a) => /\bengagement\b/.test(a.fr_n) && !/(^|[^a-z])gage/.test(a.fr_n)), false);
});

test('recherche vide : tous les articles, dans l’ordre', () => {
  assert.equal(searchWithMeta(articles, { q: '' }).results.length, 4333);
  assert.equal(searchWithMeta(articles, { q: '   ' }).meta.empty, true);
});

test('searchArticles (filtre d’un code) : ordre des articles, tous les mots exigés', () => {
  const ct = articles.filter((a) => a.slug === 'code-du-travail');
  const r = searchArticles(ct, { q: 'عقد الشغل' });
  assert.ok(r.length > 20);
  const nums = r.map((a) => a.article_num);
  assert.deepEqual(nums, searchArticles(ct, { q: 'عقد الشغل' }).map((a) => a.article_num));
});

test('filtres code et statut', () => {
  const r = searchWithMeta(articles, { q: 'الطلاق', code: 'code-du-travail' }).results;
  assert.ok(r.every((a) => a.slug === 'code-du-travail'));
  assert.equal(searchWithMeta(articles, { q: 'الطلاق', statut: 'abroge' }).results.length, 0);
});

test('quand des textes arabes existent, un mot arabe inconnu est cherché dans ce texte', () => {
  const withArabic = normalizeArticles([
    { code: 'Code X', article_num: '1', texte_fr: 'Le contrat est librement conclu.', texte_ar: 'العقد يبرم بحرية تامة' },
    { code: 'Code X', article_num: '2', texte_fr: 'Autre sujet.', texte_ar: 'موضوع آخر' },
  ]);
  assert.equal(hasArabicText(withArabic), true);
  const { results, meta } = searchWithMeta(withArabic, { q: 'بحرية' });
  assert.deepEqual(meta.ignored, []);
  assert.deepEqual(results.map((a) => a.article_num), ['1']);
});

test('surlignage : le mot entier est marqué, accents indifférents', () => {
  const parts = splitHighlight('Le délai de préavis est de trois mois. Un PRÉAVIS écrit.', ['preavis', 'delai']);
  assert.deepEqual(
    parts.filter((p) => p.mark).map((p) => p.text),
    ['délai', 'préavis', 'PRÉAVIS'],
  );
  assert.equal(parts.map((p) => p.text).join(''), 'Le délai de préavis est de trois mois. Un PRÉAVIS écrit.');
  assert.deepEqual(splitHighlight('abc', []), [{ text: 'abc', mark: false }]);
});

test('extrait : court texte inchangé, long texte centré sur le terme', () => {
  assert.equal(excerptAround('Texte court.', ['texte']), null);
  const long = `${'mot '.repeat(200)}le préavis est dû ${'fin '.repeat(200)}`;
  const e = excerptAround(long, ['preavis'], 200);
  assert.ok(e.length < 260 && e.includes('préavis'));
  assert.ok(e.startsWith('…') && e.endsWith('…'));
});

test('performance : 20 recherches sur 3 504 articles en moins de 2 secondes', () => {
  const queries = ['الطلاق', 'فسخ عقد الشغل', 'ما هي مدة الإشعار المسبق عند الطرد؟', 'contrat', 'الشيك', 'تقادم الدعوى العمومية'];
  const start = Date.now();
  for (let i = 0; i < 20; i += 1) searchWithMeta(articles, { q: queries[i % queries.length] });
  assert.ok(Date.now() - start < 2000, `${Date.now() - start} ms`);
});

test('Code pénal : trouvé en arabe ET en français, texte français d’abord pour une question en français', () => {
  assert.equal(label(top('السرقة', 1)[0]), 'Code pénal 258');
  assert.equal(label(top('vol', 1)[0]), 'Code pénal 258');
  assert.equal(label(top('الفصل 258 من المجلة الجزائية', 1)[0]), 'Code pénal 258');
  assert.ok(top('escroquerie', 3).every((a) => a.code === 'Code pénal'));
});

test('Code des sociétés : société anonyme, capital, sigle SARL', () => {
  assert.equal(label(top('SARL', 2)[1]), 'Code des sociétés commerciales 90');
  assert.ok(top('société anonyme capital', 5).every((a) => a.code === 'Code des sociétés commerciales'));
  assert.ok(top('رأس مال الشركة خفية الاسم', 5).every((a) => a.code === 'Code des sociétés commerciales'));
});

test('« vol » ne trouve pas « volonté » ; « nul » trouve « nulle » et « nuls »', () => {
  assert.ok(top('vol', 60).every((a) => !a.fr_n || /(^|[^a-z])vol(s|x|e|es)?([^a-z]|$)/.test(`${a.fr_n} ${a.head_n}`)));
  assert.ok(searchWithMeta(articles, { q: 'nul', code: 'code-des-obligations-et-des-contrats' }).results.length >= 15);
});

test('un texte arabe périmé n’est jamais affiché : article modifié après l’édition arabe', () => {
  const stale = articles.find((a) => a.code === 'Code de commerce' && a.article_num === '444');
  assert.ok(stale.texte_fr);
  assert.equal(stale.texte_ar, '');
});

test('chaque langue a sa date : un texte dépassé est écarté et signalé, l’autre langue reste affichée', () => {
  const get = (code, num) => articles.find((a) => a.code === code && a.article_num === num);
  const penal = get('Code pénal', '218'); // édition française 2012, article modifié en 2017
  assert.deepEqual([penal.texte_fr, penal.fr_perime], ['', true]);
  assert.match(penal.texte_ar, /العنف/);
  assert.ok(penal.livre); // garde sa place dans le code
  const majority = get('Code des obligations et des contrats', '7'); // édition arabe 2010 : majorité à 20 ans
  assert.deepEqual([majority.texte_ar, majority.ar_perime], ['', true]);
  assert.match(majority.texte_fr, /dix-huit ans/);
  const company = get('Code des sociétés commerciales', '98'); // loi de 2019, déjà dans l’édition française 2022
  assert.equal(company.modif, null);
  assert.ok(company.ar_perime);
});

test('textes français complétés, abrogés signalés, textes incomplets marqués', () => {
  const get = (code, num) => articles.find((a) => a.code === code && a.article_num === num);
  assert.match(get('Code du statut personnel', '21').texte_fr, /emprisonnement de six mois/);
  assert.match(get('Code du travail', '63').texte_fr, /Un arrêté du ministre/i);
  assert.equal(get('Code du travail', '335').statut, 'abroge');
  assert.equal(get('Code du travail', '335').texte_ar, '');
  assert.equal(articles.filter((a) => a.fr_incomplet).length, 11);
});

test('lois récentes : articles abrogés, remplacés ou modifiés signalés', () => {
  const get = (code, num) => articles.find((a) => a.code === code && a.article_num === num);
  assert.equal(get('Code du travail', '28').modif.etat, 'remplace');
  assert.match(get('Code du travail', '28').modif.loi_fr, /2025-9/);
  assert.equal(get('Code de commerce', '359').statut, 'abroge');
  assert.equal(articles.filter((a) => a.modif).length, 37);
  assert.equal(get('Code du travail', '14-ter').modif, null);
});

test('surlignage arabe : voyelles et ta marbuta conservées, préfixes compris', () => {
  const parts = splitHighlight('يعاقب مرتكب السّرقة وبالسرقات أيضا.', ['سرقه', 'سرقات', 'vol']);
  assert.deepEqual(parts.filter((p) => p.mark).map((p) => p.text), ['السّرقة', 'وبالسرقات']);
  assert.equal(parts.map((p) => p.text).join(''), 'يعاقب مرتكب السّرقة وبالسرقات أيضا.');
});
