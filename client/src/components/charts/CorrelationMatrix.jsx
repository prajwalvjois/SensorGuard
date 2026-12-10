import { useState } from 'react';
import { useChartTheme, mix } from '../../lib/theme';
import { SENSORS, SENSOR_KEYS } from '../../lib/sensors';
import { describeCorrelation } from '../../lib/analysis';

function cellColor(r, theme) {
  if (r == null) return theme.neutral;
  const t = Math.min(1, Math.abs(r));
  return mix(theme.neutral, r >= 0 ? theme.positive : theme.negative, t);
}

/** Pearson correlation as a diverging grid: red = opposite, grey = unrelated, blue = together. */
export default function CorrelationMatrix({ matrix }) {
  const theme = useChartTheme();
  const [hover, setHover] = useState(null);
  const h = hover && matrix?.[hover.a]?.[hover.b];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `72px repeat(${SENSOR_KEYS.length}, minmax(0, 1fr))` }}>
        <div />
        {SENSOR_KEYS.map((k) => (
          <div key={k} className="text-2xs text-ink-3 font-medium text-center pb-1 truncate">{SENSORS[k].short}</div>
        ))}
        {SENSOR_KEYS.map((a) => (
          <Row key={a} a={a} matrix={matrix} theme={theme} hover={hover} setHover={setHover} />
        ))}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-2xs text-ink-3 w-16 text-right">Opposite</span>
        <div
          className="h-1.5 flex-1 rounded-full"
          style={{ background: `linear-gradient(90deg, ${theme.negative}, ${theme.neutral}, ${theme.positive})` }}
        />
        <span className="text-2xs text-ink-3 w-16">Together</span>
      </div>

      <div className="min-h-[40px] text-xs text-ink-2 leading-relaxed">
        {hover && hover.a !== hover.b ? (
          <>
            <span className="text-ink font-medium">{SENSORS[hover.a].label} × {SENSORS[hover.b].label}</span>
            <span className="font-mono text-ink ml-2">r = {h == null ? '—' : h.toFixed(2)}</span>
            <div>{describeCorrelation(h).sentence}</div>
          </>
        ) : (
          <span className="text-ink-3">Hover a cell to read the relationship between two sensors.</span>
        )}
      </div>
    </div>
  );
}

function Row({ a, matrix, theme, hover, setHover }) {
  return (
    <>
      <div className="text-xs text-ink-2 font-medium flex items-center pr-2 truncate">{SENSORS[a].label}</div>
      {SENSOR_KEYS.map((b) => {
        const r = matrix?.[a]?.[b];
        const diag = a === b;
        const bg = diag ? 'transparent' : cellColor(r, theme);
        const strong = r != null && Math.abs(r) >= 0.55 && !diag;
        const isHover = hover && ((hover.a === a && hover.b === b) || (hover.a === b && hover.b === a));
        return (
          <button
            type="button"
            key={b}
            disabled={diag}
            onMouseEnter={() => setHover({ a, b })}
            onFocus={() => setHover({ a, b })}
            onMouseLeave={() => setHover(null)}
            className="relative h-12 rounded-[3px] flex items-center justify-center font-mono text-xs transition-shadow disabled:cursor-default"
            style={{
              background: bg,
              color: diag ? theme.tick : strong ? '#ffffff' : theme.ink,
              boxShadow: isHover ? `inset 0 0 0 2px ${theme.ink}` : diag ? `inset 0 0 0 1px ${theme.grid}` : 'none',
            }}
            aria-label={diag ? `${SENSORS[a].label}` : `${SENSORS[a].label} and ${SENSORS[b].label}: r ${r == null ? 'not available' : r.toFixed(2)}`}
          >
            {diag ? '—' : r == null ? 'n/a' : r.toFixed(2)}
          </button>
        );
      })}
    </>
  );
}
