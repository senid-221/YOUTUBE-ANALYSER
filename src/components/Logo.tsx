export function BrandLogo({ showWordmark = true }: { showWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#0B1222" />
        <rect x="2" y="2" width="60" height="60" rx="12" stroke="#1E293B" strokeWidth="2.5" />
        <path d="M21 18L49 32L21 46V18Z" fill="url(#cp-logo-grad)" />
        <path d="M15 18H19V46H15V18Z" fill="#EF4444" />
        <circle cx="45" cy="18" r="4.5" fill="#3B82F6" />
        <defs>
          <linearGradient
            id="cp-logo-grad"
            x1="21"
            y1="18"
            x2="49"
            y2="46"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#3B82F6" />
            <stop offset="1" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
      </svg>
      {showWordmark && (
        <span className="font-semibold tracking-tight text-slate-100 text-base">
          CreatorPilot AI
        </span>
      )}
    </span>
  );
}
