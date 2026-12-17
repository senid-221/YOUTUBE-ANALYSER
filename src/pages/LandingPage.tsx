import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Clock,
  Flame,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { BilingualPillToggle } from '../components/BilingualPillToggle';
import { BrandLogo } from '../components/Logo';
import { ElfsightPopup } from '../components/ElfsightPopup';
import { useWorkspace } from '../context/WorkspaceContext';

const CAPABILITIES = [
  {
    icon: Activity,
    titleRw: 'Isesengura rya Shene n’Amashusho',
    titleEn: 'Channel & Video Analytics',
    descRw:
      'Reba uko abiyandikisha biyongera, CTR, igihe abantu bamara bareba amashusho, na raporo yuzuye ya AI ishingiye ku mibare ya YouTube.',
    descEn:
      'Track subscriber growth, CTR, watch time retention, and complete AI audits grounded in real YouTube metrics.',
  },
  {
    icon: ShieldAlert,
    titleRw: 'Kugenzura Amashusho Yasubiwemo',
    titleEn: 'Reused Content Risk Detector',
    descRw:
      'Suzuma imiterere y’amashusho, inyandiko, n’umwimerere mbere yo gusaba kwinjiza amafaranga kuri YouTube.',
    descEn:
      'Audit repetitive metadata, transcripts, and transformative originality before YouTube Partner Program monetization review.',
  },
  {
    icon: ShieldCheck,
    titleRw: 'Gukemura Ibibazo bya Copyright',
    titleEn: 'Copyright & Claim Resolution',
    descRw:
      'Sobanukirwa itandukaniro rya Content ID na Copyright Strike, tegura ibimenyetso, unatunganye inyandiko yo gusaba uburenganzira.',
    descEn:
      'Distinguish Content ID claims from DMCA strikes, organize licensing evidence, and draft clear dispute letters.',
  },
  {
    icon: SearchCheck,
    titleRw: 'Sitidiyo ya SEO na Thumbnail',
    titleEn: 'AI SEO & Thumbnail Studio',
    descRw:
      'Kora imitwe ikurura abantu itabeshya, ubusobanuro bunonosoye, tags, chapters, na gahunda ya thumbnail.',
    descEn:
      'Generate high-clarity non-clickbait titles, structured descriptions, search tags, chapters, and 16:9 thumbnail concepts.',
  },
  {
    icon: Clock,
    titleRw: 'Amasaha Meza yo Gushyiraho Amashusho',
    titleEn: 'Optimal Upload Timing',
    descRw:
      'Menya iminsi n’amasaha abareba shene yawe baba baboneka cyane, unamenye impamvu amashusho amwe atagera kure.',
    descEn:
      'Identify the strongest publishing days and hours for your audience and diagnose impressions or retention drop-offs.',
  },
  {
    icon: Flame,
    titleRw: 'Ibigezweho n’Abo Muhanganye',
    titleEn: 'Live Trends & Competitors',
    descRw:
      'Kurikirana ibigezweho mu cyiciro cyawe, amakuru mashya ya YouTube, n’imikorere y’abo muhanganye.',
    descEn:
      'Monitor rising niche topics, official YouTube updates, and competitor publishing cadence with content gap insights.',
  },
];

export default function LandingPage() {
  const { user, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B14]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-16 px-3 sm:px-6 flex items-center justify-between gap-2">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <BilingualPillToggle compact />
            <Link
              to={user ? '/dashboard' : '/login'}
              className={`${user ? 'inline-flex' : 'hidden sm:inline-flex'} px-3.5 sm:px-4 py-2 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0`}
            >
              {user ? (isEn ? 'Dashboard' : 'Ahabanza') : isEn ? 'Sign In' : 'Injira'}
            </Link>
            {!user && (
              <Link
                to="/register"
                className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs sm:text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                {isEn ? (
                  <>
                    <span className="sm:hidden">Sign Up</span>
                    <span className="hidden sm:inline">Create Account</span>
                  </>
                ) : (
                  'Fungura Konti'
                )}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-20">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium text-blue-400">
                {isEn
                  ? 'YouTube Growth & Channel Protection Platform'
                  : 'Urubuga rwo Guteza Imbere no Kurinda Shene ya YouTube'}
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.12]">
                {isEn
                  ? 'Grow your YouTube channel and protect every upload.'
                  : 'Teza imbere shene yawe ya YouTube kandi urinde buri shusho.'}
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                {isEn
                  ? 'CreatorPilot AI combines real YouTube analytics with bilingual AI intelligence to audit channels, prevent reused-content issues, sharpen SEO, and boost views.'
                  : 'CreatorPilot AI ihuza imibare nyayo ya YouTube n’ubuhanga bwa AI kugira ngo isesengure shene, irinde ibibazo by’uburenganzira (copyright), inoze SEO, kandi yongere umubare w’abareba amashusho yawe.'}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors whitespace-nowrap"
                >
                  <span>
                    {user
                      ? isEn
                        ? 'Open Workspace'
                        : 'Injira mu Rubuga'
                      : isEn
                        ? 'Get Started'
                        : 'Tangira Nonaha'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!user && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <span>{isEn ? 'Continue with Google' : 'Injira na Google'}</span>
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-800 bg-[#0E1525]">
                <img
                  src="/src/assets/images/hero_creator_studio_1797348138260.jpg"
                  alt={
                    isEn
                      ? 'YouTube creator studio setup with camera, microphone, and dual monitors'
                      : "Sitidiyo y'umuremyi wa YouTube ifite kamera, mikoro, na mudasobwa ebyiri"
                  }
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/30 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
                  <span>CreatorPilot AI</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {isEn ? 'All Tools in Menu' : 'Ibikoresho byose muri Menu'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="capabilities" className="border-t border-slate-800/80 bg-[#0A101E]/60 py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-semibold text-slate-50">
                {isEn ? 'Core intelligence inside your menu' : 'Ibikoresho by’ingenzi muri menu yawe'}
              </h2>
              <p className="text-slate-400 mt-2 text-base">
                {isEn
                  ? 'Once signed in, all channel growth, AI protection, SEO, and billing tools live cleanly in one organized menu.'
                  : 'Nyuma yo kwinjira, ibikoresho byose byo gucunga shene, SEO, no kwishyura biboneka muri menu imwe itunganye.'}
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.titleEn}
                    className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3"
                  >
                    <Icon className="w-5 h-5 text-blue-400" />
                    <h3 className="text-base font-semibold text-slate-100">
                      {isEn ? cap.titleEn : cap.titleRw}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {isEn ? cap.descEn : cap.descRw}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <ElfsightPopup />

      <footer className="border-t border-slate-800/80 py-7 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span>
            {isEn
              ? 'CreatorPilot AI · YouTube Growth & Channel Protection'
              : 'CreatorPilot AI · Guteza Imbere no Kurinda Shene ya YouTube'}
          </span>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-slate-200">
              {isEn ? 'Sign In' : 'Injira'}
            </Link>
            <Link to="/register" className="hover:text-slate-200">
              {isEn ? 'Create Account' : 'Fungura Konti'}
            </Link>
            <Link to="/privacy-policy" className="hover:text-slate-200">
              {isEn ? 'Privacy Policy' : 'Amabwiriza y’Ibanga'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
