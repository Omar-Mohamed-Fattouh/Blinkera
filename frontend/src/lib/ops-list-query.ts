const DEFAULT_PAGE_SIZE = 25;

export function parseOpsListPage(raw: string | undefined, pageSize = DEFAULT_PAGE_SIZE): {
  page: number;
  limit: number;
  offset: number;
} {
  const parsed = Number.parseInt(raw ?? '1', 10);
  const page = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  const limit = pageSize;
  return { page, limit, offset: (page - 1) * limit };
}

export function opsListHref(
  basePath: string,
  input: { page?: number; status?: string | null }
): string {
  const params = new URLSearchParams();
  if (input.status) {
    params.set('status', input.status);
  }
  if (input.page && input.page > 1) {
    params.set('page', String(input.page));
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export { DEFAULT_PAGE_SIZE as OPS_LIST_PAGE_SIZE };
