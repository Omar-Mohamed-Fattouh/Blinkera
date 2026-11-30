import RequirementStudio from '@/components/RequirementStudio';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';

export default function IntakePage() {
  return (
    <>
      <SiteHeader variant="app" />
      <main className="page">
        <p className="kicker">Request intake</p>
        <h1 className="page-title">Describe the business outcome</h1>
        <p className="lede">
          This draft tool validates input and stores unpublished request drafts. It is not live AI matching and does not publish opportunities.
        </p>
        <RequirementStudio />
      </main>
      <SiteFooter />
    </>
  );
}
