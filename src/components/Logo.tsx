export function BrandLogo({ showWordmark = true }: { showWordmark?: boolean }) {
  return (
    <span className="inline-flex min-w-0 shrink-0 items-center gap-2.5">
      <img
        src="/a_clean_modern_vector_style_app_logo_graphic_on_a.png"
        alt="CreatorPilot AI"
        width={40}
        height={40}
        className="h-10 w-10 shrink-0 object-contain"
      />
      {showWordmark && (
        <span className="truncate text-base font-bold tracking-tight text-slate-100">
          CreatorPilot <span className="bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">AI</span>
        </span>
      )}
    </span>
  );
}
