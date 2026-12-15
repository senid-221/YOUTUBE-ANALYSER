import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CreditCard, ExternalLink, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

function isTrustedStripeUrl(url: string): boolean {
  return (
    url.startsWith('https://checkout.stripe.com/') ||
    url.startsWith('https://billing.stripe.com/')
  );
}

export default function BillingPage() {
  const { billingStatus, refreshBillingStatus, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [searchParams, setSearchParams] = useSearchParams();
  const [busyPlan, setBusyPlan] = useState<'pro' | 'studio' | 'portal' | 'verify' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [externalUrl, setExternalUrl] = useState<{ label: string; href: string } | null>(null);

  const plans = [
    {
      id: 'free' as const,
      name: 'Starter',
      audience: isEn ? 'For new YouTube creators' : 'Ku batangiye gukora YouTube',
      price: isEn ? '$0 / mo' : '$0 / ukwezi',
      features: isEn
        ? [
            '1 YouTube channel',
            '5 AI channel audits / month',
            'Reused content risk analyzer',
            'Content planner',
          ]
        : [
            'Shene 1 ya YouTube',
            'Amasuzuma 5 ya AI / ukwezi',
            'Kugenzura Reused Content',
            'Gahunda y’ibikorwa',
          ],
    },
    {
      id: 'pro' as const,
      name: 'Creator Pro',
      audience: isEn ? 'For consistent creators' : 'Ku bakora YouTube buri gihe',
      price: isEn ? '$29 / mo' : '$29 / ukwezi',
      features: isEn
        ? [
            '3 YouTube channels',
            'Unlimited AI SEO & script packs',
            'Copyright & strike center',
            'Competitor gap intelligence',
          ]
        : [
            'Shene 3 za YouTube',
            'SEO na Script bya AI bitagira umupaka',
            'Ikigo cya Copyright & Strike',
            'Igereranya ry’abo muhanganye',
          ],
    },
    {
      id: 'studio' as const,
      name: 'Media Studio',
      audience: isEn ? 'For studios & creator teams' : 'Ku masitidiyo n’amatsinda manini',
      price: isEn ? '$79 / mo' : '$79 / ukwezi',
      features: isEn
        ? [
            '15 managed channels',
            'Weekly multi-channel reports',
            'Priority policy & trend alerts',
            'Downloadable client reports',
          ]
        : [
            'Shene 15 zicungwa',
            'Raporo za buri cyumweru kuri shene nyinshi',
            'Imenyesha ryihuse ry’amategeko mashya',
            'Raporo zo kohereza abakiriya',
          ],
    },
  ];

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    const canceled = searchParams.get('canceled');

    if (sessionId) {
      setBusyPlan('verify');
      setError(null);
      apiFetch('/api/billing/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
        .then(async (res) => {
          const data = (await res.json()) as { plan?: string; status?: string; error?: string };
          if (!res.ok) {
            throw new Error(
              data.error ||
                (isEn ? 'Stripe payment verification failed.' : 'Kwemeza ubwishyu bwa Stripe byanze.'),
            );
          }
          await refreshBillingStatus();
          setNotice(
            isEn
              ? `Subscription activated: ${(data.plan || 'pro').toUpperCase()} (${data.status || 'active'}).`
              : `Ifatabuguzi ryemejwe: ${(data.plan || 'pro').toUpperCase()} (${data.status || 'active'}).`,
          );
        })
        .catch((err) => {
          setError(
            err instanceof Error
              ? err.message
              : isEn
                ? 'Could not verify payment.'
                : 'Ntibyashobotse kwemeza ubwishyu.',
          );
        })
        .finally(() => {
          setBusyPlan(null);
          const next = new URLSearchParams(searchParams);
          next.delete('session_id');
          setSearchParams(next, { replace: true });
        });
    } else if (canceled) {
      setNotice(
        isEn
          ? 'Stripe checkout was canceled. No charges were made.'
          : 'Kwishyura kuri Stripe byahagaritswe. Nta mafaranga yakuwe kuri konti yawe.',
      );
      const next = new URLSearchParams(searchParams);
      next.delete('canceled');
      setSearchParams(next, { replace: true });
    }
  }, [refreshBillingStatus, searchParams, setSearchParams, isEn]);

  const openStripeUrl = (url: string, label: string) => {
    if (!isTrustedStripeUrl(url)) {
      setError(isEn ? 'Untrusted Stripe URL.' : 'Link ya Stripe ntiyizewe.');
      return;
    }
    if (window.self === window.top) {
      window.location.assign(url);
    } else {
      setExternalUrl({ label, href: url });
    }
  };

  const handleCheckout = async (planId: 'pro' | 'studio') => {
    setError(null);
    setNotice(null);
    setExternalUrl(null);
    setBusyPlan(planId);
    try {
      const res = await apiFetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(
          data.error ||
            (isEn
              ? 'Could not open Stripe Checkout.'
              : 'Ntibyashobotse gufungura ubwishyu bwa Stripe.'),
        );
        return;
      }
      openStripeUrl(
        data.url,
        isEn
          ? `Continue to Stripe Checkout (${planId.toUpperCase()})`
          : `Komeza kwishyura kuri Stripe (${planId.toUpperCase()})`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to start checkout.'
            : 'Gutangira kwishyura byanze.',
      );
    } finally {
      setBusyPlan(null);
    }
  };

  const handlePortal = async () => {
    setError(null);
    setNotice(null);
    setExternalUrl(null);
    setBusyPlan('portal');
    try {
      const res = await apiFetch('/api/billing/portal-session', { method: 'POST' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(
          data.error ||
            (isEn ? 'Could not open Stripe Portal.' : 'Ntibyashobotse gufungura Stripe Portal.'),
        );
        return;
      }
      openStripeUrl(
        data.url,
        isEn ? 'Open Stripe Billing Portal' : 'Fungura Stripe Billing Portal',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to open Stripe Portal.'
            : 'Gufungura Stripe Portal byanze.',
      );
    } finally {
      setBusyPlan(null);
    }
  };

  const renewalDate = billingStatus.currentPeriodEnd
    ? new Date(billingStatus.currentPeriodEnd * 1000).toLocaleDateString()
    : null;

  return (
    <AppShell
      title={isEn ? 'Billing & Plans' : 'Kwishyura & Ifatabuguzi'}
      subtitle={
        isEn
          ? 'Choose or manage your CreatorPilot AI subscription via Stripe.'
          : 'Hitamo cyangwa ucunge ifatabuguzi ryawe ukoresheje Stripe.'
      }
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshBillingStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isEn ? 'Refresh' : 'Vugurura'}</span>
          </button>
          {billingStatus.customerId && (
            <button
              type="button"
              disabled={busyPlan === 'portal'}
              onClick={() => void handlePortal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs font-medium text-slate-100 whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {busyPlan === 'portal'
                  ? isEn
                    ? 'Opening...'
                    : 'Birafunguka...'
                  : isEn
                    ? 'Manage in Stripe'
                    : 'Cunga muri Stripe'}
              </span>
            </button>
          )}
        </div>
      }
    >
      <div className="mb-6 p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="text-slate-400">
            {isEn ? 'Current Subscription' : 'Ifatabuguzi Rikoreshwa'}
          </div>
          <div className="text-sm font-semibold text-slate-100">
            {billingStatus.plan.toUpperCase()} · {isEn ? 'Status:' : 'Imiterere:'}{' '}
            {billingStatus.status}
          </div>
          {renewalDate && (
            <div className="text-slate-400">
              {billingStatus.cancelAtPeriodEnd
                ? isEn
                  ? 'Ends on'
                  : 'Rirangira ku wa'
                : isEn
                  ? 'Renews on'
                  : 'Ryongera ku wa'}{' '}
              {renewalDate}
            </div>
          )}
        </div>
        <div className="text-slate-400">
          {isEn ? 'Payment Gateway: ' : 'Uburyo bwo Kwishyura: '}
          <span
            className={
              billingStatus.configured ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'
            }
          >
            {billingStatus.configured
              ? isEn
                ? 'Stripe Active'
                : 'Stripe Irakora'
              : isEn
                ? 'Waiting for STRIPE_SECRET_KEY'
                : 'Tegereje STRIPE_SECRET_KEY'}
          </span>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-6 p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {externalUrl && (
        <div className="mb-6 p-4 rounded-xl bg-blue-950/40 border border-blue-700/60 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-blue-100">
            {isEn
              ? 'Your Stripe payment session is ready. Open in a new tab to complete checkout securely.'
              : 'Urubuga rwo kwishyura rwa Stripe ruriteguye. Fungura mu rundi rupapuro kugira ngo wishyure mu mutekano.'}
          </span>
          <a
            href={externalUrl.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap"
          >
            <span>{externalUrl.label}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const active = billingStatus.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`p-6 rounded-xl bg-[#0E1525] border flex flex-col justify-between ${
                active ? 'border-blue-500/70' : 'border-slate-800/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{plan.audience}</span>
                  {active && <CreditCard className="w-4 h-4 text-blue-400" />}
                </div>
                <h2 className="text-xl font-semibold text-slate-50 mt-1">{plan.name}</h2>
                <div className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-100">
                  {plan.price}
                </div>
                <ul className="mt-5 space-y-2 text-xs text-slate-300">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.id === 'free' ? (
                billingStatus.plan !== 'free' && billingStatus.customerId ? (
                  <button
                    type="button"
                    disabled={busyPlan === 'portal'}
                    onClick={() => void handlePortal()}
                    className="mt-6 w-full py-2.5 px-4 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
                  >
                    {isEn ? 'Manage or Cancel in Stripe' : 'Cunga cyangwa Hagarika muri Stripe'}
                  </button>
                ) : (
                  <div className="mt-6 w-full py-2.5 px-4 rounded-lg text-center text-xs font-medium bg-blue-600/20 text-blue-300 border border-blue-500/40">
                    {active
                      ? isEn
                        ? 'Your Current Plan'
                        : 'Ifatabuguzi Ryawe Ubu'
                      : isEn
                        ? 'Free Tier'
                        : 'Icyiciro cy’Ubuntu'}
                  </div>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCheckout(plan.id)}
                  disabled={active || busyPlan !== null}
                  className={`mt-6 w-full py-2.5 px-4 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40 cursor-default'
                      : 'bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white'
                  }`}
                >
                  {active
                    ? isEn
                      ? 'Current Active Plan'
                      : 'Ifatabuguzi Rikoreshwa Ubu'
                    : busyPlan === plan.id
                      ? isEn
                        ? 'Opening Stripe...'
                        : 'Birafungura Stripe...'
                      : isEn
                        ? `Subscribe to ${plan.name}`
                        : `Ishyura ${plan.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
