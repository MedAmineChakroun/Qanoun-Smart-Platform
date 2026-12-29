// `node --test tools/account.test.mjs` : espace personnel et administration (logique du site, accord avec l'API).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  daysLeft, favoriteArticles, newPasswordErrors, normalizeLawyerSpace, normalizeMyQuestion, normalizeProfile,
  parseSecretLink, passwordChangeErrors, questionStats,
} from '../src/app/account/accountLogic.js';
import {
  REPORT_REASONS, newsletterErrors, normalizeDashboard, normalizeReported, normalizeUser, reportedInTab, sendToError, toCsv, todoList,
} from '../src/app/admin/adminLogic.js';
import { extractErrors, localize } from '../src/app/auth/authLogic.js';
import { CATEGORIES, DELETED_AUTHOR } from '../src/app/forum/forumLogic.js';

const API = '../backend/9anoun_backend';
const cs = (file) => fs.readFileSync(`${API}/${file}`, 'utf8');
const strings = (text) => [...text.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);

test('le site et l’API utilisent les mêmes catégories, raisons et nom de compte supprimé', () => {
  const rules = cs('Services/ForumRules.cs');
  assert.deepEqual(strings(rules.match(/Categories =\s*\{([^}]*)\}/)[1]), CATEGORIES);
  assert.deepEqual(strings(rules.match(/ReportReasons =\s*\{([^}]*)\}/)[1]), REPORT_REASONS);
  assert.ok(cs('Services/AccountService.cs').includes(`"${DELETED_AUTHOR}"`));
});

test('chaque adresse écrite dans un e-mail existe dans le site', () => {
  const routes = ['pages/password/links.config.jsx', 'pages/lawyer/lawyer.config.jsx', 'pages/forum/forum.config.jsx']
    .map((file) => fs.readFileSync(`src/${file}`, 'utf8')).join('\n');
  const mails = cs('Services/EmailTemplates.cs');
  for (const path of ['/nouveau-mot-de-passe', '/mot-de-passe-oublie', '/lettre', '/avocat/verification']) {
    assert.ok(mails.includes(path), `${path} absent des e-mails`);
    assert.ok(routes.includes(`'${path}'`), `${path} absent du site`);
  }
  for (const key of ['email=', 'token=', 'confirmer=', 'desabonner=']) assert.ok(mails.includes(key), key);
});

test('le code des liens de la lettre est lu comme un texte (un Guid sans tirets est refusé par le JSON de .NET)', () => {
  assert.match(cs('DTO/ModerationRequests.cs'), /class NewsletterTokenRequest\s*\{[^}]*public string Token/);
});

test('lien reçu par e-mail : « + », « / » et « = » du jeton conservés', () => {
  const token = 'CfDJ8/x+y==';
  const hash = `#email=${encodeURIComponent('a+b@x.tn')}&token=${encodeURIComponent(token)}`;
  assert.deepEqual(parseSecretLink(hash), { email: 'a+b@x.tn', token });
  assert.deepEqual(parseSecretLink(''), {});
  assert.deepEqual(parseSecretLink('#token='), {});
});

test('profil : les droits inconnus sont refusés', () => {
  const empty = normalizeProfile(null);
  assert.equal(empty.canDelete, false);
  assert.equal(empty.canRename, false);
  assert.ok(Number.isNaN(empty.createdAt)); // compte créé avant l'enregistrement de la date
  assert.equal(normalizeProfile({ posts: 3, emailNotifications: true }).posts, 3);
});

test('mes questions : nouvelles réponses et message masqué', () => {
  const list = [
    { id: 1, category: 'famille', answersCount: 2, newAnswers: 1 },
    { id: 2, category: 'x', answersCount: 0, hidden: true, hiddenReason: 'Numéro de téléphone' },
  ].map(normalizeMyQuestion);
  assert.deepEqual(questionStats(list), { total: 2, answered: 1, newAnswers: 1 });
  assert.equal(list[1].hidden, true);
  assert.equal(list[1].category, 'autre');
});

test('espace de l’avocat : réponse vide de l’API, domaines inconnus écartés', () => {
  const space = normalizeLawyerSpace({ domains: ['famille', 'cuisine'], profile: { status: 'verified' } });
  assert.deepEqual(space.domains, ['famille']);
  assert.deepEqual([space.unanswered, space.answers], [[], []]);
  assert.equal(normalizeLawyerSpace(null).profile.status, 'pending');
  assert.equal(daysLeft(1000 + 86_400_000 * 2, 1000), 2);
  assert.equal(daysLeft(0, 1000), 0);
  assert.equal(daysLeft(Number.NaN), null);
});

test('mot de passe : règles et confirmation', () => {
  assert.deepEqual(newPasswordErrors({ password: 'Essai-2026', confirm: 'Essai-2026' }), {});
  assert.equal(newPasswordErrors({ password: 'Essai-2026', confirm: 'autre' }).confirm, 'auth.err.confirmMismatch');
  assert.deepEqual(Object.keys(passwordChangeErrors({ current: '', password: 'court', confirm: 'court' })), ['current', 'password']);
});

test('favoris : ordre de l’API, article disparu ignoré', () => {
  const articles = [{ id: 'CT-1' }, { id: 'CT-2' }];
  assert.deepEqual(favoriteArticles(articles, ['CT-2', 'XX-9', 'CT-1']).map((a) => a.id), ['CT-2', 'CT-1']);
});

test('favoris : tous les identifiants des articles sont acceptés par l’API', () => {
  const pattern = new RegExp(cs('Controllers/MeController.cs').match(/"(\^\[A-Z\][^"]+)"/)[1]);
  const data = JSON.parse(fs.readFileSync('public/data/articles.json', 'utf8'));
  const list = Array.isArray(data) ? data : data.articles;
  assert.ok(list.length > 4000);
  assert.deepEqual(list.filter((a) => !pattern.test(a.id)).map((a) => a.id), []);
});

test('tableau de bord : nombres sûrs, liste « à traiter » sans les zéros', () => {
  const empty = normalizeDashboard(null);
  assert.equal(empty.users.total, 0);
  assert.equal(empty.emailMode, 'aucun');
  assert.deepEqual(todoList(empty), []);
  const data = normalizeDashboard({ forum: { reports: 2 }, lawyers: { pending: 1, toRenew: 0 }, chat: { notHelpful: 3 }, emailMode: 'dossier' });
  assert.deepEqual(todoList(data).map((x) => [x.key, x.count]), [['reports', 2], ['pending', 1], ['chat', 3]]);
});

test('confidentialité : ce que dit la page est vrai dans le code', () => {
  const deletion = cs('Services/AccountService.cs');
  for (const table of ['FavoriteArticles', 'NewsletterSubscribers', 'UserPhotos', 'ChatFeedbacks', 'LawyerProfiles']) assert.match(deletion, new RegExp(`${table}\\.Where.*ExecuteDeleteAsync`), table);
  const reviews = cs('Controllers/AdminFeedbackController.cs');
  assert.doesNotMatch(reviews, /UserId|FullName|Email/); // l'administrateur ne voit pas qui a donné l'avis
  assert.match(cs('Controllers/ChatFeedbackController.cs'), /f\.Id == id && f\.UserId == UserId/); // on ne retire que son avis
  // aucune police, aucun script demandé à un autre site
  assert.doesNotMatch(fs.readFileSync('index.html', 'utf8'), /https?:\/\//);
  for (const file of fs.readdirSync('src/styles')) assert.doesNotMatch(fs.readFileSync(`src/styles/${file}`, 'utf8'), /url\(['"]?https?:/, file);
});

test('modération : les plus signalés d’abord, un message masqué change d’onglet', () => {
  const report = { reason: 'inconnue', reporterName: 'A', createdAt: '2026-12-20T10:00:00' };
  const items = [
    { kind: 'questions', id: 1, reports: [report], createdAt: '2026-12-01T00:00:00' },
    { kind: 'answers', id: 2, reports: [report, report], createdAt: '2026-12-02T00:00:00' },
    { kind: 'answers', id: 3, hidden: true, reports: [], createdAt: '2026-12-03T00:00:00' },
  ].map(normalizeReported);
  assert.deepEqual(reportedInTab(items, 'open').map((x) => x.id), ['2', '1']);
  assert.deepEqual(reportedInTab(items, 'hidden').map((x) => x.id), ['3']);
  assert.equal(items[0].reports[0].reason, 'autre');
});

test('utilisateurs : profil et suspension', () => {
  assert.equal(normalizeUser({ isAdmin: true, isLawyer: true }).role, 'Admin');
  assert.equal(normalizeUser({ isLawyer: true, answers: 4 }).role, 'Lawyer');
  assert.equal(normalizeUser({ questions: 2, answers: 1 }).posts, 3);
  assert.equal(normalizeUser({ suspendedAt: '2026-12-20T10:00:00' }).suspended, true);
});

test('lettre : objet et texte ; adresse de l’Ordre facultative', () => {
  assert.deepEqual(newsletterErrors({ subject: 'Nouveautés', body: 'x'.repeat(20) }), {});
  assert.deepEqual(Object.keys(newsletterErrors({ subject: 'abc', body: 'court' })), ['subject', 'body']);
  assert.equal(sendToError('  '), '');
  assert.equal(sendToError('pas une adresse'), 'auth.err.emailInvalid');
});

test('export CSV : guillemets doublés, formules de tableur neutralisées', () => {
  assert.equal(toCsv(['E-mail'], [['a"b@x.tn'], ['=1+1@x.tn']]), '\uFEFF"E-mail"\r\n"a""b@x.tn"\r\n"\'=1+1@x.tn"\r\n');
});

test('erreurs : compte bloqué, trop d’essais, clés « account » traduites', () => {
  assert.deepEqual(extractErrors(400, { errors: ['Account temporarily locked.'] }), ['auth.err.locked']);
  assert.deepEqual(extractErrors(429, null), ['auth.err.tooMany']);
  assert.equal(localize((key) => `<${key}>`, 'account.err.favorite'), '<account.err.favorite>');
});
