// Tableaux de bord et photo de profil : périodes, courbes, découpe, règles communes avec l'API.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PHOTO_SIDE, buckets, bucketLabel, byCategory, cropSquare, firstName, isPhotoId, peak, perDay, percent, series, smoothPath, sum, ticks, tunisDay,
} from '../src/app/board/boardLogic.js';
import { normalizeDashboard } from '../src/app/admin/adminLogic.js';
import { normalizeReceived } from '../src/app/account/accountLogic.js';
import { createSession, extractErrors } from '../src/app/auth/authLogic.js';
import { CATEGORIES } from '../src/app/forum/forumLogic.js';

const cs = (file) => fs.readFileSync(`../backend/9anoun_backend/${file}`, 'utf8');
const css = fs.readFileSync('src/styles/board.css', 'utf8');

test('périodes : 7 jours, 30 jours, 12 mois, même au changement d’année', () => {
  assert.deepEqual(buckets('2027-01-02', '7d'), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(buckets('2026-12-25', '30d')[0], '2026-11-26');
  const months = buckets('2027-03-31', '12m');
  assert.equal(months.length, 12);
  assert.equal(months[0], '2026-04');
  assert.equal(months.at(-1), '2027-03');
  assert.deepEqual(buckets('', '7d'), []);
});

test('l’API garde assez de jours pour les 12 mois affichés', () => {
  const days = Number(cs('Controllers/AdminController.cs').match(/ActivityDays = (\d+)/)[1]);
  // pire cas : le dernier jour d'un mois de 31 jours, année bissextile
  const worst = (Date.parse('2028-12-31') - Date.parse('2028-01-01')) / 86_400_000 + 1;
  assert.ok(days >= worst, `${days} jours gardés, ${worst} nécessaires`);
});

test('nombres par jour et par mois, jour compté en heure de Tunisie', () => {
  const day = { '2026-12-24': 2, '2026-12-25': 1, '2026-11-30': 4, '2020-01-01': 9 };
  assert.deepEqual(series(day, ['2026-12-24', '2026-12-25']), [2, 1]);
  assert.deepEqual(series(day, ['2026-11', '2026-12']), [4, 3]);
  assert.equal(sum(series(undefined, ['2026-12'])), 0);
  assert.equal(tunisDay(Date.parse('2026-12-24T23:30:00Z')), '2026-12-25');
  assert.deepEqual(perDay([Date.parse('2026-12-24T23:30:00Z'), Number.NaN]), { '2026-12-25': 1 });
});

test('questions par domaine : seulement la période, un domaine inconnu va dans « autre »', () => {
  const rows = [
    { day: '2026-12-25', category: 'travail', count: 2 },
    { day: '2026-12-25', category: 'inconnu', count: 1 },
    { day: '2026-01-02', category: 'travail', count: 7 },
  ];
  const out = byCategory(rows, buckets('2026-12-25', '7d'), CATEGORIES);
  assert.equal(out.length, CATEGORIES.length);
  assert.equal(out.find((x) => x.name === 'travail').value, 2);
  assert.equal(out.find((x) => x.name === 'autre').value, 1);
});

test('pourcentages : rien à mesurer n’est pas zéro pour cent', () => {
  assert.equal(percent(0, 0), null);
  assert.equal(percent(0, 4), 0);
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(9, 3), 100);
});

test('graduations : entières, de zéro au maximum, cinq intervalles au plus', () => {
  for (const max of [0, 1, 2, 3, 5, 7, 9, 13, 20, 47, 99, 100, 1234]) {
    const scale = ticks(max);
    assert.equal(scale[0], 0);
    assert.ok(scale.at(-1) >= max, `max ${max}`);
    assert.ok(scale.length <= 6, `${scale.length} pour ${max}`);
    assert.ok(scale.every(Number.isInteger), `max ${max}`);
  }
});

test('courbe : passe par les points et ne descend jamais sous zéro', () => {
  assert.equal(smoothPath([]), '');
  assert.equal(smoothPath([[0, 5]]), 'M0,5');
  const base = 100; // y vers le bas : 100 = zéro
  const path = smoothPath([[0, 100], [10, 100], [20, 20], [30, 100], [40, 100]]);
  const ys = [...path.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(ys.every((y) => y <= base && y >= 20), path);
  assert.ok(!/NaN|Infinity/.test(path));
});

test('sommet : le plus récent en cas d’égalité, aucun si tout est à zéro', () => {
  assert.equal(peak([1, 3, 3, 2]), 2);
  assert.equal(peak([0, 0]), -1);
});

test('dates des graphiques en français et en arabe', () => {
  assert.equal(bucketLabel('2026-12', 'fr', true), 'décembre 2026');
  assert.match(bucketLabel('2026-12-25', 'fr'), /^25 déc/);
  assert.match(bucketLabel('2026-12', 'ar'), /[\u0600-\u06ff]/);
});

test('découpe de la photo : un carré qui ne sort jamais de l’image', () => {
  assert.deepEqual(cropSquare(1600, 1200), { side: 1200, left: 200, top: 0 });
  for (const [w, h] of [[1600, 1200], [600, 2400], [50, 50]])
    for (const zoom of [0, 1, 2.5, 4])
      for (const x of [-9, 0, 0.3, 9]) {
        const { side, left, top } = cropSquare(w, h, { zoom, x, y: -x });
        assert.ok(left >= 0 && top >= 0 && left + side <= w + 1e-9 && top + side <= h + 1e-9);
      }
});

test('photo : taille acceptée par l’API, identifiant vérifié avant de faire une adresse', () => {
  const rules = cs('Services/PhotoFile.cs');
  assert.ok(PHOTO_SIDE <= Number(rules.match(/MaxSide = ([\d_]+)/)[1].replaceAll('_', '')));
  assert.ok(isPhotoId('3f2504e0-4f89-41d3-9a0c-0305e82c3301'));
  for (const id of [null, '', '../admin', 'javascript:alert(1)']) assert.equal(isPhotoId(id), false);
  assert.deepEqual(extractErrors(400, { errors: ['The photo is not a valid JPEG image.'] }), ['account.err.photoFormat']);
  assert.deepEqual(extractErrors(400, { errors: ['The photo is too large.'] }), ['account.err.photoSize']);
});

test('la session garde la photo ; la photo d’un citoyen ne sort pas dans le forum', () => {
  const token = 'x.y.z';
  assert.equal(createSession({ token, expiresAt: '2030-01-01T00:00:00Z', photoId: 'p' }).user.photoId, 'p');
  assert.equal(createSession({ token, expiresAt: '2030-01-01T00:00:00Z' }).user.photoId, null);
  const forum = cs('Controllers/ForumController.cs');
  assert.match(forum, /lawyerPhotoId/);
  assert.doesNotMatch(forum, /Author!?\.PhotoId/);
});

test('tableau de bord : réponse vide ou inattendue de l’API', () => {
  const empty = normalizeDashboard(null);
  assert.deepEqual(empty.recent, []);
  assert.deepEqual(empty.activity, { today: '', signups: {}, questions: {}, answers: {}, categories: [] });
  const data = normalizeDashboard({
    activity: { today: '2026-12-25', categories: [{ day: '2026-12-25', category: 'travail', count: '3' }] },
    recent: [{ id: 4, title: 'T', category: 'travail', answersCount: 1, photoId: 'p' }],
  });
  assert.equal(data.recent[0].photoId, 'p');
  assert.equal(data.recent[0].answersCount, 1);
  assert.equal(data.activity.categories[0].day, '2026-12-25');
  assert.equal(normalizeReceived({ category: 'x' }).category, 'autre');
  assert.equal(firstName({ fullName: '  Amira Ben Salah' }), 'Amira');
});

test('couleurs du tableau de bord : texte lisible en clair et en sombre', () => {
  const block = (selector) => Object.fromEntries([...css.split(`${selector} {`)[1].split('}')[0].matchAll(/--board-([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const light = block(':root');
  const dark = { ...light, ...block('.dark') };
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const [name, c] of [['clair', light], ['sombre', dark]]) {
    const pairs = [['ink', 'card'], ['ink', 'page'], ['soft', 'card'], ['soft', 'page'], ['green-ink', 'card'], ['green-ink', 'green-soft'], ['blue-ink', 'card'], ['blue-ink', 'blue-soft'], ['red-ink', 'red-soft'], ['slate-ink', 'slate-soft'], ['card', 'blue-ink'], ['card', 'red-ink']];
    for (const [text, back] of pairs) assert.ok(contrast(c[text], c[back]) >= 4.5, `${name} : ${text} sur ${back} = ${contrast(c[text], c[back]).toFixed(2)}`);
    assert.ok(contrast('#ffffff', c['green-fill']) >= 4.5, `${name} : bouton vert`);
  }
});

test('la licence du modèle est livrée avec le site', () => {
  assert.match(fs.readFileSync('licences/sedap-MIT.txt', 'utf8'), /MIT/);
  assert.ok(fs.existsSync('public/fonts/BARLOW-LICENCE.txt'));
});
