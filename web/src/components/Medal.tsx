// Medal artwork for each badge: original round illustrations drawn as SVG.
// No hooks and no "use client", so it works in client pages and in the card image (next/og) alike.

type Art = { bg: [string, string]; ring: [string, string]; art: React.ReactNode };

const ink = "#1f2a44";

const ART: Record<string, Art> = {
  // Sapling growing beside a bus-stop sign
  first: {
    bg: ["#d9fbe8", "#4fd69c"], ring: ["#ffffff", "#cfe9dc"],
    art: (
      <>
        <ellipse cx="60" cy="90" rx="32" ry="7" fill="#9b6b3f" />
        <rect x="76" y="40" width="4.5" height="50" rx="2" fill="#64748b" />
        <circle cx="78.2" cy="38" r="13" fill="#1b55b2" stroke="#fff" strokeWidth="2.5" />
        <rect x="71" y="33" width="14.5" height="9" rx="2.5" fill="#fff" />
        <rect x="72.6" y="34.4" width="4.6" height="3.6" rx="1" fill="#1b55b2" />
        <rect x="79" y="34.4" width="4.6" height="3.6" rx="1" fill="#1b55b2" />
        <path d="M46 89 C46 78 46 70 47 60" stroke="#15803d" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M47 66 C36 66 30 58 31 50 C40 49 47 55 47 66 Z" fill="#22c55e" stroke="#15803d" strokeWidth="2" />
        <path d="M47 62 C49 51 57 45 66 47 C66 56 58 63 47 62 Z" fill="#4ade80" stroke="#15803d" strokeWidth="2" />
        <circle cx="38.5" cy="57" r="1.6" fill={ink} /><circle cx="56" cy="54" r="1.6" fill={ink} />
        <path d="M55 57.5 q2.5 2 5 0" stroke={ink} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Bronze medal with a tick
  fixes10: {
    bg: ["#ffe7cc", "#e59a5b"], ring: ["#fff4e8", "#c98a55"],
    art: (
      <>
        <path d="M44 24 L56 54 L48 58 L36 28 Z" fill="#2563eb" />
        <path d="M76 24 L64 54 L72 58 L84 28 Z" fill="#dc2626" />
        <circle cx="60" cy="70" r="22" fill="#c07a3f" stroke="#8a4d1f" strokeWidth="3" />
        <circle cx="60" cy="70" r="16" fill="#e3a266" />
        <path d="M51 70 l6.5 6.5 l12 -13" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M45 58 q6 -6 13 -7" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Gold trophy with sparkles
  fixes50: {
    bg: ["#fff3c4", "#f6b51e"], ring: ["#fffbea", "#e0a526"],
    art: (
      <>
        <path d="M44 34 h32 v14 c0 12 -7 20 -16 20 c-9 0 -16 -8 -16 -20 Z" fill="#facc15" stroke="#b45309" strokeWidth="3" strokeLinejoin="round" />
        <path d="M44 38 h-8 c0 10 4 15 10 16" stroke="#b45309" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M76 38 h8 c0 10 -4 15 -10 16" stroke="#b45309" strokeWidth="3" fill="none" strokeLinecap="round" />
        <rect x="56" y="67" width="8" height="11" fill="#eab308" stroke="#b45309" strokeWidth="2.5" />
        <rect x="45" y="78" width="30" height="9" rx="2.5" fill="#92400e" />
        <path d="M50 38 v10 c0 5 2 9 5 11" stroke="#fff" strokeOpacity="0.7" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M86 22 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#fff" />
        <path d="M32 58 l1.5 3.5 l3.5 1.5 l-3.5 1.5 l-1.5 3.5 l-1.5 -3.5 l-3.5 -1.5 l3.5 -1.5 Z" fill="#fff" />
      </>
    ),
  },
  // Binoculars over a map pin
  spotter: {
    bg: ["#dbeafe", "#4f8df0"], ring: ["#ffffff", "#c7d7f2"],
    art: (
      <>
        <path d="M78 24 c-9 0 -15 7 -15 15 c0 11 15 26 15 26 c0 0 15 -15 15 -26 c0 -8 -6 -15 -15 -15 Z" fill="#ef4444" stroke="#b91c1c" strokeWidth="2.5" />
        <circle cx="78" cy="39" r="5.5" fill="#fff" />
        <rect x="52" y="58" width="16" height="10" rx="3" fill="#334155" />
        <circle cx="46" cy="76" r="15" fill="#1e293b" />
        <circle cx="74" cy="76" r="15" fill="#1e293b" />
        <circle cx="46" cy="76" r="9.5" fill="#7dd3fc" stroke="#0f172a" strokeWidth="2" />
        <circle cx="74" cy="76" r="9.5" fill="#7dd3fc" stroke="#0f172a" strokeWidth="2" />
        <path d="M41 72 q3 -4 7 -3" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M69 72 q3 -4 7 -3" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Red bus on a winding road
  route: {
    bg: ["#ffedd5", "#fb923c"], ring: ["#fff7ef", "#efb380"],
    art: (
      <>
        <path d="M14 94 C40 80 52 98 76 86 S104 76 112 80" stroke="#475569" strokeWidth="13" fill="none" strokeLinecap="round" />
        <path d="M14 94 C40 80 52 98 76 86 S104 76 112 80" stroke="#fde68a" strokeWidth="2" strokeDasharray="6 6" fill="none" />
        <rect x="26" y="40" width="66" height="34" rx="8" fill="#dc2626" stroke="#991b1b" strokeWidth="2.5" />
        <rect x="26" y="62" width="66" height="5" fill="#fbbf24" />
        <rect x="32" y="46" width="11" height="11" rx="2" fill="#e0f2fe" />
        <rect x="46" y="46" width="11" height="11" rx="2" fill="#e0f2fe" />
        <rect x="60" y="46" width="11" height="11" rx="2" fill="#e0f2fe" />
        <path d="M75 46 h11 c2 0 3 1 3 3 v11 h-14 Z" fill="#bae6fd" />
        <circle cx="79" cy="52" r="1.4" fill={ink} /><circle cx="84" cy="52" r="1.4" fill={ink} />
        <path d="M78.5 56 q3 2.4 6 0" stroke={ink} strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <circle cx="90" cy="68" r="2.5" fill="#fef08a" />
        <circle cx="40" cy="75" r="7" fill="#1e293b" /><circle cx="40" cy="75" r="2.8" fill="#cbd5e1" />
        <circle cx="78" cy="75" r="7" fill="#1e293b" /><circle cx="78" cy="75" r="2.8" fill="#cbd5e1" />
      </>
    ),
  },
  // Speech bubbles with a heart
  helpful: {
    bg: ["#fce7f3", "#f472b6"], ring: ["#ffffff", "#f0c6dd"],
    art: (
      <>
        <path d="M56 30 h34 a8 8 0 0 1 8 8 v18 a8 8 0 0 1 -8 8 h-6 l-6 8 l-2 -8 h-20 a8 8 0 0 1 -8 -8 v-18 a8 8 0 0 1 8 -8 Z" fill="#a78bfa" stroke="#6d28d9" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="65" cy="47" r="2.6" fill="#fff" /><circle cx="73" cy="47" r="2.6" fill="#fff" /><circle cx="81" cy="47" r="2.6" fill="#fff" />
        <path d="M30 50 h36 a8 8 0 0 1 8 8 v20 a8 8 0 0 1 -8 8 h-20 l-9 9 l-1 -9 h-6 a8 8 0 0 1 -8 -8 v-20 a8 8 0 0 1 8 -8 Z" fill="#fff" stroke="#be185d" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M48 81 c-9 -6 -13 -10 -13 -15 c0 -4 3 -6 6 -6 c3 0 5 2 7 4 c2 -2 4 -4 7 -4 c3 0 6 2 6 6 c0 5 -4 9 -13 15 Z" fill="#ef4444" />
        <path d="M39 64 q1 -2 3 -2" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Green hills with a flag on top
  district: {
    bg: ["#e0f2fe", "#7cc7f2"], ring: ["#ffffff", "#c4dff0"],
    art: (
      <>
        <circle cx="36" cy="38" r="8" fill="#fde047" />
        <path d="M10 96 C26 70 40 62 54 72 C62 54 74 44 86 52 C96 58 104 74 112 96 Z" fill="#16a34a" />
        <path d="M10 96 C30 80 46 78 60 86 C74 76 92 78 112 96 Z" fill="#22c55e" />
        <path d="M70 60 c4 -2 8 -2 10 1" stroke="#bbf7d0" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <rect x="82" y="24" width="3" height="28" fill="#475569" transform="translate(-10 0)" />
        <path d="M75 24 l16 5 l-16 6 Z" fill="#dc2626" />
        <path d="M30 88 l3 -7 l3 7 Z M40 90 l3 -8 l3 8 Z" fill="#15803d" />
      </>
    ),
  },
  // Big smiling gold star with rays
  month: {
    bg: ["#fff4c2", "#f59e0b"], ring: ["#fffbea", "#dda21f"],
    art: (
      <>
        <g stroke="#fff" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round">
          <path d="M60 14 v10" /><path d="M60 96 v10" /><path d="M14 60 h10" /><path d="M96 60 h10" />
          <path d="M28 28 l7 7" /><path d="M85 85 l7 7" /><path d="M92 28 l-7 7" /><path d="M35 85 l-7 7" />
        </g>
        <path d="M60 28 l9.5 19.5 l21.5 3 l-15.5 15 l3.7 21.4 l-19.2 -10.1 l-19.2 10.1 l3.7 -21.4 l-15.5 -15 l21.5 -3 Z" fill="#fde047" stroke="#b45309" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="54" cy="60" r="2.2" fill={ink} /><circle cx="66" cy="60" r="2.2" fill={ink} />
        <path d="M54.5 66 q5.5 4.5 11 0" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="49" cy="65" r="2.6" fill="#fb923c" fillOpacity="0.7" /><circle cx="71" cy="65" r="2.6" fill="#fb923c" fillOpacity="0.7" />
      </>
    ),
  },
};

export const MEDAL_IDS = Object.keys(ART);

/** A round medal for a badge id. Unknown ids fall back to the gold star. */
export default function Medal({ id, size = 64, title }: { id: string; size?: number; title?: string }) {
  const a = ART[id] || ART.month;
  const g = `m-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={`${g}-ring`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a.ring[0]} /><stop offset="1" stopColor={a.ring[1]} /></linearGradient>
        <linearGradient id={`${g}-bg`} x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stopColor={a.bg[0]} /><stop offset="1" stopColor={a.bg[1]} /></linearGradient>
        <clipPath id={`${g}-clip`}><circle cx="60" cy="60" r="50" /></clipPath>
      </defs>
      <circle cx="60" cy="61.5" r="58" fill="#000" fillOpacity="0.12" />
      <circle cx="60" cy="60" r="58" fill={`url(#${g}-ring)`} />
      <circle cx="60" cy="60" r="50" fill={`url(#${g}-bg)`} />
      <g clipPath={`url(#${g}-clip)`}>
        {a.art}
        <ellipse cx="50" cy="26" rx="34" ry="14" fill="#fff" fillOpacity="0.22" />
      </g>
      <circle cx="60" cy="60" r="50" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2" />
    </svg>
  );
}
