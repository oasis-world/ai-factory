import type { ReactNode } from 'react'

export type IconName =
  | 'robot' | 'game' | 'video' | 'comic' | 'engine' | 'assets'
  | 'play' | 'clapper' | 'frames' | 'book'
  | 'voice' | 'wave'
  | 'back' | 'spark' | 'arrow' | 'trash' | 'edit' | 'check' | 'copy' | 'stop' | 'refresh' | 'info' | 'close' | 'download' | 'upload' | 'share'

const SHAPES: Record<IconName, ReactNode> = {
  robot: <>
    <rect x="4" y="8" width="16" height="12" rx="4" />
    <path d="M12 8V4M8 4h8" />
    <circle cx="9" cy="14" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="14" r="1.1" fill="currentColor" stroke="none" />
    <path d="M9.5 17h5" />
  </>,
  game: <>
    <rect x="2.5" y="7" width="19" height="10" rx="5" />
    <path d="M7 10v4M5 12h4M16 11h.01M18.5 13h.01" />
  </>,
  video: <>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 9.5h19M7 5l2 4.5M12 5l2 4.5M17 5l2 4.5" />
  </>,
  comic: <>
    <path d="M12 6c-2-2-6-2-9 0v13c3-2 7-2 9 0 2-2 6-2 9 0V6c-3-2-7-2-9 0Z" />
    <path d="M12 6v13" />
  </>,
  engine: <>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M7 9h4M7 13h10M7 17h6" />
  </>,
  assets: <path d="M3 7h7l2 2.5h9V19H3V7Z" />,
  play: <>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8l6 4-6 4V8Z" fill="currentColor" stroke="none" />
  </>,
  clapper: <>
    <rect x="3" y="9" width="18" height="11" rx="2" />
    <path d="M3 9l1.5-4h15L21 9M7 9l1.5-4M12 9l1.5-4M17 9l1.5-4" />
  </>,
  frames: <>
    <rect x="3" y="6" width="13" height="12" rx="2" />
    <path d="M8 4h11a2 2 0 0 1 2 2v10" />
    <path d="M8 10l4 2-4 2V10Z" fill="currentColor" stroke="none" />
  </>,
  book: <>
    <path d="M12 6c-2-1.6-5.5-2-9-1.2v13.4c3.5-.8 7-.4 9 1.2 2-1.6 5.5-2 9-1.2V4.8c-3.5-.8-7-.4-9 1.2Z" />
    <path d="M12 6v13.4" />
  </>,
  voice: <>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
  </>,
  wave: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />,
  back: <path d="M15 5l-7 7 7 7" />,
  spark: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />,
  arrow: <path d="M12 5v14M6 13l6 6 6-6" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  edit: <>
    <path d="M4 20h4.2L19.5 8.7l-4.2-4.2L4 15.8V20Z" />
    <path d="M13.8 6l4.2 4.2" />
  </>,
  check: <path d="M5 12l5 5L19 7" />,
  copy: <>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
  </>,
  stop: <rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor" stroke="none" />,
  refresh: <>
    <path d="M23 4v6h-6M1 20v-6h6" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </>,
  info: <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  download: <>
    <path d="M12 3v11M7 10l5 5 5-5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </>,
  upload: <>
    <path d="M12 16V5M7 9l5-5 5 5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </>,
  share: <>
    <path d="M12 15V3M8 7l4-4 4 4" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </>,
}

export function Icon({ name, size = 26 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  )
}
