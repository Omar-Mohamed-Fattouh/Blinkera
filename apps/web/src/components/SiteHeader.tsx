import Link from 'next/link';
import { workspaceLabels, workspaceNav, type WorkspaceArea } from '@/components/workspace';

export function SiteHeader({
  area = 'marketing',
  signedIn = false,
  activeOrganizationName
}: {
  area?: WorkspaceArea;
  signedIn?: boolean;
  activeOrganizationName?: string | null;
}) {
  const links = workspaceNav[area].filter((link) => {
    if (signedIn && (link.href === '/login' || link.href === '/register')) {
      return false;
    }
    return true;
  });

  return (
    <header className="sticky top-0 z-40 border-b border-ink/5 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 w-[min(1120px,calc(100%-40px))] flex-wrap items-center justify-between gap-x-4 gap-y-3 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="font-display text-[1.35rem] font-bold tracking-tight no-underline">
            Blinkera
          </Link>
          {area !== 'marketing' && area !== 'auth' ? (
            <span className="area-badge">{workspaceLabels[area]}</span>
          ) : null}
        </div>

        <nav
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
          aria-label={workspaceLabels[area]}
        >
          {links.map((link) => (
            <Link
              key={`${link.href}-${link.label}`}
              href={link.href}
              className="text-[0.92rem] font-medium text-charcoal no-underline hover:text-ink"
            >
              {link.label}
            </Link>
          ))}

          <div className="flex items-center gap-2.5">
            {signedIn ? (
              <>
                {activeOrganizationName ? (
                  <span className="hidden text-[0.82rem] text-muted sm:inline">
                    {activeOrganizationName}
                  </span>
                ) : null}
                <Link href="/account" className="button ghost">Account</Link>
              </>
            ) : area === 'marketing' ? (
              <Link href="/register" className="button primary">Create account</Link>
            ) : area === 'auth' ? (
              <Link href="/" className="button ghost">Back to site</Link>
            ) : (
              <>
                <Link href="/login" className="button ghost">Sign in</Link>
                <Link href="/register" className="button primary">Create account</Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
