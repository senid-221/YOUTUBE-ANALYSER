import { useMemo, useState } from 'react';
import { Clock, Globe } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { analyzeUploadWindows, formatCompactNumber } from '../utils/analyticsLogic';

const TIMEZONES = [
  'Africa/Kigali',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Kolkata',
];

const CONFIDENCE_RW: Record<'high' | 'moderate' | 'low', string> = {
  high: 'Byizewe Cyane',
  moderate: 'Biringaniye',
  low: 'Bike',
};

const CONFIDENCE_EN: Record<'high' | 'moderate' | 'low', string> = {
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
};

const DAY_RW: Record<string, string> = {
  Sunday: 'Ku Cyumweru',
  Monday: 'Kuwa Mbere',
  Tuesday: 'Kuwa Kabiri',
  Wednesday: 'Kuwa Gatatu',
  Thursday: 'Kuwa Kane',
  Friday: 'Kuwa Gatanu',
  Saturday: 'Kuwa Gatandatu',
};

export default function UploadTimePage() {
  const { videos, profile, youtubeStatus, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [timeZone, setTimeZone] = useState(profile?.timezone || 'Africa/Kigali');

  const analysis = useMemo(() => analyzeUploadWindows(videos, timeZone), [videos, timeZone]);
  const noteText =
    videos.length === 0
      ? isEn
        ? 'No upload history is available yet. Connect your channel to calculate optimal publishing windows.'
        : 'Nta mateka y’igihe washyiriyeho amashusho araboneka. Huza shene yawe kugira ngo ubare amasaha meza.'
      : videos.length < 10
        ? isEn
          ? `Based on ${videos.length} recent uploads. Confidence improves once 15–20+ videos and YouTube Analytics are connected.`
          : `Bishingiye ku mashusho ${videos.length} yashyizweho. Icyizere cyiyongera iyo hari nibura amashusho 15–20 kandi YouTube Analytics ihujwe.`
        : isEn
          ? `Calculated from ${videos.length} uploaded videos using timezone ${timeZone}.`
          : `Byabazwe hashingiwe ku mashusho ${videos.length} yashyizweho hakurikijwe isaha ya ${timeZone}.`;

  return (
    <AppShell
      title={isEn ? 'Best Upload Times' : 'Igihe Cyiza cyo Gushyiraho Amashusho'}
      subtitle={
        isEn
          ? 'Optimal days and hours to publish based on your channel’s video history.'
          : 'Iminsi n’amasaha byiza byo gushyiraho amashusho hashingiwe ku mateka ya shene yawe.'
      }
      action={
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-400" />
          <select
            aria-label={isEn ? 'Select timezone' : "Hitamo isaha y'igihugu"}
            value={timeZone}
            onChange={(e) => setTimeZone(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#0E1525] border border-slate-700 text-xs text-slate-200"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <div className="mb-6 p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 text-xs text-slate-300 leading-relaxed">
        <strong className="text-slate-100">{isEn ? 'Note:' : 'Icyitonderwa:'}</strong> {noteText}{' '}
        {!youtubeStatus.connected &&
          (isEn
            ? 'Live audience active-hour heatmaps require connecting YouTube Analytics OAuth.'
            : 'Kureba amasaha abareba bari kuri YouTube ako kanya bisaba ko uhuza konti yawe ya YouTube Analytics.')}
      </div>

      {analysis.recommendations.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
          <Clock className="w-7 h-7 text-blue-400 mx-auto" />
          <div className="text-sm font-medium text-slate-100">
            {isEn ? 'No Video History Available' : 'Nta mateka y’amashusho araboneka'}
          </div>
          <p className="text-xs text-slate-400">
            {isEn
              ? 'Connect your YouTube channel or look up a public channel to calculate optimal upload times.'
              : 'Huza shene yawe ya YouTube cyangwa ushakishirize shene rusange kugira ngo ubare amasaha meza.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 overflow-x-auto">
            <h2 className="text-base font-semibold text-slate-100 mb-4">
              {isEn
                ? `Best Publishing Windows (${timeZone})`
                : `Amasaha Meza yo Gushyiraho (${timeZone})`}
            </h2>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">{isEn ? 'Day' : 'Umunsi'}</th>
                  <th className="py-2.5 px-3 font-medium">{isEn ? 'Window' : 'Isaha'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {isEn ? 'Avg Views' : 'Impuzandengo ya Views'}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {isEn ? 'Videos' : 'Amashusho'}
                  </th>
                  <th className="py-2.5 pl-3 font-medium text-right">
                    {isEn ? 'Confidence' : 'Icyizere'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analysis.recommendations.map((rec, idx) => {
                  const dayLabel = isEn
                    ? rec.dayOfWeek
                    : DAY_RW[rec.dayOfWeek] || rec.dayOfWeek;
                  return (
                    <tr key={`${rec.dayOfWeek}-${rec.hourRange}`} className="hover:bg-slate-800/25">
                      <td className="py-3 pr-4 font-medium text-slate-100">
                        {idx === 0 ? `${dayLabel} (${isEn ? 'Best' : 'Byiza'})` : dayLabel}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                        {rec.hourRange}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-100">
                        {formatCompactNumber(rec.avgViews)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400">
                        {rec.sampleSize}
                      </td>
                      <td className="py-3 pl-3 text-right text-xs">
                        <span
                          className={
                            rec.confidence === 'high'
                              ? 'text-emerald-400'
                              : rec.confidence === 'moderate'
                                ? 'text-blue-400'
                                : 'text-slate-400'
                          }
                        >
                          {isEn ? CONFIDENCE_EN[rec.confidence] : CONFIDENCE_RW[rec.confidence]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Top Weekly Publishing Slots' : 'Iminsi Yatoranyijwe mu Cyumweru'}
            </h2>
            <p className="text-xs text-slate-400">
              {isEn
                ? 'Upload 1–2 hours before the peak window so YouTube finishes HD processing and indexing.'
                : 'Shyiraho ishusho isaha 1–2 mbere y’igihe cyiza kugira ngo YouTube ibanze itunganye ireme n’ubushakashatsi.'}
            </p>
            <div className="space-y-3">
              {analysis.recommendations.slice(0, 3).map((rec, i) => (
                <div
                  key={`${rec.dayOfWeek}-${rec.hourRange}-cal`}
                  className="p-3.5 rounded-lg bg-[#070B14] border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-slate-400">
                      {isEn ? `Slot 0${i + 1}` : `Umwanya wa 0${i + 1}`}
                    </div>
                    <div className="text-sm font-medium text-slate-100 mt-0.5">
                      {isEn ? rec.dayOfWeek : DAY_RW[rec.dayOfWeek] || rec.dayOfWeek}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono tabular-nums text-blue-400">{rec.hourRange}</div>
                    <div className="text-xs text-slate-400">{timeZone}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
