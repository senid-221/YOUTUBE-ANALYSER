export function BrandLogo({ showWordmark = true }: { showWordmark?: boolean }) {
  return (
    <span className="inline-flex min-w-0 shrink-0 items-center gap-2.5">
      <svg width="36" height="36" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="shrink-0">
        <defs>
          <linearGradient id="cp-bars" x1="14" y1="18" x2="49" y2="52" gradientUnits="userSpaceOnUse">
            <stop stopColor="#35E5FF" /><stop offset="0.55" stopColor="#287BFF" /><stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
          <linearGradient id="cp-arrow" x1="13" y1="50" x2="51" y2="15" gradientUnits="userSpaceOnUse">
            <stop stopColor="#22D3EE" /><stop offset="0.58" stopColor="#38BDF8" /><stop offset="1" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill="#08152D" />
        <rect x="1" y="1" width="62" height="62" rx="17" stroke="#28466F" strokeOpacity=".8" />
        <rect x="12" y="35" width="7" height="15" rx="2.5" fill="url(#cp-bars)" />
        <rect x="23" y="28" width="7" height="22" rx="2.5" fill="url(#cp-bars)" />
        <rect x="34" y="21" width="7" height="29" rx="2.5" fill="url(#cp-bars)" />
        <path d="M10 48.5C20 47 27 41 35 33.5C40 28.8 45 23.5 51 17" stroke="url(#cp-arrow)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M41.5 17H51V26.5" stroke="#8BE9FF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M49 7.5L50.7 11.3L54.5 13L50.7 14.7L49 18.5L47.3 14.7L43.5 13L47.3 11.3L49 7.5Z" fill="#B9A5FF" />
      </svg>
      {showWordmark && (
        <span className="truncate text-base font-bold tracking-tight text-slate-100">
          CreatorPilot <span className="bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">AI</span>
        </span>
      )}
    </span>
  );
}
