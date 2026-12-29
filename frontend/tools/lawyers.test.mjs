// `node --test tools/lawyers.test.mjs` : vérification des avocats (logique du site, accord avec l'API).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GOVERNORATES, SECTIONS, lawyerInfoErrors } from '../src/app/lawyers/lawyerInfo.js';
import {
  CODE_LENGTH, STATUSES, cleanCode, countByTab, formatCode, lawyersInTab, needsRenewal, normalizeLawyer, noteError,
} from '../src/app/lawyers/lawyerLogic.js';
import { extractErrors } from '../src/app/auth/authLogic.js';

const NOW = Date.UTC(2026, 11, 24);
const DAY = 24 * 60 * 60 * 1000;
const lawyer = (id, status, over = {}) => normalizeLawyer({ id, status, createdAt: '2026-12-01T00:00:00', ...over });

test('le site et l’API utilisent les mêmes états, sections, gouvernorats et longueur de code', () => {
  const file = '../backend/9anoun_backend/Services/LawyerVerification.cs';
  const cs = fs.readFileSync(file, 'utf8');
  const strings = (text) => [...text.matchAll(/"([a-z_-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(strings(cs.match(/Sections = \{([^}]*)\}/)[1]), SECTIONS);
  assert.deepEqual(strings(cs.match(/Governorates =\s*\{([^}]*)\}/)[1]), GOVERNORATES);
  for (const status of STATUSES) assert.ok(cs.includes(`= "${status}";`), status);
  assert.ok(cs.includes(`ToString("D${CODE_LENGTH}")`));
});

test('informations de l’avocat : numéro, section et gouvernorat obligatoires', () => {
  assert.deepEqual(lawyerInfoErrors({ barNumber: ' 12 ', section: 'appel', governorate: 'sfax' }), {});
  assert.deepEqual(Object.keys(lawyerInfoErrors({ barNumber: ' ', section: '', governorate: 'paris' })), ['barNumber', 'section', 'governorate']);
});

test('un état inconnu ou absent n’est jamais « vérifié »', () => {
  assert.equal(normalizeLawyer({ status: 'VERIFIED' }).status, 'pending');
  assert.equal(normalizeLawyer(null).status, 'pending');
  assert.equal(normalizeLawyer({ status: 'verified' }).status, 'verified');
  assert.ok(Number.isNaN(normalizeLawyer({ verifiedAt: null }).verifiedAt));
});

test('code : tirets, espaces et chiffres arabes acceptés', () => {
  assert.equal(cleanCode(' 1234-5678 '), '12345678');
  assert.equal(cleanCode('١٢٣٤ ٥٦٧٨'), '12345678');
  assert.equal(cleanCode(undefined), '');
  assert.equal(formatCode('00123456'), '0012-3456');
});

test('note et motif : 10 à 500 caractères', () => {
  assert.equal(noteError('   court   '), 'admin.err.noteMin');
  assert.equal(noteError('carte professionnelle vue'), '');
  assert.equal(noteError('x'.repeat(501)), 'admin.err.noteMax');
});

test('onglets de l’administrateur : décisions à prendre d’abord, renouvellement 30 jours avant la fin', () => {
  const until = (days) => new Date(NOW + days * DAY).toISOString();
  const list = [
    lawyer(1, 'code_sent', { createdAt: '2026-11-01T00:00:00' }),
    lawyer(2, 'pending', { createdAt: '2026-12-05T00:00:00' }),
    lawyer(3, 'pending', { createdAt: '2026-12-02T00:00:00' }),
    lawyer(4, 'verified', { verifiedUntil: until(200) }),
    lawyer(5, 'verified', { verifiedUntil: until(20) }),
    lawyer(6, 'expired', { verifiedUntil: until(-3) }),
    lawyer(7, 'rejected'),
  ];
  const ids = (tab) => lawyersInTab(list, tab, NOW).map((x) => x.id);
  assert.deepEqual(ids('todo'), ['3', '2', '1']);
  assert.deepEqual(ids('renew'), ['6', '5']);
  assert.deepEqual(ids('verified').sort(), ['4', '5']);
  assert.deepEqual(ids('rejected'), ['7']);
  assert.deepEqual(countByTab(list, NOW), { todo: 3, renew: 2, verified: 2, rejected: 1 });
  assert.equal(needsRenewal(list[3], NOW), false);
});

test('erreurs de l’API traduites', () => {
  const key = (message) => extractErrors(400, { errors: [message] })[0];
  assert.equal(key('Wrong code.'), 'lawyer.err.wrongCode');
  assert.equal(key('Too many attempts.'), 'lawyer.err.tooMany');
  assert.equal(key('No active code.'), 'lawyer.err.noCode');
  assert.equal(key('Lawyer account not verified.'), 'lawyer.err.notVerified');
  assert.equal(key('This lawyer is already verified.'), 'admin.err.alreadyVerified');
  assert.equal(key('This bar number is already registered.'), 'auth.err.barTaken');
  // chaque message renvoyé par les contrôleurs a sa traduction
  const seen = new Set();
  for (const name of fs.readdirSync('../backend/9anoun_backend/Controllers')) {
    if (name === 'ChatController.cs') continue; // ses erreurs sont lues par askErrorKey()
    const cs = fs.readFileSync(`../backend/9anoun_backend/Controllers/${name}`, 'utf8');
    for (const [, message] of cs.matchAll(/"([A-Z][A-Za-z0-9 -]+\.)"/g)) seen.add(message);
  }
  const auth = fs.readFileSync('../backend/9anoun_backend/Services/AuthService.cs', 'utf8');
  for (const [, message] of auth.matchAll(/"([A-Z][A-Za-z -]+\.)"/g)) seen.add(message);
  assert.ok(seen.size > 25, `seulement ${seen.size} messages`);
  for (const message of seen) assert.match(key(message), /^(auth|lawyer|admin|account|forum|chat)\.err\./, message);
});
