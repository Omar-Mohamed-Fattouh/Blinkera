import { describe, expect, it } from 'vitest';
import {
  OPS_LIST_PAGE_SIZE,
  opsListHref,
  parseOpsListPage
} from '../frontend/src/lib/ops-list-query';

describe('ops list query helpers', () => {
  it('parses page numbers into offsets', () => {
    expect(parseOpsListPage(undefined)).toEqual({ page: 1, limit: OPS_LIST_PAGE_SIZE, offset: 0 });
    expect(parseOpsListPage('2')).toEqual({ page: 2, limit: OPS_LIST_PAGE_SIZE, offset: OPS_LIST_PAGE_SIZE });
    expect(parseOpsListPage('0')).toEqual({ page: 1, limit: OPS_LIST_PAGE_SIZE, offset: 0 });
    expect(parseOpsListPage('nope')).toEqual({ page: 1, limit: OPS_LIST_PAGE_SIZE, offset: 0 });
  });

  it('builds safe filter hrefs', () => {
    expect(opsListHref('/admin/opportunities', {})).toBe('/admin/opportunities');
    expect(opsListHref('/admin/opportunities', { status: 'draft' })).toBe('/admin/opportunities?status=draft');
    expect(opsListHref('/admin/proposals', { page: 3, status: 'submitted' })).toBe(
      '/admin/proposals?status=submitted&page=3'
    );
  });
});
