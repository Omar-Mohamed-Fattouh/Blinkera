import { cache } from 'react';
import { headers } from 'next/headers';

type Store = {
  generation: number;
  values: Map<string, Promise<unknown>>;
};

const getStore = cache((): Store => ({ generation: 0, values: new Map() }));

/** Deduplicate read-only identity queries within one server render. */
export async function renderCached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const requestHeaders = await headers();
  // Mutations must always read current authentication and authorization state.
  if (requestHeaders.has('next-action')) return load();

  const store = getStore();
  const cacheKey = `${store.generation}:${key}`;
  const existing = store.values.get(cacheKey);
  if (existing) return existing as Promise<T>;
  const promise = load();
  store.values.set(cacheKey, promise);
  return promise;
}

export function invalidateRenderCache(): void {
  const store = getStore();
  store.generation += 1;
  store.values.clear();
}
