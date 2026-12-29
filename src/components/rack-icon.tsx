/** The site's own mark, the same drawing as src/app/icon.svg. */
export const RackIcon = ({ size = 56, className }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="#1d2a44" />
    {(["#2563eb", "#0d9488", "#ea7317"] as const).map((latch, i) => (
      <g key={latch} transform={`translate(9 ${10 + i * 15.8})`}>
        <rect width="46" height="12.4" rx="3.4" fill="#f4f6fb" />
        <rect x="2.6" y="2.6" width="9" height="7.2" rx="2.2" fill={latch} />
        <circle cx="39.6" cy="6.2" r="2.7" fill="#17b85c" data-lamp="" />
      </g>
    ))}
  </svg>
);
