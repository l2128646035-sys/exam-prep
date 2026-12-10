// 内联 SVG 线稿图标，统一 currentColor，随主题变色
export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const paths: Record<string, JSX.Element> = {
    book: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 17.5z" />
        <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" />
        <path d="M8 7h8M8 10.5h5" />
      </>
    ),
    star: (
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.7l5.9-.9z" />
    ),
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h2M8 16.5h5" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 2.8v2.6M12 18.6v2.6M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M2.8 12h2.6M18.6 12h2.6M4.9 19.1l1.9-1.9M17.2 6.8l1.9-1.9" />
      </>
    ),
    upload: (
      <>
        <path d="M4 16.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-2.5" />
        <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
      </>
    ),
    sparkles: (
      <>
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
      </>
    ),
    timer: (
      <>
        <circle cx="12" cy="13.5" r="7.5" />
        <path d="M12 9.5v4l2.5 1.5M9.5 2.5h5" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    chevron: <path d="M9 5l7 7-7 7" />,
    back: <path d="M15 19l-7-7 7-7" />,
    file: (
      <>
        <path d="M6 2.5h8l5 5V21a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1z" />
        <path d="M14 2.5V8h5M8.5 12h7M8.5 15.5h7M8.5 19h4" />
      </>
    ),
    check: <path d="M4.5 12.5l5 5L20 6.5" />,
    flame: (
      <path d="M13.5 2.5c.5 3-1 4.5-2.5 6.5-1.2 1.6-2.5 3-2.5 5.5a4.5 4.5 0 0 0 9 0c0-1.6-.6-3-1.5-4.2-.4 1.5-1.5 2.7-2.5 2.7 1.5-2.5 1-7-.5-10.5z" />
    ),
    wand: (
      <>
        <path d="M4 20L17 7M15.5 8.5l2 2M9 4l1 2M13 4l-1 2M4 8l2 1M4 12l2-1" />
      </>
    ),
    note: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M8 9h8M8 12.5h8M8 16h5" />
      </>
    ),
    empty: (
      <>
        <path d="M12 3l2.2 4.5L19 9l-3.6 3.5.9 5-4.3-2.3-4.3 2.3.9-5L5 9l4.8-1.5z" />
      </>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name] || paths.book}
    </svg>
  )
}

/** 环形进度 */
export function ProgressRing({
  pct,
  size = 44,
  stroke = 4,
  color = 'var(--primary)'
}: {
  pct: number
  size?: number
  stroke?: number
  color?: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const off = c * (1 - Math.min(100, Math.max(0, pct)) / 100)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={off}
        style={{ transition: 'stroke-dashoffset 0.4s ease' }}
      />
    </svg>
  )
}
