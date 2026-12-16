import { useEffect, useState, type ChangeEvent } from 'react';
import { Check, MessageCircle, RefreshCw, Upload, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

type Plan = 'pro' | 'studio';
type Payment = { id:string; email:string; plan:Plan; amount_rwf:number; status:string; proof_data_url?:string; created_at:string };
const money=(value:number)=>new Intl.NumberFormat('en-RW').format(value)+' RWF';

export default function BillingPage() {
  const { aiLanguage, user } = useWorkspace();
  const isEn=aiLanguage==='en';
  const [plan,setPlan]=useState<Plan>('pro');
  const [paymentId,setPaymentId]=useState('');
  const [amount,setAmount]=useState(0);
  const [proof,setProof]=useState('');
  const [status,setStatus]=useState('none');
  const [expiresAt,setExpiresAt]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [isAdmin,setIsAdmin]=useState(false);
  const [payments,setPayments]=useState<Payment[]>([]);
  const plans=[{id:'pro' as const,name:'Creator Pro',price:10000,desc:isEn?'For individual creators':'Ku bakora YouTube buri gihe',features:isEn?['3 YouTube channels','AI scripts and SEO tools','Copyright and channel protection','Creator Workspace']:['Shene 3 za YouTube','AI Script na SEO','Kurinda shene na Copyright','Creator Workspace']},{id:'studio' as const,name:'Media Studio',price:20000,desc:isEn?'For studios and creator teams':'Ku masitidiyo n’amatsinda',features:isEn?['15 managed channels','Multi-channel reporting','Team creator workflows','All Creator Pro features']:['Shene 15 zicungwa','Raporo za shene nyinshi','Gukorana nk’ikipe','Serivisi zose za Creator Pro']}];

  const load=async()=>{
    try{
      const r=await apiFetch('/api/rwanda-billing/status');const d=await r.json() as {plan?:string;status?:string;expiresAt?:string};
      if(r.ok){setStatus(d.status||'none');setExpiresAt(d.expiresAt||null);}
    }catch{}
    try{const r=await apiFetch('/api/admin/rwanda-payments');if(r.ok){const d=await r.json() as {payments:Payment[]};setPayments(d.payments||[]);setIsAdmin(true);}}catch{}
  };
  useEffect(()=>{void load();},[]);
  const startPayment=async(p:Plan)=>{
    setBusy(true);setError('');setNotice('');
    try{
      const r=await apiFetch('/api/rwanda-billing/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:p})});
      const d=await r.json() as {paymentId?:string;amountRwf?:number;whatsappUrl?:string;error?:string};
      if(!r.ok||!d.paymentId||!d.whatsappUrl)throw new Error(d.error||'Could not create payment request.');
      setPlan(p);setPaymentId(d.paymentId);setAmount(d.amountRwf||0);setProof('');
      window.open(d.whatsappUrl,'_blank','noopener,noreferrer');
      setNotice(isEn?'WhatsApp opened with your payment details. Pay using the MoMo code, then upload your receipt here.':'WhatsApp yafungutse irimo amakuru yo kwishyura. Ishyura ukoresheje MoMo code, hanyuma wohereze inyemezabwishyu hano.');
    }catch(e){setError(e instanceof Error?e.message:'Payment request failed.');}
    finally{setBusy(false);}
  };
  const onProof=(e:ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){setError(isEn?'Use PNG, JPG or WebP image.':'Koresha ifoto ya PNG, JPG cyangwa WebP.');return;}
    if(file.size>5*1024*1024){setError(isEn?'Image must be under 5 MB.':'Ifoto ntigomba kurenza 5 MB.');return;}
    const reader=new FileReader();reader.onload=()=>setProof(String(reader.result||''));reader.readAsDataURL(file);
  };
  const submitProof=async()=>{
    if(!paymentId||!proof)return;setBusy(true);setError('');setNotice('');
    try{const r=await apiFetch('/api/rwanda-billing/proof',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paymentId,proofDataUrl:proof})});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error||'Could not submit proof.');setNotice(isEn?'Proof submitted. Your subscription will be activated after admin verification.':'Inyemezabwishyu yoherejwe. Ifatabuguzi rizafungurwa nyuma yo kugenzurwa na Admin.');setProof('');await load();}catch(e){setError(e instanceof Error?e.message:'Could not submit proof.');}finally{setBusy(false);}
  };
  const review=async(id:string,decision:'approve'|'reject')=>{
    setBusy(true);setError('');
    try{const r=await apiFetch('/api/admin/rwanda-payments/'+encodeURIComponent(id)+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision})});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error||'Review failed.');setNotice(decision==='approve'?'Subscription activated.':'Payment rejected.');await load();}catch(e){setError(e instanceof Error?e.message:'Review failed.');}finally{setBusy(false);}
  };
  return <AppShell title={isEn?'Plans & Subscription':'Ifatabuguzi'} subtitle={isEn?'Choose the plan that fits your channel.':'Hitamo ifatabuguzi rijyanye n’ibyo ukeneye.'}>
    <div className="mb-5 rounded-xl border border-slate-700 bg-[#0E1525] p-4 flex flex-wrap items-center justify-between gap-3">
      <div><div className="text-xs text-slate-400">{isEn?'Current subscription':'Ifatabuguzi ryawe'}</div><div className="font-semibold mt-1">{status==='active'?'ACTIVE · '+(expiresAt?new Date(expiresAt).toLocaleDateString():''):isEn?'Starter · Free':'Starter · Ubuntu'}</div></div>
      <button onClick={()=>void load()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs flex gap-2 items-center"><RefreshCw className="w-4 h-4"/>{isEn?'Refresh':'Vugurura'}</button>
    </div>
    {notice&&<div role="status" className="mb-4 rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">{notice}</div>}
    {error&&<div role="alert" className="mb-4 rounded-lg border border-red-800 bg-red-950/40 p-3 text-sm text-red-200">{error}</div>}
    <div className="grid md:grid-cols-3 gap-5">
      <section className="rounded-xl border border-blue-500/50 bg-[#0E1525] p-5 flex flex-col">
        <div className="text-xs text-slate-400">{isEn?'For getting started':'Ku batangiye'}</div><h2 className="text-xl font-bold mt-2">Starter</h2><div className="text-2xl font-bold mt-3">0 RWF</div>
        <ul className="my-5 space-y-2 text-sm text-slate-300">{(isEn?['1 YouTube channel','Basic channel overview','Explore platform features']:['Shene 1 ya YouTube','Incamake y’ibanze ya shene','Kumenya imikorere y’urubuga']).map(x=><li key={x} className="flex gap-2"><Check className="w-4 h-4 text-blue-400"/>{x}</li>)}</ul><div className="mt-auto text-center rounded-lg bg-blue-950/40 border border-blue-800 p-2 text-xs">{isEn?'Free plan':'Ubuntu'}</div>
      </section>
      {plans.map(p=><section key={p.id} className="rounded-xl border border-slate-700 bg-[#0E1525] p-5 flex flex-col">
        <div className="text-xs text-slate-400">{p.desc}</div><h2 className="text-xl font-bold mt-2">{p.name}</h2><div className="text-2xl font-bold mt-3">{money(p.price)} <span className="text-xs text-slate-400 font-normal">/ {isEn?'month':'ukwezi'}</span></div>
        <ul className="my-5 space-y-2 text-sm text-slate-300">{p.features.map(x=><li key={x} className="flex gap-2"><Check className="w-4 h-4 text-blue-400"/>{x}</li>)}</ul>
        <button disabled={busy||status==='active'} onClick={()=>void startPayment(p.id)} className="mt-auto rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold p-3 text-sm">{busy? (isEn?'Please wait...':'Tegereza...'):isEn?'Pay with MoMo':'Ishyura kuri MoMo'}</button>
      </section>)}
    </div>
    {paymentId&&<section className="mt-6 rounded-xl border border-cyan-700/60 bg-[#0E1525] p-5 space-y-4">
      <h2 className="font-semibold">{isEn?'Complete your payment':'Soza kwishyura'}</h2>
      <div className="grid sm:grid-cols-2 gap-3 text-sm"><div className="rounded-lg bg-slate-900 p-3"><div className="text-xs text-slate-400">MoMo Pay Code</div><div className="text-xl font-bold tracking-wider">935237</div></div><div className="rounded-lg bg-slate-900 p-3"><div className="text-xs text-slate-400">Payment ID</div><div className="font-mono font-bold">{paymentId}</div></div><div className="rounded-lg bg-slate-900 p-3"><div className="text-xs text-slate-400">{isEn?'Amount':'Amafaranga'}</div><div className="font-bold">{money(amount)}</div></div><div className="rounded-lg bg-slate-900 p-3"><div className="text-xs text-slate-400">Email</div><div className="font-semibold break-all">{user?.email}</div></div></div>
      <label className="block text-sm">{isEn?'Upload payment receipt screenshot':'Ohereza screenshot y’inyemezabwishyu'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={onProof} className="block mt-2 w-full text-xs text-slate-300"/></label>
      {proof&&<img src={proof} alt="Payment proof preview" className="max-h-64 rounded-lg border border-slate-700"/>}
      <button disabled={!proof||busy} onClick={()=>void submitProof()} className="rounded-lg bg-cyan-500 text-slate-950 font-semibold px-4 py-3 text-sm disabled:opacity-50"><Upload className="inline w-4 h-4 mr-2"/>{isEn?'I have paid':'Namaze kwishyura'}</button>
    </section>}
    {isAdmin&&<section className="mt-8 rounded-xl border border-amber-700/50 bg-[#0E1525] p-5"><h2 className="font-semibold flex gap-2 items-center"><ShieldCheck className="w-5 h-5"/>Admin · Payment review</h2><div className="mt-4 space-y-3">{payments.filter(p=>p.status==='proof_submitted').map(p=><div key={p.id} className="rounded-lg border border-slate-700 p-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{p.email}</strong><span>{p.plan} · {money(p.amount_rwf)}</span></div><div className="font-mono text-xs text-slate-400 mt-1">{p.id}</div>{p.proof_data_url&&<img src={p.proof_data_url} alt="Submitted proof" className="mt-3 max-h-72 rounded-lg"/>}<div className="flex gap-2 mt-3"><button disabled={busy} onClick={()=>void review(p.id,'approve')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold">Approve</button><button disabled={busy} onClick={()=>void review(p.id,'reject')} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold">Reject</button></div></div>)}{payments.every(p=>p.status!=='proof_submitted')&&<p className="text-sm text-slate-400">No payment proofs awaiting review.</p>}</div></section>}
    <p className="mt-5 text-xs text-slate-500 flex items-center gap-2"><MessageCircle className="w-4 h-4"/> {isEn?'Payments are activated only after admin checks the transaction.':'Ifatabuguzi rifungurwa ari uko Admin amaze kugenzura transaction.'}</p>
  </AppShell>;
}
