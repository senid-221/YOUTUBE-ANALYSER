import { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';

export function BilingualPillToggle({ compact = false }: { compact?: boolean }) {
  const { aiLanguage, toggleAiLanguage } = useWorkspace();
  const [toggleCount, setToggleCount] = useState(0);
  const isEnglish = aiLanguage === 'en';

  const handleToggle = () => {
    setToggleCount((c) => c + 1);
    void toggleAiLanguage();
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isEnglish}
      aria-label={
        isEnglish
          ? 'AI language: English. Switch left to Kinyarwanda.'
          : 'Ururimi rwa AI: Kinyarwanda. Kanda uhindure mu Cyongereza.'
      }
      title={isEnglish ? 'AI Language: English (Right)' : 'Ururimi rwa AI: Kinyarwanda (Left)'}
      data-testid="bilingual-ai-toggle"
      data-language={aiLanguage}
      onClick={handleToggle}
      className={`group inline-flex items-center rounded-full bg-[#0E1525] border border-slate-700/90 hover:border-blue-500/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors cursor-pointer select-none shrink-0 whitespace-nowrap ${
        compact ? 'gap-1.5 px-2 py-1' : 'gap-2 px-2.5 py-1.5'
      }`}
    >
      {!compact && (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 hidden sm:inline">
          AI
        </span>
      )}

      <span
        className={`text-[11px] font-semibold tracking-wide transition-colors duration-200 ${
          !isEnglish ? 'text-slate-50' : 'text-slate-400'
        }`}
      >
        RW
      </span>

      <span
        aria-hidden="true"
        data-testid="bilingual-pill-track"
        className={`relative w-12 h-6 rounded-full p-0.5 flex items-center overflow-hidden transition-colors duration-300 ${
          isEnglish
            ? 'bg-gradient-to-r from-blue-600 to-indigo-500 shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]'
            : 'bg-gradient-to-r from-slate-700 to-slate-600 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]'
        }`}
      >
        <span
          data-testid="bilingual-pill-slider"
          className={`block w-5 h-5 will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            isEnglish ? 'translate-x-6' : 'translate-x-0'
          }`}
        >
          <span
            key={toggleCount}
            data-testid="bilingual-pill-dot"
            className={`block w-5 h-5 rounded-full bg-white shadow-[0_1px_6px_rgba(255,255,255,0.65)] group-active:scale-x-125 group-active:scale-y-90 transition-transform ${
              toggleCount > 0 ? 'animate-pill-fluid' : ''
            }`}
          />
        </span>
      </span>

      <span
        className={`text-[11px] font-semibold tracking-wide transition-colors duration-200 ${
          isEnglish ? 'text-blue-300' : 'text-slate-400'
        }`}
      >
        EN
      </span>
    </button>
  );
}
