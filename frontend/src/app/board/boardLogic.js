// Tableaux de bord SANS React : périodes, séries, tracés. Les jours sont des textes « 2026-12-25 » (heure de Tunisie).

export const PERIODS = ['7d', '30d', '12m'];

const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');
const parseDay = (day) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Jour en Tunisie (UTC+1 toute l'année) d'un instant en millisecondes. */
export const tunisDay = (ms) =>
  Number.isFinite(ms) ? toDay(ms + 3_600_000) : '';

/** Colonnes d'une période : 7 ou 30 jours, ou 12 mois, la dernière contenant `today`. */
export function buckets(today, period) {
  const end = parseDay(today);
  if (!Number.isFinite(end)) return [];
  if (period !== '12m') {
    const count = period === '30d' ? 30 : 7;
    return Array.from({ length: count }, (_, i) =>
      toDay(end - (count - 1 - i) * DAY),
    );
  }
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const index = year * 12 + (month - 1) - (11 - i);
    return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
  });
}

/** Nombre d'événements par colonne. `perDay` : { "2026-12-25": 3 } ; un jour absent vaut zéro. */
export function series(perDay, keys) {
  const totals = new Map(keys.map((key) => [key, 0]));
  const length = keys[0]?.length ?? 0;
  Object.entries(perDay ?? {}).forEach(([day, count]) => {
    const key = day.slice(0, length);
    if (totals.has(key))
      totals.set(key, totals.get(key) + (Number(count) || 0));
  });
  return keys.map((key) => totals.get(key));
}

export const sum = (values) =>
  values.reduce((total, value) => total + value, 0);

/** Dates en millisecondes -> nombre par jour, pour `series`. */
export function perDay(timestamps) {
  const out = {};
  timestamps.forEach((ms) => {
    const day = tunisDay(ms);
    if (day) out[day] = (out[day] ?? 0) + 1;
  });
  return out;
}

/** Nombre de questions par domaine sur la période, dans l'ordre de `names`. */
export function byCategory(rows, keys, names) {
  const wanted = new Set(keys);
  const length = keys[0]?.length ?? 0;
  const totals = Object.fromEntries(names.map((name) => [name, 0]));
  rows.forEach(({ day, category, count }) => {
    if (!wanted.has(day.slice(0, length))) return;
    totals[category in totals ? category : 'autre'] += count;
  });
  return names.map((name) => ({ name, value: totals[name] }));
}

/** Part en pour cent, arrondie ; null si le total est nul (rien à mesurer). */
export const percent = (part, total) =>
  total > 0 ? Math.round((100 * Math.min(part, total)) / total) : null;

/** Graduations entières de 0 au maximum, cinq au plus. */
export function ticks(max) {
  const top = Math.max(1, Math.ceil(max));
  const raw = top / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((n) => n * magnitude).find((n) => n >= raw),
  );
  const count = Math.ceil(top / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/**
 * Courbe lissée qui passe par tous les points sans jamais les dépasser (interpolation monotone) :
 * entre deux jours à zéro, elle ne descend pas sous zéro.
 */
export function smoothPath(points) {
  if (points.length === 0) return '';
  const f = (n) => Number(n.toFixed(2));
  let path = `M${f(points[0][0])},${f(points[0][1])}`;
  if (points.length === 1) return path;
  const slope = points
    .slice(1)
    .map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === points.length - 1) return slope[i - 1];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const h = (x1 - x0) / 3;
    path += `C${f(x0 + h)},${f(y0 + tangent[i - 1] * h)} ${f(x1 - h)},${f(y1 - tangent[i] * h)} ${f(x1)},${f(y1)}`;
  }
  return path;
}

/** Numéro de la valeur la plus haute (la plus récente en cas d'égalité) ; -1 si tout est à zéro. */
export function peak(values) {
  const max = Math.max(0, ...values);
  return max === 0 ? -1 : values.lastIndexOf(max);
}

// ---------- Dates affichées ----------

const locale = (language) => (language === 'ar' ? 'ar-TN' : 'fr-FR');

export function bucketLabel(key, language, long = false) {
  const month = key.length === 7;
  let options = { day: 'numeric', month: long ? 'long' : 'short' };
  if (month)
    options = long ? { month: 'long', year: 'numeric' } : { month: 'short' };
  else if (long) options.year = 'numeric';
  return new Intl.DateTimeFormat(locale(language), {
    ...options,
    timeZone: 'UTC',
  }).format(parseDay(month ? `${key}-01` : key));
}

export function rangeLabel(keys, language) {
  if (keys.length === 0) return '';
  const [first, last] = [keys[0], keys[keys.length - 1]];
  return `${bucketLabel(first, language, true)} – ${bucketLabel(last, language, true)}`;
}

// ---------- Photo de profil ----------

export const PHOTO_SIDE = 320; // pixels de la photo envoyée
export const PHOTO_MAX_FILE = 15 * 1024 * 1024;

/**
 * Carré découpé dans l'image. `zoom` ≥ 1 ; `x` et `y` : déplacement du centre, en part du côté visible (0 = centré).
 * Le carré ne sort jamais de l'image.
 */
export function cropSquare(width, height, { zoom = 1, x = 0, y = 0 } = {}) {
  const side = Math.min(width, height) / Math.max(1, zoom);
  const clamp = (value, max) => Math.min(Math.max(value, 0), max);
  return {
    side,
    left: clamp((width - side) / 2 - x * side, width - side),
    top: clamp((height - side) / 2 - y * side, height - side),
  };
}

export const isPhotoId = (id) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id ?? '',
  );

/** Prénom pour « Bonjour, … ». */
export const firstName = (user) =>
  (user?.fullName || user?.email || '').trim().split(/\s+/)[0] ?? '';
