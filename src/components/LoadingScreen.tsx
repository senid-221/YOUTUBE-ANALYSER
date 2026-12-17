import { Wrench, Settings2 } from 'lucide-react';
import { Classic } from './loading-ui/classic';

export function LoadingScreen({ message, detail }: { message: string; detail?: string }) {
  return (
    <main
      className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center px-6"
      role="status"
      aria-live="polite"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-blue-500/20 bg-[#0E1525] px-7 py-10 text-center shadow-2xl shadow-blue-950/30">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400 to-transparent" />
        <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-1 rounded-full border border-blue-400/20" />
          <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-blue-400 border-r-cyan-300 animate-spin" />
          <Wrench className="h-7 w-7 text-cyan-300 animate-[spin_3.5s_linear_infinite]" />
          <Settings2 className="absolute -right-0.5 -bottom-0.5 h-6 w-6 rounded-full bg-[#0E1525] p-1 text-blue-400 animate-[spin_2.4s_linear_infinite_reverse]" />
        </div>
        <div className="mb-3 flex items-center justify-center gap-2 text-blue-300">
          <Classic className="size-4" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.24em]">CreatorPilot AI</span>
        </div>
        <h1 className="text-lg font-semibold text-white">{message}</h1>
        {detail && <p className="mt-2 text-sm leading-relaxed text-slate-400">{detail}</p>}
        <div className="mx-auto mt-6 h-1 w-40 overflow-hidden rounded-full bg-slate-800">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-blue-500 to-cyan-300 animate-[loading-bar_1.5s_ease-in-out_infinite]" />
        </div>
        <style>{`@keyframes loading-bar { 0% { transform: translateX(-110%); } 100% { transform: translateX(210%); } }`}</style>
      </div>
    </main>
  );
}
