import { Compass, MessageCircle, CircleHelp, ShieldCheck, Youtube } from 'lucide-react';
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
            <Compass className="mt-1 h-7 w-7 shrink-0 text-white" />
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

        <section className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
          <div className="flex items-center gap-3"><CircleHelp className="h-7 w-7 text-white" /><h2 className="text-sm font-semibold text-slate-100">{isEn ? 'Need help?' : 'Ukeneye ubufasha?'}</h2></div>
          <p className="mt-2 text-sm leading-6 text-slate-300">{isEn ? 'Contact the Admin directly on WhatsApp for assistance.' : 'Ukeneye ubufasha? Vugana na Admin kuri WhatsApp.'}</p>
          <a href="https://wa.me/250791537354" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-slate-200">
            <MessageCircle className="h-6 w-6 text-slate-950" />
            {isEn ? 'Chat with Admin on WhatsApp' : 'Andikira Admin kuri WhatsApp'}
            <span className="ml-1 font-mono">+250 791 537 354</span>
          </a>
        </section>
      </div>
    </AppShell>
  );
}
