// Informations qu'un avocat déclare. Mêmes listes que LawyerVerification.cs (vérifié par tools/lawyers.test.mjs).

export const SECTIONS = ['cassation', 'appel', 'stage'];
export const GOVERNORATES = [
  'tunis',
  'ariana',
  'ben-arous',
  'manouba',
  'nabeul',
  'zaghouan',
  'bizerte',
  'beja',
  'jendouba',
  'kef',
  'siliana',
  'sousse',
  'monastir',
  'mahdia',
  'sfax',
  'kairouan',
  'kasserine',
  'sidi-bouzid',
  'gabes',
  'medenine',
  'tataouine',
  'gafsa',
  'tozeur',
  'kebili',
];

/** Champs que l'administrateur compare avec l'annuaire (inscription et correction). */
export function lawyerInfoErrors({ barNumber, section, governorate }) {
  const errors = {};
  if (!barNumber?.trim()) errors.barNumber = 'auth.err.barRequired';
  if (!SECTIONS.includes(section)) errors.section = 'lawyer.err.section';
  if (!GOVERNORATES.includes(governorate))
    errors.governorate = 'lawyer.err.governorate';
  return errors;
}
