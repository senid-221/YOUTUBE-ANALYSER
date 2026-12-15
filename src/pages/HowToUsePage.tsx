import { BookOpen, CircleHelp, ExternalLink, KeyRound, ShieldCheck, Youtube } from 'lucide-react';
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
  const setup = isEn
    ? [
        ['DATABASE_URL', 'Neon PostgreSQL connection string. Keep it server-side and private.'],
        ['GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET', 'Google Cloud OAuth web-client credentials for sign-in and YouTube consent.'],
        ['GOOGLE_CALLBACK_URL', 'https://YOUR-DOMAIN/auth/callback'],
        ['GEMINI_API_KEY', 'Enables real Gemini-powered analysis and writing tools.'],
        ['YOUTUBE_API_KEY', 'Used for public YouTube Data API lookups; private channel analytics still require user OAuth.'],
        ['SESSION_SECRET / ENCRYPTION_KEY', 'Protect application sessions and stored OAuth tokens.'],
        ['APP_URL', 'Your public Hostinger domain, including https://.'],
      ]
    : [
        ['DATABASE_URL', 'Aderesi yo guhuza Neon PostgreSQL. Igomba kuguma kuri server, ntishyirwe muri frontend.'],
        ['GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET', 'Credentials za Google Cloud OAuth Web Application zo kwinjira no guhuza YouTube.'],
        ['GOOGLE_CALLBACK_URL', 'https://YOUR-DOMAIN/auth/callback'],
        ['GEMINI_API_KEY', 'Ifungura isesengura n’ibikoresho byo kwandika bikoresha Gemini nyayo.'],
        ['YOUTUBE_API_KEY', 'Ikoreshwa mu gushaka amakuru rusange ya YouTube; analytics yihariye isaba OAuth y’ukoresha.'],
        ['SESSION_SECRET / ENCRYPTION_KEY', 'Birinda sessions n’amakuru ya OAuth abitswe.'],
        ['APP_URL', 'URL ya domain yawe iri kuri Hostinger, itangizwa na https://.'],
      ];

  return (
    <AppShell
      title={isEn ? 'How to Use CreatorPilot' : 'Uko Wakoresha CreatorPilot'}
      subtitle={isEn ? 'A practical guide to setup, analysis, and every workspace tool.' : 'Amabwiriza yo gutegura konti, gukora isesengura no gukoresha ibikoresho byose.'}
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

        <section className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-300" />
            <h2 className="text-base font-semibold text-slate-100">{isEn ? 'Hostinger deployment settings' : 'Igenamiterere rya deployment kuri Hostinger'}</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg bg-slate-900/70 p-3"><p className="font-semibold text-slate-100">Framework</p><p className="mt-1 text-slate-400">Vite + Express (Node.js Web App)</p></div>
            <div className="rounded-lg bg-slate-900/70 p-3"><p className="font-semibold text-slate-100">Node.js</p><p className="mt-1 text-slate-400">22.x or 24.x</p></div>
            <div className="rounded-lg bg-slate-900/70 p-3"><p className="font-semibold text-slate-100">Build command</p><code className="mt-1 block break-all text-blue-200">bun run build</code></div>
            <div className="rounded-lg bg-slate-900/70 p-3"><p className="font-semibold text-slate-100">Start / entry file</p><code className="mt-1 block break-all text-blue-200">node server.js</code><code className="mt-1 block break-all text-blue-200">server.js</code></div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-400">{isEn ? 'Choose Node.js runtime and Bun package manager if Hostinger detects bun.lock. The app listens on the PORT supplied by Hostinger. Use the Hostinger Node.js Web App deployment flow, not a static-only upload.' : 'Hitamo Node.js runtime na Bun package manager niba Hostinger ibonye bun.lock. App yumva PORT itangwa na Hostinger. Koresha uburyo bwa Node.js Web App, ntukore static-only upload.'}</p>
          <div className="mb-4 mt-6 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-300" />
            <h2 className="text-base font-semibold text-slate-100">{isEn ? 'Hostinger setup: environment variables' : 'Igenamiterere: Environment variables za Hostinger'}</h2>
          </div>
          <div className="space-y-3">
            {setup.map(([name, description]) => (
              <div key={name} className="grid min-w-0 grid-cols-1 gap-1 border-b border-slate-800 pb-3 last:border-0 last:pb-0 sm:grid-cols-[minmax(190px,0.8fr)_minmax(0,1.2fr)] sm:gap-4">
                <code className="break-all text-xs font-semibold text-blue-200">{name}</code>
                <p className="text-sm leading-6 text-slate-400">{description}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200">{isEn ? 'Never paste secrets into chat, frontend code, or GitHub. Set them in Hostinger → Websites → your Node.js app → Environment variables. The callback URL must exactly match the authorized redirect URI in Google Cloud.' : 'Ntushyire secrets muri chat, frontend cyangwa GitHub. Zishyire muri Hostinger → Websites → Node.js app yawe → Environment variables. Callback URL igomba guhura neza na redirect URI yemerewe muri Google Cloud.'}</p>
        </section>

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <article className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
            <div className="flex items-center gap-2"><Youtube className="h-5 w-5 text-red-300" /><h2 className="text-sm font-semibold text-slate-100">{isEn ? 'What the APIs can really do' : 'Ibyo APIs zishobora gukora koko'}</h2></div>
            <p className="mt-2 text-sm leading-6 text-slate-400">{isEn ? 'YouTube Data API provides public channel/video data. YouTube Analytics provides private metrics only after the channel owner grants OAuth consent. Gemini generates analysis from the available evidence.' : 'YouTube Data API itanga amakuru rusange ya channel na video. YouTube Analytics itanga imibare yihariye ari uko nyirayo yemeye OAuth. Gemini ikora isesengura ishingiye ku bimenyetso biboneka.'}</p>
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
