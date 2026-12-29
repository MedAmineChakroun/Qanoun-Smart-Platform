import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bucketLabel, peak, smoothPath, ticks } from '@/app/board/boardLogic';
import useWidth from './useWidth.js';

const TOP = 40;
const BOTTOM = 34;
const END = 32; // marge du côté le plus récent

/**
 * Une ou deux courbes dans le temps. `lines` : [{ name, values, color, soft }].
 * `area` : une seule courbe remplie, sans axe vertical. `peaks` : étiquette sur le point le plus haut de chaque courbe.
 * En arabe, le temps va de droite à gauche.
 */
export default function LineChart({
  keys,
  lines,
  label,
  height = 240,
  area = false,
  peaks = false,
}) {
  const { i18n } = useTranslation();
  const gradient = useId();
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const rtl = i18n.language === 'ar';

  const scale = ticks(Math.max(...lines.flatMap((line) => line.values), 1));
  const top = scale[scale.length - 1];
  const side = area ? END : 40; // place des graduations
  const inner = width - side - END;
  const position = (i) =>
    side + (keys.length > 1 ? (i / (keys.length - 1)) * inner : inner / 2);
  const x = (i) => (rtl ? width - position(i) : position(i));
  const y = (value) => TOP + (1 - value / top) * (height - TOP - BOTTOM);
  const base = height - BOTTOM;
  const every = Math.ceil(keys.length / Math.max(2, Math.floor(inner / 62)));

  const onMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = event.clientX - box.left;
    const from = (rtl ? width - at : at) - side;
    const index = Math.round((from / inner) * (keys.length - 1));
    setHover(Math.min(Math.max(index, 0), keys.length - 1));
  };

  return (
    <div ref={ref} className="relative" dir="ltr">
      <svg
        role="img"
        aria-label={label}
        width={width}
        height={height}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        className="block touch-pan-y"
      >
        {area && (
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={lines[0].color} stopOpacity="0.4" />
              <stop offset="1" stopColor={lines[0].color} stopOpacity="0" />
            </linearGradient>
          </defs>
        )}
        {!area &&
          scale.map((value) => (
            <g key={value}>
              <line
                x1={rtl ? END : side}
                x2={rtl ? width - side : width - END}
                y1={y(value)}
                y2={y(value)}
                stroke="var(--board-line)"
              />
              <text
                x={rtl ? width - side + 12 : side - 12}
                y={y(value) + 4}
                textAnchor={rtl ? 'start' : 'end'}
                fontSize="13"
                fill="var(--board-soft)"
              >
                {value}
              </text>
            </g>
          ))}
        {keys.map(
          (key, i) =>
            (keys.length - 1 - i) % every === 0 && (
              <text
                key={key}
                x={x(i)}
                y={height - 8}
                textAnchor="middle"
                fontSize="13"
                fill="var(--board-soft)"
              >
                {bucketLabel(key, i18n.language)}
              </text>
            ),
        )}

        {lines.map((line) => {
          const points = line.values.map((value, i) => [x(i), y(value)]);
          const path = smoothPath(points);
          const at = peaks ? peak(line.values) : -1;
          return (
            <g key={line.name}>
              {area && (
                <path
                  d={`${path}L${points[points.length - 1][0]},${base}L${points[0][0]},${base}Z`}
                  fill={`url(#${gradient})`}
                />
              )}
              {at >= 0 && (
                <line
                  x1={x(at)}
                  x2={x(at)}
                  y1={y(line.values[at])}
                  y2={base}
                  stroke={line.color}
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                />
              )}
              <path
                d={path}
                fill="none"
                stroke={line.color}
                strokeWidth={area ? 3.5 : 2.5}
                strokeLinecap="round"
              />
              {at >= 0 && (
                <circle
                  cx={x(at)}
                  cy={y(line.values[at])}
                  r="6"
                  fill={line.color}
                  stroke="var(--board-card)"
                  strokeWidth="2"
                />
              )}
            </g>
          );
        })}

        {hover !== null && (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={TOP - 10}
              y2={base}
              stroke="var(--board-soft)"
              strokeOpacity="0.4"
            />
            {lines.map((line) => (
              <circle
                key={line.name}
                cx={x(hover)}
                cy={y(line.values[hover])}
                r="7"
                fill={line.color}
                stroke="var(--board-card)"
                strokeWidth="3"
              />
            ))}
          </g>
        )}
      </svg>

      {peaks &&
        lines.map((line, n) => {
          const at = peak(line.values);
          if (at < 0 || hover !== null) return null;
          // deux sommets au même endroit : la seconde étiquette passe sous le point
          const other = lines[1 - n];
          const clash =
            n === 1 && other && Math.abs(peak(other.values) - at) <= 1;
          return (
            <span
              key={line.name}
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold text-board-ink"
              style={{
                left: Math.min(Math.max(x(at), 30), width - 30),
                top: y(line.values[at]) + (clash ? 12 : -32),
                backgroundColor: line.soft,
              }}
            >
              {line.values[at]}
            </span>
          );
        })}

      {hover !== null && (
        <div
          role="status"
          dir={rtl ? 'rtl' : 'ltr'}
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-[14px] bg-board-card px-4 py-2.5 text-sm shadow-[0_10px_30px_rgb(0_0_0/0.15)]"
          style={{ left: Math.min(Math.max(x(hover), 80), width - 80) }}
        >
          <p className="text-board-soft">
            {bucketLabel(keys[hover], i18n.language, true)}
          </p>
          {lines.map((line) => (
            <p
              key={line.name}
              className="mt-0.5 flex items-center gap-2 text-board-ink"
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: line.color }}
              />
              {line.name} : <strong>{line.values[hover]}</strong>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
