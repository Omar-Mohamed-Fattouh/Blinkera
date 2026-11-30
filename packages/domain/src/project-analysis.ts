import { categoryCatalog } from './categories';

export const analysisAdapters = ['deterministic_dev', 'openai'] as const;
export type AnalysisAdapter = (typeof analysisAdapters)[number];

export const analysisItemKinds = ['confirmed', 'suggested', 'missing', 'question', 'risk'] as const;
export type AnalysisItemKind = (typeof analysisItemKinds)[number];

export const analysisItemDecisions = ['pending', 'accepted', 'rejected'] as const;
export type AnalysisItemDecision = (typeof analysisItemDecisions)[number];

export type ProjectAnalysisInput = {
  name: string;
  objective: string;
  budget: string;
  deadline: string;
  attachedDraftObjectives?: string[];
};

export type ProjectAnalysisItemDraft = {
  kind: AnalysisItemKind;
  content: string;
  decision: AnalysisItemDecision;
};

export type DeterministicProjectAnalysis = {
  adapter: 'deterministic_dev';
  summary: string;
  suggestedCategorySlug: string | null;
  completenessScore: number;
  items: ProjectAnalysisItemDraft[];
};

function inferCategorySlug(text: string): string | null {
  const normalized = text.toLowerCase();
  const ranked = categoryCatalog
    .map((category) => {
      const tokens = category.label.toLowerCase().split(/\s+/).filter((token) => token.length > 3);
      const hits = tokens.filter((token) => normalized.includes(token)).length;
      return { slug: category.slug, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort((left, right) => right.hits - left.hits);

  return ranked[0]?.slug ?? null;
}

export function buildDeterministicProjectAnalysis(input: ProjectAnalysisInput): DeterministicProjectAnalysis {
  const items: ProjectAnalysisItemDraft[] = [];
  const corpus = [input.name, input.objective, ...(input.attachedDraftObjectives ?? [])].join(' ');

  items.push({
    kind: 'confirmed',
    content: `Project name: ${input.name.trim()}`,
    decision: 'accepted'
  });
  items.push({
    kind: 'confirmed',
    content: `Stated objective: ${input.objective.trim()}`,
    decision: 'accepted'
  });

  if (input.budget.trim()) {
    items.push({
      kind: 'confirmed',
      content: `Budget note provided: ${input.budget.trim()}`,
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Budget range is missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'What budget range should providers use when preparing proposals?',
      decision: 'pending'
    });
  }

  if (input.deadline.trim()) {
    items.push({
      kind: 'confirmed',
      content: `Deadline note provided: ${input.deadline.trim()}`,
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Timeline or deadline is missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'When do you need delivery or project start to happen?',
      decision: 'pending'
    });
  }

  const suggestedCategorySlug = inferCategorySlug(corpus);
  if (suggestedCategorySlug) {
    const label = categoryCatalog.find((category) => category.slug === suggestedCategorySlug)?.label ?? suggestedCategorySlug;
    items.push({
      kind: 'suggested',
      content: `Suggested industry category: ${label}`,
      decision: 'pending'
    });
  } else {
    items.push({
      kind: 'question',
      content: 'Which industry category best matches this project?',
      decision: 'pending'
    });
  }

  if ((input.attachedDraftObjectives?.length ?? 0) === 0) {
    items.push({
      kind: 'risk',
      content: 'No request draft is attached. Providers may lack structured capability details.',
      decision: 'pending'
    });
  }

  const requiredSignals = [Boolean(input.budget.trim()), Boolean(input.deadline.trim()), Boolean(suggestedCategorySlug)];
  const completenessScore = Math.round((requiredSignals.filter(Boolean).length / requiredSignals.length) * 100);

  return {
    adapter: 'deterministic_dev',
    summary: 'Deterministic development analysis only. This is not a live AI model result. Confirmed facts come from your project fields; suggestions and questions need your review.',
    suggestedCategorySlug,
    completenessScore,
    items
  };
}
