/**
 * Loading indicator: the SpinOnce wheel giving a short spin, easing to a stop,
 * again and again. Colours follow the default palette; `mono` uses currentColor
 * (for inside buttons). Reduced motion: a slow pulse instead.
 */
export function Spinner({ size = 28, mono = false, label }: { size?: number; mono?: boolean; label?: string }) {
  const colors = mono ? ["currentColor", "currentColor", "currentColor", "currentColor", "currentColor"] : ["#f4b6a8", "#a8dcc2", "#b3c4f3", "#f3d58e", "#d2c2f2"];
  const n = 5;
  const R = 9;
  const pt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(10 + R * Math.sin(a)).toFixed(2)} ${(10 - R * Math.cos(a)).toFixed(2)}`;
  };
  return (
    <span className={`spinner ${label ? "spinner-labelled" : ""}`} role="status" aria-live="polite">
      <span className="spinner-wheel" style={{ width: size, height: size }} aria-hidden>
        <svg viewBox="0 0 20 20" width={size} height={size}>
          <g className="spinner-rotor">
            {Array.from({ length: n }, (_, i) => (
              <path
                key={i}
                d={`M10 10 L${pt((i * 360) / n)} A${R} ${R} 0 0 1 ${pt(((i + 1) * 360) / n)} Z`}
                fill={colors[i]}
                opacity={mono ? (i === n - 1 ? 0.25 : 0.85) : 1}
                stroke={mono ? "none" : "#fff"}
                strokeWidth={0.5}
              />
            ))}
          </g>
          <circle cx="10" cy="10" r="2" fill={mono ? "transparent" : "#fff"} />
        </svg>
        <svg className="spinner-pointer" viewBox="0 0 6 7" width={size * 0.3} height={size * 0.35}>
          <path d="M0 0 H6 L3 7 Z" fill="currentColor" />
        </svg>
      </span>
      {label ? <span className="spinner-label">{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  );
}

/** Full-area loading state for a page. */
export function PageSpinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="page-spinner">
      <Spinner size={44} label={label} />
    </div>
  );
}
