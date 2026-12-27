import { LoadingSkeleton } from '@/components/LoadingSkeleton';

export default function LocaleLoading() {
  return (
    <main className="bk-route-loading">
      <LoadingSkeleton variant="page" />
    </main>
  );
}
