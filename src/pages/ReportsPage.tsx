import { useState } from 'react';
import { Download, FileBarChart } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactNumber } from '../utils/analyticsLogic';

export default function ReportsPage() {
  const {
    activeChannel,
    audits,
    originalityReports,
    seoGenerations,
    copyrightCases,
    youtubeStatus,
    aiLanguage,
  } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const buildReportMarkdown = () => {
    const label = isEn
      ? cadence === 'daily'
        ? 'Daily Briefing'
        : cadence === 'weekly'
          ? 'Weekly Report'
          : 'Monthly Report'
      : cadence === 'daily'
        ? 'Incamake y’Umunsi'
        : cadence === 'weekly'
          ? 'Raporo y’Icyumweru'
          : 'Raporo y’Ukwezi';

    const dataSource = youtubeStatus.connected
      ? 'YouTube Data & Analytics API (Live)'
      : activeChannel
        ? isEn
          ? 'YouTube Data API v3 (Public)'
          : 'YouTube Data API v3 (Rusange)'
        : isEn
          ? 'No channel connected'
          : 'Nta shene irahuzwa';

    if (isEn) {
      return [
        `# CreatorPilot AI — ${label}`,
        activeChannel
          ? `Channel: ${activeChannel.title} (${activeChannel.handle})`
          : 'Channel: None connected',
        `Data Source: ${dataSource}`,
        `Generated At: ${new Date().toISOString()}`,
        '',
        '## Key Channel Metrics',
        `- Subscribers: ${activeChannel ? formatCompactNumber(activeChannel.subscriberCount) : '—'}`,
        `- Total Views: ${activeChannel ? formatCompactNumber(activeChannel.viewCount) : '—'}`,
        `- Published Videos: ${activeChannel ? activeChannel.videoCount : '—'}`,
        `- AI Health Score: ${activeChannel ? `${activeChannel.healthScore}/100` : '—'}`,
        '',
        '## Protection & SEO Summary',
        `- Reused Content Inspections: ${originalityReports.length}`,
        `- Active Copyright Cases: ${copyrightCases.filter((c) => c.status !== 'resolved').length}`,
        `- Saved SEO Bundles: ${seoGenerations.length}`,
        `- Saved AI Audits: ${audits.length}`,
      ].join('\n');
    }

    return [
      `# CreatorPilot AI — ${label}`,
      activeChannel
        ? `Shene: ${activeChannel.title} (${activeChannel.handle})`
        : 'Shene: Ntayo irahuzwa',
      `Inkomoko y’Amakuru: ${dataSource}`,
      `Yakozwe ku wa: ${new Date().toISOString()}`,
      '',
      '## Imibare y’Ingenzi',
      `- Abiyandikishije (Subscribers): ${activeChannel ? formatCompactNumber(activeChannel.subscriberCount) : '—'}`,
      `- Abarebye Bose (Views): ${activeChannel ? formatCompactNumber(activeChannel.viewCount) : '—'}`,
      `- Amashusho Yashyizweho: ${activeChannel ? activeChannel.videoCount : '—'}`,
      `- Amanota ya AI: ${activeChannel ? `${activeChannel.healthScore}/100` : '—'}`,
      '',
      '## Kurinda Shene & SEO',
      `- Amasuzuma ya Reused Content: ${originalityReports.length}`,
      `- Ibirego bya Copyright Bikiri Gukurikiranwa: ${copyrightCases.filter((c) => c.status !== 'resolved').length}`,
      `- Ibipfunyika bya SEO Byabitswe: ${seoGenerations.length}`,
      `- Raporo za AI Zabitswe: ${audits.length}`,
    ].join('\n');
  };

  const handleExport = () => {
    const md = buildReportMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `creatorpilot-${cadence}-${isEn ? 'report' : 'raporo'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title={isEn ? 'Reports & Briefings' : 'Raporo & Incamake'}
      subtitle={
        isEn
          ? 'Daily, weekly, and monthly executive summaries for your channel.'
          : 'Incamake ya buri munsi, buri cyumweru, na buri kwezi kuri shene yawe.'
      }
      action={
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isEn ? 'Download Report (.md)' : 'Kuramo Raporo (.md)'}</span>
        </button>
      }
    >
      <div className="mb-6 flex items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-slate-800 w-fit">
        {(
          [
            { id: 'daily', label: isEn ? 'Daily' : 'Buri Munsi' },
            { id: 'weekly', label: isEn ? 'Weekly' : 'Buri Cyumweru' },
            { id: 'monthly', label: isEn ? 'Monthly' : 'Buri Kwezi' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCadence(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              cadence === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
          <div className="flex items-center gap-2">
            <FileBarChart className="w-5 h-5 text-blue-400" />
            <h2 className="text-base font-semibold text-slate-100">
              {isEn
                ? cadence === 'daily'
                  ? 'Daily Briefing'
                  : cadence === 'weekly'
                    ? 'Weekly Report'
                    : 'Monthly Report'
                : cadence === 'daily'
                  ? 'Incamake y’Umunsi'
                  : cadence === 'weekly'
                    ? 'Raporo y’Icyumweru'
                    : 'Raporo y’Ukwezi'}
            </h2>
          </div>

          <pre className="p-4 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-mono leading-relaxed">
            {buildReportMarkdown()}
          </pre>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              {isEn ? 'Saved Channel Audits' : 'Isesengura rya Shene Ryabitswe'}
            </h3>
            {audits.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Run an audit in Channel Analyzer to store reports here.'
                  : 'Kora isesengura muri "Isesengura rya Shene" kugira ngo ribikwe hano.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-800/80 text-xs">
                {audits.map((a) => (
                  <li key={a.id} className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-200 truncate">{a.channelTitle}</span>
                    <span className="font-mono tabular-nums text-blue-400">{a.overallScore}/100</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              {isEn ? 'Recent SEO Bundles' : 'SEO Iheruka Gukorwa'}
            </h3>
            {seoGenerations.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Use SEO Studio to generate and save metadata packs here.'
                  : 'Koresha Sitidiyo ya SEO kugira ngo ibipfunyika byawe bibikwe hano.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-800/80 text-xs">
                {seoGenerations.slice(0, 5).map((s) => (
                  <li key={s.id} className="py-2.5">
                    <div className="text-slate-200 truncate">{s.topic}</div>
                    <div className="text-slate-400">
                      {isEn ? 'Keyword:' : 'Ijambo:'} {s.primaryKeyword}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
