// `node --test tools/chat.test.mjs` : logique pure du chat (requête /ask, sources, erreurs, historique local).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  HISTORY_LIMIT, MAX_SOURCES, TURNS_SENT, askErrorKey, buildAskPayload, buildFeedback, buildHistory, formatAnswer, forumCategory,
  forumDraft, historyKey, linkCitations, loadConversations, normalizeAskResponse, plainAnswer, saveConversations, sourceLabels,
} from '../src/app/chat/askLogic.js';
import { isSafeHref, toSafeHtml } from '../src/app/chat/markdown.js';
import { CATEGORIES, validateQuestion } from '../src/app/forum/forumLogic.js';
import { slugify } from '../src/data/legalSearch.js';
import { CODES_INFO } from '../src/data/codesInfo.js';

const fakeStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
};

test('requête : question nettoyée, identifiant en texte', () => {
  assert.deepEqual(buildAskPayload({ question: '  À quel âge se marier ?  ', conversationId: 'abc' }), {
    question: 'À quel âge se marier ?', conversation_id: 'abc', history: [],
  });
  assert.deepEqual(buildAskPayload({}), { question: '', conversation_id: '', history: [] });
});

test('réponse : forme simple et forme { metadata } toutes deux acceptées', () => {
  const r = normalizeAskResponse({
    answer: '  Dix-huit ans.  ',
    lang: 'ar',
    mode: 'redige',
    sources: [
      { code: 'CSP', article: 5, type: 'article' },
      { metadata: { code: 'CSP', article: '3', type: 'faq' } },
      { article: '9' }, // sans code : ignorée
    ],
  });
  assert.equal(r.answer, 'Dix-huit ans.');
  assert.equal(r.lang, 'ar');
  assert.equal(r.written, true);
  assert.deepEqual(r.sources, [
    { code: 'CSP', article: '5', type: 'article' },
    { code: 'CSP', article: '3', type: 'faq' },
  ]);
  assert.deepEqual(normalizeAskResponse(null), { answer: '', sources: [], lang: 'fr', written: false });
  assert.deepEqual(normalizeAskResponse({ answer: 42, sources: 'x' }), { answer: '', sources: [], lang: 'fr', written: false });
});

test('sources : doublons retirés, FAQ signalée, maximum respecté', () => {
  const s = [
    { code: 'CSP', article: '5', type: 'article' },
    { code: 'CSP', article: '5', type: 'article' },
    { code: 'CSP', article: '3', type: 'faq' },
    { code: 'COC', article: '', type: 'article' },
  ];
  assert.deepEqual(sourceLabels(s, { articleAbbr: 'art.', faqDraft: 'FAQ non validée' }), [
    '[Code du statut personnel, art. 5](/codes/code-du-statut-personnel?q=article%205)',
    'Code du statut personnel, art. 3 (FAQ non validée)',
    'Code des obligations et des contrats',
  ]);
  const many = Array.from({ length: 12 }, (_, i) => ({ code: 'CT', article: String(i), type: 'article' }));
  assert.equal(sourceLabels(many).length, MAX_SOURCES);
});

test('message : réponse + liste des sources, repli si réponse vide, balises neutralisées', () => {
  const labels = { sourcesTitle: 'Sources', noAnswer: 'Aucune réponse.', articleAbbr: 'art.', faqDraft: 'FAQ' };
  const text = formatAnswer({ answer: 'Dix-huit ans.', sources: [{ code: 'CSP', article: '5', type: 'article' }] }, labels);
  assert.equal(
    text,
    'Dix-huit ans.\n\n**Sources :**\n- [Code du statut personnel, art. 5](/codes/code-du-statut-personnel?q=article%205)',
  );
  assert.equal(formatAnswer({ answer: '', sources: [] }, labels), 'Aucune réponse.');
  assert.equal(formatAnswer({ answer: 'Ok', sources: [] }, labels), 'Ok');
  assert.ok(formatAnswer({ answer: 'Ok', sources: [{ code: '<img src=x>', article: '1' }] }, labels).includes('&lt;img src=x&gt;'));
});

test('réponse rédigée : les articles cités deviennent des liens, avec un rappel à la fin', () => {
  const labels = { sourcesTitle: 'Sources', articleAbbr: 'art.', written: 'Vérifiez.' };
  const result = normalizeAskResponse({
    answer: 'Il faut avoir 18 ans [Code du statut personnel, art. 5]. Sinon, il faut le juge [Code du statut personnel, art. 5].',
    mode: 'redige', sources: [{ code: 'CSP', article: '5' }],
  });
  const text = formatAnswer(result, labels);
  const link = '[Code du statut personnel, art. 5](/codes/code-du-statut-personnel?q=article%205)';
  assert.equal(text.split(link).length - 1, 3); // deux fois dans le texte, une fois dans les sources
  assert.ok(text.endsWith('_Vérifiez._'));
  // sans rédaction : ni lien ajouté, ni rappel
  assert.ok(!formatAnswer({ ...result, written: false }, labels).includes('Vérifiez'));
  // article arabe à suffixe : le service et le site l'écrivent de la même façon
  const ar = sourceLabels([{ code: 'CT', article: '14-ter' }], { articleAbbr: 'الفصل', lang: 'ar' });
  assert.match(linkCitations('نص [مجلة الشغل، الفصل 14 ثالثا].', ar), /\]\(\/codes\//);
  const fr = sourceLabels([{ code: 'CT', article: '14-ter' }], { articleAbbr: 'art.' });
  assert.match(linkCitations('Texte [Code du travail, art. 14-ter].', fr), /\]\(\/codes\//);
  assert.equal(linkCitations('[Code du travail, art. 14-ter](/x)', fr), '[Code du travail, art. 14-ter](/x)');
});

test('message affiché : aucun code, aucune image, aucun lien dangereux', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//pirate.example', 'JAVASCRIPT:x', '']) assert.equal(isSafeHref(bad), false, bad);
  for (const good of ['/forum', '/codes/x?q=1', 'https://exemple.tn']) assert.equal(isSafeHref(good), true, good);
  const html = toSafeHtml('[clic](javascript:alert(1)) ![x](https://pirate.example/p.png) <img src=x onerror=alert(1)> **gras** [forum](/forum)');
  assert.doesNotMatch(html, /href="javascript|<img|onerror=alert\(1\)>/i);
  assert.match(html, /<strong>gras<\/strong>/);
  assert.match(html, /<a href="\/forum">forum<\/a>/);
});

test('les noms des codes sont les mêmes dans le service d’IA et dans le site', () => {
  const python = fs.readFileSync('../ia/src/prompt.py', 'utf8');
  const names = [...python.split('CODE_NAMES = {')[1].split('\n}')[0].matchAll(/"(\w+)": \("([^"]+)", "([^"]+)"\)/g)];
  assert.equal(names.length, 8);
  for (const [, code, fr, ar] of names) {
    assert.equal(sourceLabels([{ code, article: '1' }])[0].match(/\[(.+), art/)[1], fr);
    assert.equal(sourceLabels([{ code, article: '1' }], { lang: 'ar', articleAbbr: 'الفصل' })[0].match(/\[(.+)، /)[1], ar);
  }
});

test('conversation suivie : les deux derniers échanges, sans erreurs ni sources', () => {
  const user = (message) => ({ role: 'user', message });
  const bot = (message, answered = true) => ({ role: 'assistant', message, answered });
  const formatted = formatAnswer(
    { answer: 'Dix-huit ans [Code du statut personnel, art. 5].', sources: [{ code: 'CSP', article: '5' }], written: true },
    { sourcesTitle: 'Sources', articleAbbr: 'art.', written: 'Vérifiez.' },
  );
  assert.equal(plainAnswer(formatted), 'Dix-huit ans [Code du statut personnel, art. 5].');
  const messages = [user('Q1'), bot('R1'), user('Q2'), bot('Service injoignable', false), user('Q3'), bot(formatted), user('Q4'), bot('R4'), user('Et sinon ?')];
  assert.deepEqual(buildHistory(messages).map((x) => x.question), ['Q3', 'Q4']);
  assert.equal(buildHistory(messages)[0].answer, 'Dix-huit ans [Code du statut personnel, art. 5].');
  // question reposée : sa propre réponse n'est pas renvoyée
  assert.deepEqual(buildHistory([user('Q1'), bot('R1'), user('Q2'), bot('R2')]).map((x) => x.question), ['Q1']);
  assert.deepEqual(buildHistory([user('Q1')]), []);
  assert.deepEqual(buildHistory(undefined), []);
  // limites de l'API : deux échanges, 2 000 caractères
  const long = buildHistory([user('x'.repeat(5000)), bot('y'.repeat(9000)), user('Et ?')]);
  const dto = fs.readFileSync('../backend/9anoun_backend/DTO/ChatRequests.cs', 'utf8');
  assert.ok(long[0].question.length <= 2000 && long[0].answer.length <= 2000);
  assert.equal(TURNS_SENT, Number(dto.match(/MaxLength\((\d)\)\]\s+public List<ChatTurn>/)[1]));
  assert.match(fs.readFileSync('../ia/api.py', 'utf8'), new RegExp(`history: list\\[Turn\\] = Field\\(default=\\[\\], max_length=${TURNS_SENT}\\)`));
});

test('« Demander à un avocat » : formulaire du forum rempli et accepté', () => {
  const draft = forumDraft('  Mon employeur ne me paie pas depuis deux mois, que faire ?  ', forumCategory('salaire', [{ code: 'CT' }]));
  assert.deepEqual(validateQuestion(draft), {});
  assert.equal(draft.category, 'travail');
  const long = forumDraft(`${'mot '.repeat(80)}?`, 'civil');
  assert.ok(long.title.length <= 150 && long.title.endsWith('…'));
  assert.equal(forumCategory('Mon propriétaire garde la caution', [{ code: 'COC' }]), 'immobilier');
  assert.equal(forumCategory('question', []), 'autre');
  for (const code of ['CT', 'CSP', 'CP', 'CPP', 'CSC', 'CCOM', 'COC', 'CPCC']) {
    const category = forumCategory('question', [{ code }]);
    assert.ok(CATEGORIES.includes(category) && category !== 'autre', code);
  }
});

test('avis : jamais plus long que ce que l’API accepte', () => {
  const body = buildFeedback({ id: 'x', helpful: false, question: ' q '.repeat(2000), answer: 'r'.repeat(20000) });
  assert.ok(body.question.length <= 2000 && body.answer.length <= 6000);
  assert.equal(body.helpful, false);
});

test('erreurs : une clé de traduction par cause', () => {
  assert.equal(askErrorKey({ name: 'AbortError' }), 'chat.err.timeout');
  assert.equal(askErrorKey({ name: 'NetworkError' }), 'chat.err.network');
  assert.equal(askErrorKey(new Error('x')), 'chat.err.network');
  assert.equal(askErrorKey({ status: 401 }), 'chat.err.unauthorized');
  assert.equal(askErrorKey({ status: 403 }), 'chat.err.unauthorized');
  assert.equal(askErrorKey({ status: 429 }), 'chat.err.busy');
  assert.equal(askErrorKey({ status: 502 }), 'chat.err.network');
  assert.equal(askErrorKey({ status: 504 }), 'chat.err.timeout');
  assert.equal(askErrorKey({ status: 503 }), 'chat.err.busy');
  assert.equal(askErrorKey({ status: 422 }), 'chat.err.invalid');
  assert.equal(askErrorKey({ status: 500 }), 'chat.err.server');
});

test('historique local : un espace par utilisateur, contenu abîmé ignoré, taille limitée', () => {
  const st = fakeStorage();
  const conv = (id) => ({ id, messages: [{ id: 'm', role: 'user', message: 'Bonjour' }] });
  saveConversations(st, 'u1', [conv('a')]);
  saveConversations(st, 'u2', [conv('b')]);
  assert.deepEqual(loadConversations(st, 'u1').map((c) => c.id), ['a']);
  assert.deepEqual(loadConversations(st, 'u2').map((c) => c.id), ['b']);
  assert.deepEqual(loadConversations(st, 'u3'), []);
  assert.deepEqual(loadConversations(st, null), []);

  st.setItem(historyKey('u1'), '{pas du json');
  assert.deepEqual(loadConversations(st, 'u1'), []);
  st.setItem(historyKey('u1'), JSON.stringify([conv('ok'), { id: 5 }, { id: 'x', messages: [{ role: 'robot', message: 'a' }] }]));
  assert.deepEqual(loadConversations(st, 'u1').map((c) => c.id), ['ok']);

  saveConversations(st, 'u1', Array.from({ length: HISTORY_LIMIT + 10 }, (_, i) => conv(`c${i}`)));
  const kept = loadConversations(st, 'u1');
  assert.equal(kept.length, HISTORY_LIMIT);
  assert.equal(kept.at(-1).id, `c${HISTORY_LIMIT + 9}`); // on garde les plus récentes

  // stockage indisponible : aucune exception
  assert.doesNotThrow(() => saveConversations({ setItem() { throw new Error('quota'); } }, 'u1', [conv('a')]));
  assert.deepEqual(loadConversations(undefined, 'u1'), []);
});

test('chaque message d\'erreur et libellé du chat existe en français et en arabe', () => {
  const read = (lang) => JSON.parse(fs.readFileSync(`src/libs/i18n/locales/${lang}/translation.json`, 'utf8')).chat;
  const errors = [{ name: 'AbortError' }, {}, { status: 401 }, { status: 429 }, { status: 422 }, { status: 500 }].map(askErrorKey);
  for (const lang of ['fr', 'ar']) {
    const chat = read(lang);
    for (const key of errors) assert.ok(String(chat.err[key.split('.').pop()] ?? '').trim(), `${lang}: ${key}`);
    for (const k of ['thinking', 'sources', 'articleAbbr', 'faqDraft', 'noAnswer']) assert.ok(String(chat[k] ?? '').trim(), `${lang}: chat.${k}`);
  }
});

test('sources en arabe : nom du code en arabe, séparateur arabe, lien vers l’article exact', () => {
  const [label] = sourceLabels([{ code: 'CT', article: '14-ter', type: 'article' }], { articleAbbr: 'الفصل', lang: 'ar' });
  assert.equal(label, '[مجلة الشغل، الفصل 14 ثالثا](/codes/code-du-travail?q=article%2014-ter)');
});

test('sources : un sigle inconnu reste affiché tel quel, sans lien ; les liens pointent vers de vrais codes', () => {
  assert.deepEqual(sourceLabels([{ code: 'XYZ', article: '3', type: 'article' }]), ['XYZ, art. 3']);
  const articles = JSON.parse(fs.readFileSync('public/data/articles.json', 'utf8'));
  const slugs = new Set(articles.map((a) => slugify(a.code)));
  assert.equal(CODES_INFO.length, 8);
  CODES_INFO.forEach((info) => assert.ok(slugs.has(slugify(info.fr)), `${info.sigle} : « ${info.fr} » absent d’articles.json`));
});
