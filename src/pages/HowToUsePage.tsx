import { BookOpen, CircleHelp, ExternalLink, ShieldCheck, Youtube } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';

export default function HowToUsePage() {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const steps = isEn
    ? [
        { title: 'Sign in securely', body: 'Use Continue with Google to access your CreatorPilot workspace. Your Google password is never requested or stored by CreatorPilot.' },
        { title: 'Connect your YouTube channel', body: 'Open My Channels and choose Connect YouTube. Review the Google consent screen and grant read-only access needed for channel and analytics data.' },
        { title: 'Run your first analysis', body: 'Open AI Channel Analysis, select your connected channel, and start an audit. Results depend on the data YouTube makes available to your account.' },
        { title: 'Use the specialist tools', body: 'Use Reused Content for originality risk checks, Copyright Center for case organization and draft guidance, and Growth, SEO, Thumbnail and Upload Timing tools to improve your workflow.' },
        { title: 'Save and review your work', body: 'Reports, content plans, competitors, notifications and settings belong to your workspace. Return to their sections from this menu.' },
        { title: 'Change the language', body: 'Use the RW / EN switch in the top bar. The interface and supported AI responses follow the selected language.' },
      ]
    : [
        { title: 'Injira mu buryo bwizewe', body: 'Koresha Komeza na Google winjire muri CreatorPilot. CreatorPilot ntigusaba cyangwa ngo ibike ijambobanga rya Google.' },
        { title: 'Huza shene ya YouTube', body: 'Fungura Shene Zanjye uhitemo Huza YouTube. Reba uruhushya Google igusaba, wemere gusoma amakuru ya shene na analytics.' },
        { title: 'Tangira isesengura', body: 'Fungura Isesengura rya Shene, hitamo shene wahuje, utangize audit. Ibisubizo bishingira ku makuru YouTube yemereye konti yawe kubona.' },
        { title: 'Koresha ibikoresho byihariye', body: 'Koresha Amashusho Yasubiwemo kugenzura ibyago byo gusubiramo content, Copyright Center kubika no gutegura inyandiko z’ibibazo, na Growth, SEO, Thumbnail n’Igihe cyo Gushyiraho mu kunoza imikorere.' },
        { title: 'Bika kandi usubire ku byo wakoze', body: 'Raporo, gahunda y’ibikorwa, abo muhanganye, imenyesha n’igenamiterere bibikwa muri workspace yawe. Bigeraho ukoresheje iyi menu.' },
        { title: 'Hindura ururimi', body: 'Koresha buto ya RW / EN iri hejuru. Imigaragarire n’ibisubizo bya AI bishyigikiwe bihinduka hakurikijwe ururimi wahisemo.' },
      ];
  return (
    <AppShell
      title={isEn ? 'How to Use CreatorPilot' : 'Uko Wakoresha CreatorPilot'}
      subtitle={isEn ? 'A guide to using your creator workspace and its tools.' : 'Uko wakoresha ibikoresho bya CreatorPilot mu gusesengura no kunoza content yawe.'}
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <BookOpen className="mt-1 h-5 w-5 shrink-0 text-blue-300" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100">{isEn ? 'Your quick-start path' : 'Intambwe zo gutangira'}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-300">{isEn ? 'Complete the steps below in order. Connect a channel before requesting private analytics.' : 'Kurikirana izi ntambwe. Banza uhuze shene mbere yo gusaba analytics yihariye.'}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/channels/analyzer" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">{isEn ? 'Open AI Analysis' : 'Fungura AI Analysis'}</Link>
                <Link to="/channels" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">{isEn ? 'Connect a Channel' : 'Huza Shene'}</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {steps.map((step, index) => (
            <article key={step.title} className="min-w-0 rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-sm font-bold text-blue-300">{index + 1}</div>
              <h3 className="text-sm font-semibold text-slate-100">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{step.body}</p>
            </article>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <article className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
            <div className="flex items-center gap-2"><Youtube className="h-5 w-5 text-red-300" /><h2 className="text-sm font-semibold text-slate-100">{isEn ? 'What the APIs can really do' : 'Ibyo APIs zishobora gukora koko'}</h2></div>
            <p className="mt-2 text-sm leading-6 text-slate-400">{isEn ? 'YouTube Data API provides public channel/video data. YouTube Analytics provides private metrics only after the channel owner grants OAuth consent. AI analysis is generated from the available evidence.' : 'YouTube Data API itanga amakuru rusange ya channel na video. YouTube Analytics itanga imibare yihariye ari uko nyirayo yemeye OAuth. Gemini ikora isesengura ishingiye ku bimenyetso biboneka.'}</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
            <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-300" /><h2 className="text-sm font-semibold text-slate-100">{isEn ? 'Important limitations' : 'Iby’ingenzi ugomba kumenya'}</h2></div>
            <p className="mt-2 text-sm leading-6 text-slate-400">{isEn ? 'No API reveals YouTube’s private recommendation algorithm or the complete Content ID matching database. Reused-content checks are risk assessments, not legal or guaranteed decisions. Copyright drafts do not guarantee claim or strike removal.' : 'Nta API itanga algorithm y’ibanga ya YouTube cyangwa database yose ya Content ID. Igenzura rya reused content ni isuzuma ry’ibyago, si umwanzuro w’amategeko cyangwa garanti. Inyandiko za copyright ntizemeza ko claim cyangwa strike bizakurwaho.'}</p>
          </article>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
          <div className="flex items-center gap-2"><CircleHelp className="h-5 w-5 text-blue-300" /><h2 className="text-sm font-semibold text-slate-100">{isEn ? 'Need help?' : 'Ukeneye ubufasha?'}</h2></div>
          <p className="mt-2 text-sm leading-6 text-slate-400">{isEn ? 'If a feature fails, check Settings and the API health status first. Missing credentials or missing Google consent can prevent a real API response.' : 'Iyo igikoresho kidakora, banza urebe Settings na API health status. Credentials zibura cyangwa uruhushya rwa Google rutatanzwe bishobora kubuza API gusubiza.'}</p>
          <Link to="/settings" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-300 hover:text-blue-200">{isEn ? 'Open Settings' : 'Fungura Igenamiterere'} <ExternalLink className="h-4 w-4" /></Link>
        </section>
      </div>
    </AppShell>
  );
}
