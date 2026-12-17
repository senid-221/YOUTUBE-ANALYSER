import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

const sections = [
  {
    title: '1. Information we collect',
    body: [
      'Account information: information you provide when you register or contact support, such as your name, email address, and account identifiers.',
      'Google and YouTube information: when you choose to connect a Google account, we receive the profile information and the YouTube channel data permitted by the authorization screen. Depending on the permissions granted and the feature you use, this may include channel and video metadata, public channel information, analytics reports, audience and performance metrics, and account email.',
      'Content you submit: prompts, questions, channel URLs, video URLs, comments or other material you choose to submit for analysis.',
      'Technical information: basic request, device, browser, security and diagnostic logs needed to operate, protect and troubleshoot the service.'
    ]
  },
  {
    title: '2. How we use information',
    body: [
      'We use account information to create and secure your account, provide customer support, manage subscriptions and communicate important service notices.',
      'We use Google and YouTube data only to provide the features you request, such as displaying channel information, generating analytics reports, channel audits, SEO suggestions, content planning and related recommendations.',
      'Content you submit may be processed by the AI service providers configured for CreatorPilot AI (which may include OpenAI and Google Gemini) to generate the response or analysis you requested. We send only information needed for that request and do not authorize those providers to use Google user data for advertising.',
      'We use technical information to prevent abuse, maintain security, diagnose errors and improve reliability.'
    ]
  },
  {
    title: '3. Google API Services and YouTube data',
    body: [
      'CreatorPilot AI’s use and transfer to any other app of information received from Google APIs will comply with the Google API Services User Data Policy, including the Limited Use requirements.',
      'We do not sell Google user data. We do not use Google user data to serve advertisements, and we do not use it to build advertising profiles. We do not transfer Google user data except as needed to provide or improve user-facing features, for security, to comply with law, or with your consent.',
      'Human access to Google user data is restricted to what is necessary for support you request, security investigations, legal compliance, or other permitted purposes. We do not allow general staff access to connected channel data.',
      'You can disconnect CreatorPilot AI from your Google Account at any time using Google’s third-party connections page: https://myaccount.google.com/connections. Disconnecting stops future access through that authorization; it does not by itself submit a request to delete information already stored by CreatorPilot AI.'
    ]
  },
  {
    title: '4. Storage and security',
    body: [
      'We use access controls and reasonable technical and organizational safeguards designed to protect account information and connected YouTube data from unauthorized access, alteration, disclosure or loss.',
      'Where YouTube OAuth access or refresh tokens are stored in our database, they are encrypted using authenticated encryption. The encryption key is derived from a server-side secret and is not exposed to the browser. Never share your password, verification codes or private tokens with anyone.',
      'No internet transmission or storage system can be guaranteed to be completely secure. Please use a strong, unique password and keep your account credentials confidential.'
    ]
  },
  {
    title: '5. Sharing and service providers',
    body: [
      'We may process information through hosting, database, email delivery, payment, security and AI infrastructure providers that help us operate CreatorPilot AI. They may process information only to provide their services to us, subject to applicable contractual and legal protections.',
      'Some pages load an embedded popup widget provided by Elfsight. When the widget loads, Elfsight may process technical information such as IP address, operating system and browser type, and may use its elfsight_viewed_recently cookie to prevent repeated view counts. If you submit information through the widget, that information is shared with the website operator. See the Elfsight Privacy Policy at https://elfsight.com/privacy-policy/ and its cookie guidance at https://help.elfsight.com/article/418-elfsight-and-gdpr/.',
      'We may disclose information where required by law, to protect users or the service from fraud or security threats, or in connection with a business transfer. We do not sell personal information or Google user data.'
    ]
  },
  {
    title: '6. Retention and deletion',
    body: [
      'We keep account information while your account is active and for as long as reasonably necessary for the purposes described in this policy, including security, accounting and legal obligations.',
      'You may request deletion of your CreatorPilot AI account and associated stored information by emailing iremeairwanda@gmail.com from the email address associated with your account. Include “Account and data deletion request” in the subject. We may ask you to verify that you own the account before acting.',
      'We will delete or anonymize information that we no longer need, subject to information we must retain for legal, security, fraud-prevention or legitimate record-keeping purposes. Backups may take a limited period to expire.',
      'To stop Google authorization immediately, also remove CreatorPilot AI from https://myaccount.google.com/connections.'
    ]
  },
  {
    title: '7. Children’s privacy',
    body: [
      'CreatorPilot AI is not designed for children under 13, and we do not knowingly collect personal information from children under 13. If you believe a child has provided us personal information, contact us so we can review and take appropriate steps.'
    ]
  },
  {
    title: '8. Changes to this policy',
    body: [
      'We may update this policy when our service, technology or legal obligations change. We will post the revised version on this page and update the effective date. Continued use after an update means the revised policy applies to future use.'
    ]
  },
  {
    title: '9. Contact',
    body: [
      'For privacy questions, access or deletion requests, contact iremeairwanda@gmail.com.',
      'Service: CreatorPilot AI — https://citymarketbusiness.shop'
    ]
  }
];

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#070B14] text-slate-100">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-blue-300 hover:text-blue-200">
          <ArrowLeft className="w-4 h-4" /> Back to CreatorPilot AI
        </Link>
        <header className="mt-8 mb-10 border-b border-slate-800 pb-8">
          <div className="flex items-center gap-3 text-blue-300 mb-4">
            <ShieldCheck className="w-7 h-7" />
            <span className="text-sm font-semibold tracking-wide">CREATORPILOT AI · PRIVACY</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="text-slate-400 mt-3">Effective date: December 16, 2026</p>
          <p className="text-slate-300 mt-5 leading-relaxed">
            This Privacy Policy explains how CreatorPilot AI collects, uses, stores and protects information when you visit our website or use our YouTube connection and AI-powered creator tools. Please read it before connecting a Google account.
          </p>
        </header>
        <div className="space-y-9">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-xl font-semibold text-slate-100 mb-3">{section.title}</h2>
              <div className="space-y-3">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm sm:text-base text-slate-300 leading-7">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <footer className="mt-12 pt-6 border-t border-slate-800 text-sm text-slate-500">
          <Link to="/" className="text-blue-300 hover:text-blue-200">CreatorPilot AI home</Link>
        </footer>
      </div>
    </main>
  );
}
