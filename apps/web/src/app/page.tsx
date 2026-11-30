import Link from 'next/link';
import { headers } from 'next/headers';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { categoryCatalog } from '@blinkera/domain/categories';
import { readAuthEnvironment } from '@blinkera/config/env';
import { getAuth } from '@/lib/server/auth';

const steps = [
  {
    title: 'Customer submits a project',
    body: 'Inside a customer organization, describe the need, budget, and timeline. Drafts stay private.'
  },
  {
    title: 'Blinkera reviews and publishes an opportunity',
    body: 'Operations prepares a public brief and matches listed providers. Customer private details stay protected.'
  },
  {
    title: 'Providers send proposals',
    body: 'Only matched providers see the opportunity and can submit commercial proposals.'
  },
  {
    title: 'Blinkera recommends; customer decides',
    body: 'Shortlists need human approval. AI may assist scoring later — it does not award work by itself.'
  }
];

export default async function HomePage() {
  let signedIn = false;
  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      signedIn = Boolean(await getAuth().api.getSession({ headers: await headers() }));
    } catch {
      signedIn = false;
    }
  }

  return (
    <div className="overflow-x-clip">
      <SiteHeader area="marketing" signedIn={signedIn} />

      <section
        aria-label="Blinkera introduction"
        className="relative grid min-h-[min(88vh,820px)] items-end bg-[linear-gradient(180deg,rgba(10,10,10,0.08),rgba(10,10,10,0.72)),radial-gradient(circle_at_70%_20%,rgba(255,255,255,0.18),transparent_45%),linear-gradient(135deg,#141414_0%,#2c2c2c_48%,#0d0d0d_100%)] pb-20 text-white"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[length:48px_48px] [mask-image:linear-gradient(180deg,rgba(0,0,0,0.55),transparent_85%)]"
        />
        <div className="relative z-10 mx-auto grid w-[min(1120px,calc(100%-40px))] max-w-[720px] gap-6 pt-24">
          <p className="m-0 font-display text-[clamp(3rem,8vw,5.5rem)] font-bold leading-[0.95] tracking-[-0.05em]">
            Blinkera
          </p>
          <h1 className="m-0 max-w-[34ch] text-[clamp(1.15rem,2.2vw,1.45rem)] font-normal tracking-normal text-white/90">
            Managed B2B brokerage — three clear workspaces.
          </h1>
          <p className="m-0 max-w-[48ch] text-white/70">
            Customers submit projects. Providers answer opportunities. Blinkera operations runs matching and recommendations.
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {signedIn ? (
              <Link href="/account" className="button primary !bg-white !text-ink hover:!bg-paper">
                Open workspace hub
              </Link>
            ) : (
              <>
                <Link href="/register" className="button primary !bg-white !text-ink hover:!bg-paper">
                  Create account
                </Link>
                <Link href="/login" className="button ghost !border-white/35 !text-white hover:!bg-white/10">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">Choose your door</h2>
        <p className="mb-8 max-w-[52ch] text-muted">
          Each role has its own navigation. Use the workspace hub after sign-in so customer, provider, and operations screens stay separate.
        </p>
        <div className="split-3">
          <div className="door-card">
            <p className="kicker">Customers</p>
            <h3>Submit projects</h3>
            <p className="muted">Describe what you need. Review analysis. Receive approved recommendations later.</p>
            <Link href={signedIn ? '/account' : '/register'} className="button primary">
              Customer path
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker">Providers</p>
            <h3>Answer opportunities</h3>
            <p className="muted">List your company, receive matched briefs, and submit commercial proposals.</p>
            <Link href={signedIn ? '/account' : '/register'} className="button primary">
              Provider path
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker">Blinkera staff</p>
            <h3>Run operations</h3>
            <p className="muted">Prepare opportunities, publish matches, and review proposals. Staff membership required.</p>
            <Link href="/admin" className="button ghost">
              Operations
            </Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">How the brokerage works</h2>
        <p className="mb-8 max-w-[52ch] text-muted">
          Project → Opportunity → Proposal. Those are three different records on purpose.
        </p>
        <div className="grid">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="grid grid-cols-[48px_1fr] gap-4 border-t border-line py-[22px] last:border-b md:grid-cols-[88px_1fr]"
            >
              <div className="font-display text-[1.4rem] text-muted-soft">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div>
                <h3 className="mb-1.5 text-[1.15rem]">{step.title}</h3>
                <p className="m-0 max-w-[60ch] text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="categories" className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">Categories</h2>
        <p className="mb-8 max-w-[52ch] text-muted">
          Matching starts with category rules. Eligibility is deterministic before any AI assistance.
        </p>
        <div className="flex flex-wrap gap-2.5">
          {categoryCatalog.slice(0, 12).map((category) => (
            <span
              key={category.slug}
              className="rounded-full border border-line-strong bg-white px-3.5 py-2 text-[0.88rem]"
            >
              {category.label}
            </span>
          ))}
        </div>
      </section>

      <section className="mx-auto w-[min(1120px,calc(100%-40px))] py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">Start in one workspace</h2>
        <p className="mb-8 max-w-[52ch] text-muted">
          After you sign in, the workspace hub asks which door to open. That keeps the product readable.
        </p>
        <div className="actions">
          <Link href={signedIn ? '/account' : '/register'} className="button primary">
            {signedIn ? 'Go to workspace hub' : 'Create account'}
          </Link>
          {!signedIn ? <Link href="/login" className="button ghost">Sign in</Link> : null}
        </div>
      </section>

      <SiteFooter area="marketing" />
    </div>
  );
}
