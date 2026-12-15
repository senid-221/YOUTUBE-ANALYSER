import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [copied, setCopied] = useState(false);
  const resolvedLabel = label ?? (isEn ? 'Copy' : 'Koporora');
  const copiedText = isEn ? 'Copied' : 'Byakoporowe';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
      aria-label={copied ? copiedText : `${isEn ? 'Copy' : 'Koporora'} ${resolvedLabel}`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{copiedText}</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5 text-slate-400" />
          <span>{resolvedLabel}</span>
        </>
      )}
    </button>
  );
}
