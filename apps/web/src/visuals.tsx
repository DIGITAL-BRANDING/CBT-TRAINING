import type { ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  external: <><path d="M13 5h6v6M19 5l-9 9"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></>,
  monitor: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></>,
  home: <><path d="m3 11 9-8 9 8M5 10v10h14V10"/><path d="M9 20v-7h6v7"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.7 2.7 0 0 1 5.3.7c0 1.8-2.8 2.2-2.8 4.2M12 17h.01"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  flask: <><path d="M9 3h6M10 3v7l-6 9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2l-6-9V3M7 15h10"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M10 13v2h4v-2"/></>,
  tool: <><path d="M14 6a5 5 0 0 0-6 6L3.5 17a2.5 2.5 0 0 0 3.5 3.5l5-4.5a5 5 0 0 0 6-6l-3 3-3-3z"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  clipboard: <><path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="9" y="2" width="6" height="5" rx="1.5"/><path d="M8 12h8M8 16h6"/></>,
  book: <><path d="M12 6.5C9 4.5 5.5 4 3 5v13c3-1 6.5-.5 9 1.5 2.5-2 6-2.5 9-1.5V5c-2.5-1-6-.5-9 1.5z"/><path d="M12 6.5v13"/></>,
  chart: <><path d="M4 20h17M7 16v-5M12 16V5M17 16V8"/><circle cx="7" cy="8" r="1"/></>,
  arrow: <><path d="M5 12h14M14 7l5 5-5 5"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  cloud: <><path d="M7 18h11a4 4 0 0 0 0-8 6.5 6.5 0 0 0-12.5-1.5A4.8 4.8 0 0 0 7 18z"/><path d="m9 13 2 2 4-4"/></>,
  wifi: <><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a4.7 4.7 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/></>,
  offline: <><path d="m3 3 18 18M2 8.5a15 15 0 0 1 5-3M10.5 4.6A15 15 0 0 1 22 8.5M5.5 12a10 10 0 0 1 4-2M15 10.2a10 10 0 0 1 3.5 1.8M9 15.5a4.7 4.7 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
  award: <><circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7M10 9l1.4 1.5L14 7.8"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  flag: <><path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4 3.4-6 8-6s7.4 2 8 6"/></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 20c.4-3.4 2.4-5 6-5s5.6 1.6 6 5M16 5.5a3 3 0 0 1 0 5.8M17 15c2.4.3 3.7 1.9 4 4"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  logout: <><path d="M10 4H5v16h5M13 8l4 4-4 4M8 12h9"/></>,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 9a8 8 0 0 1 14-2l1 5M4 12l1 5a8 8 0 0 0 14-2"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></>,
  search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18"/>,
  spark: <><path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/></>,
  moon: <path d="M20.5 15.3A8.5 8.5 0 0 1 8.7 3.5 8.5 8.5 0 1 0 20.5 15.3z"/>,
  eye: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/></>,
  'eye-off': <><path d="m3 3 18 18"/><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17.5 17.5 0 0 1-3.1 3.7M6.2 6.7C3.8 8.2 2.5 12 2.5 12s3.5 6 9.5 6c.9 0 1.8-.1 2.6-.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></>,
};
export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export function BrandMark({ size = 40 }: { size?: number }) {
  return <img className="brand-mark" src="/kindness-one-logo.png" width={size} height={size} alt="" aria-hidden="true"/>;
}
export function HeroArt() {
  return <svg className="hero-art" viewBox="0 0 400 240" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="paper" x1="100" y1="20" x2="275" y2="220" gradientUnits="userSpaceOnUse"><stop stopColor="#fff"/><stop offset="1" stopColor="#e0e5ff"/></linearGradient>
      <linearGradient id="back" x1="80" y1="35" x2="270" y2="220" gradientUnits="userSpaceOnUse"><stop stopColor="#9faaff"/><stop offset="1" stopColor="#646df0"/></linearGradient>
      <filter id="shadow" x="0" y="0" width="400" height="240" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="10"/></filter>
    </defs>
    <ellipse cx="215" cy="218" rx="120" ry="10" fill="#111744" opacity=".4" filter="url(#shadow)"/>
    <circle cx="218" cy="119" r="100" stroke="#aeb7ff" strokeOpacity=".22" strokeDasharray="4 6"/>
    <circle cx="218" cy="119" r="80" fill="#a1acff" fillOpacity=".09"/>
    <g transform="rotate(-13 190 120)">
      <rect x="106" y="32" width="148" height="177" rx="13" fill="url(#back)"/>
      <rect x="118" y="45" width="125" height="148" rx="7" stroke="#c5cbff" strokeOpacity=".55"/>
    </g>
    <g transform="rotate(8 218 120)">
      <rect x="143" y="24" width="151" height="182" rx="13" fill="url(#paper)"/>
      <rect x="159" y="41" width="39" height="7" rx="3.5" fill="#646df0"/>
      <rect x="159" y="57" width="109" height="5" rx="2.5" fill="#b0b9eb"/>
      <rect x="159" y="67" width="87" height="5" rx="2.5" fill="#c7ceef"/>
      <g stroke="#a8b2e7" strokeWidth="1.6">
        <circle cx="167" cy="91" r="6"/><circle cx="167" cy="117" r="6"/><circle cx="167" cy="143" r="6"/>
      </g>
      <g fill="#c5ccef"><rect x="181" y="88" width="85" height="5" rx="2.5"/><rect x="181" y="114" width="69" height="5" rx="2.5"/><rect x="181" y="140" width="79" height="5" rx="2.5"/><rect x="159" y="167" width="106" height="5" rx="2.5"/></g>
      <circle cx="167" cy="117" r="6" fill="#646df0"/><path d="m164 117 2 2 4-5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <g transform="rotate(-9 292 173)"><rect x="272" y="152" width="43" height="43" rx="13" fill="#76e4c6"/><path d="m283 174 7 7 15-17" stroke="#195c53" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/></g>
    <path d="m94 60 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#b6c0ff"/>
    <path d="m327 48 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#89e5d1"/>
    <circle cx="77" cy="143" r="3" fill="#8f9afb"/><circle cx="328" cy="115" r="3" fill="#b6c0ff"/>
  </svg>;
}
