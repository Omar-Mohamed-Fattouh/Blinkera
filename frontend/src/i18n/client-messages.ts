/** Namespaces used by client components. Server components retain the full catalog. */
export const clientMessageNamespaces = [
  'Common',
  'Hub',
  'Discovery',
  'Flash',
  'Notifications',
  'Org',
  'Auth',
  'RequirementStudio',
  'MarketplaceLabels',
  'Workspace'
] as const;

export function pickClientMessages<T extends Record<string, unknown>>(messages: T): Partial<T> {
  const picked: Partial<T> = {};
  for (const namespace of clientMessageNamespaces) {
    if (namespace in messages) {
      picked[namespace as keyof T] = messages[namespace as keyof T];
    }
  }
  return picked;
}
