import { getAuth } from '@/lib/server/auth';

export const runtime = 'nodejs';

function handle(request: Request) {
  return getAuth().handler(request);
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE };
