import Link from 'next/link';
import type { WorkspaceArea } from '@/components/workspace';

export function SiteFooter({
  area = 'marketing'
}: {
  area?: WorkspaceArea;
}) {
  return (
    <footer className="mt-20 border-t border-line bg-ink py-12 text-white/80">
      <div className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-8 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <p className="mb-2.5 font-display text-[1.6rem] text-white">Blinkera</p>
          <p className="m-0 max-w-sm">
            Three separate workspaces: customers submit projects, providers answer opportunities, and Blinkera operations runs the brokerage.
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">Customers</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/projects" className="text-white/90 no-underline">My projects</Link></li>
            <li><Link href="/register" className="text-white/90 no-underline">Create account</Link></li>
            <li><Link href="/#how-it-works" className="text-white/90 no-underline">How it works</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">Providers</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/opportunities" className="text-white/90 no-underline">Opportunities</Link></li>
            <li><Link href="/provider" className="text-white/90 no-underline">Company profile</Link></li>
            <li><Link href="/providers" className="text-white/90 no-underline">Public directory</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">Account</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/account" className="text-white/90 no-underline">Workspace hub</Link></li>
            <li><Link href="/login" className="text-white/90 no-underline">Sign in</Link></li>
            {area === 'ops' || area === 'hub' ? (
              <li><Link href="/admin" className="text-white/90 no-underline">Operations</Link></li>
            ) : null}
            <li><Link href="/account/password" className="text-white/90 no-underline">Password recovery</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
