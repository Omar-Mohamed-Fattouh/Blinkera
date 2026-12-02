import { z } from 'zod';
import type { DiscoveryAnswer, DiscoveryCompleteness } from './business-discovery';
import { composeDiscoveryContextBrief } from './business-discovery';
import { buildDeterministicProjectAnalysis } from './project-analysis';

export const blueprintFieldSources = [
  'CUSTOMER_CONFIRMED',
  'DOCUMENT_EXTRACTED',
  'PROVIDER_CONFIRMED',
  'EXTERNAL_RESEARCH',
  'AI_INFERRED',
  'UNKNOWN'
] as const;

export type BlueprintFieldSource = (typeof blueprintFieldSources)[number];

export const blueprintFieldSchema = z.object({
  value: z.string().max(2000),
  source: z.enum(blueprintFieldSources),
  confidence: z.number().int().min(0).max(100),
  verified: z.boolean().default(false),
  assumption: z.boolean().default(false)
});

export type BlueprintField = z.infer<typeof blueprintFieldSchema>;

export const businessBlueprintSchema = z.object({
  title: z.string().min(2).max(160),
  overview: z.object({
    idea: blueprintFieldSchema,
    objective: blueprintFieldSchema,
    businessModel: blueprintFieldSchema,
    targetMarket: blueprintFieldSchema,
    intendedOutcome: blueprintFieldSchema
  }),
  customerContext: z.object({
    budget: blueprintFieldSchema,
    experience: blueprintFieldSchema,
    location: blueprintFieldSchema,
    preferences: blueprintFieldSchema,
    constraints: blueprintFieldSchema
  }),
  offer: z.object({
    what: blueprintFieldSchema,
    quantity: blueprintFieldSchema,
    quality: blueprintFieldSchema,
    makeOrBuy: blueprintFieldSchema
  }),
  operationalNeeds: z.array(z.object({
    title: z.string().min(2).max(160),
    reason: z.string().min(4).max(600),
    priority: z.enum(['critical', 'high', 'medium', 'low', 'optional']),
    categoryHint: z.string().max(80).nullable()
  })).max(20),
  financialNotes: z.object({
    customerBudget: blueprintFieldSchema,
    setupCostEstimate: blueprintFieldSchema,
    disclaimer: z.string().min(8).max(500)
  }),
  timelinePhases: z.array(z.object({
    name: z.string().min(2).max(80),
    dependsOn: z.array(z.string().max(80)).default([]),
    note: z.string().max(400)
  })).max(12),
  risks: z.array(z.object({
    title: z.string().min(2).max(160),
    detail: z.string().min(4).max(600),
    severity: z.enum(['high', 'medium', 'low'])
  })).max(20),
  completeness: z.object({
    score: z.number().int().min(0).max(100),
    stage: z.string().min(2).max(64),
    criticalUnknowns: z.array(z.string().max(400)),
    contradictions: z.array(z.string().max(400))
  }),
  honesty: z.string().min(8).max(500)
});

export type BusinessBlueprint = z.infer<typeof businessBlueprintSchema>;

function field(
  value: string,
  source: BlueprintFieldSource,
  confidence: number,
  extras?: Partial<BlueprintField>
): BlueprintField {
  return {
    value: value.trim() || 'Unknown',
    source,
    confidence,
    verified: extras?.verified ?? source === 'CUSTOMER_CONFIRMED',
    assumption: extras?.assumption ?? (source === 'AI_INFERRED' || source === 'UNKNOWN')
  };
}

function answerValue(answers: DiscoveryAnswer[], questionId: string): string {
  return answers.find((row) => row.questionId === questionId && !row.skipped)?.answer.trim() ?? '';
}

/**
 * Deterministic Business Blueprint builder — labeled AI_INFERRED where not customer-confirmed.
 * Does not invent market statistics, supplier quotes, or profitability claims.
 */
export function buildDeterministicBusinessBlueprint(input: {
  idea: string;
  answers: DiscoveryAnswer[];
  completeness: DiscoveryCompleteness;
}): BusinessBlueprint {
  const idea = input.idea.trim() || answerValue(input.answers, 'goal_outcome') || 'Untitled business idea';
  const goal = answerValue(input.answers, 'goal_outcome') || idea;
  const budget = answerValue(input.answers, 'financial_budget');
  const location = answerValue(input.answers, 'location_ops');
  const experience = answerValue(input.answers, 'experience_level');
  const offer = answerValue(input.answers, 'scope_offer');
  const makeOrBuy = answerValue(input.answers, 'scope_make_or_buy');
  const constraints = answerValue(input.answers, 'constraints_musts');
  const risk = answerValue(input.answers, 'risk_preference');
  const time = answerValue(input.answers, 'time_deadline');
  const situation = answerValue(input.answers, 'situation_new_or_existing');

  const analysis = buildDeterministicProjectAnalysis({
    name: idea.slice(0, 120),
    objective: composeDiscoveryContextBrief({ idea, answers: input.answers }),
    budget: budget || 'not provided',
    deadline: time || 'flexible'
  });

  const operationalNeeds = analysis.suggestedRequirements.map((req) => ({
    title: req.title,
    reason: req.reason,
    priority: req.priority,
    categoryHint: req.categorySlug
  }));

  const risks = [
    ...input.completeness.criticalUnknowns.slice(0, 5).map((unknown) => ({
      title: 'Missing information',
      detail: unknown,
      severity: 'high' as const
    })),
    ...input.completeness.contradictions.map((detail) => ({
      title: 'Possible contradiction',
      detail,
      severity: 'high' as const
    })),
    {
      title: 'Estimate caution',
      detail: 'Any cost ranges below are AI estimates or unknowns — not provider quotations.',
      severity: 'medium' as const
    }
  ];

  return {
    title: idea.slice(0, 160),
    overview: {
      idea: field(idea, 'CUSTOMER_CONFIRMED', 90),
      objective: field(goal, goal ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', goal ? 85 : 20),
      businessModel: field(
        makeOrBuy || 'Not confirmed yet',
        makeOrBuy ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN',
        makeOrBuy ? 70 : 15,
        { assumption: !makeOrBuy }
      ),
      targetMarket: field(
        offer ? `Customers for: ${offer}` : 'Target market not confirmed',
        offer ? 'AI_INFERRED' : 'UNKNOWN',
        offer ? 45 : 10,
        { assumption: true }
      ),
      intendedOutcome: field(goal || idea, goal ? 'CUSTOMER_CONFIRMED' : 'AI_INFERRED', goal ? 80 : 40)
    },
    customerContext: {
      budget: field(budget || 'Not provided', budget ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', budget ? 85 : 10),
      experience: field(experience || 'Not provided', experience ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', experience ? 75 : 10),
      location: field(location || 'Not provided', location ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', location ? 85 : 10),
      preferences: field(
        [risk, situation].filter(Boolean).join(' · ') || 'Not provided',
        risk || situation ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN',
        risk || situation ? 70 : 10
      ),
      constraints: field(constraints || 'None stated', constraints ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', constraints ? 80 : 30)
    },
    offer: {
      what: field(offer || idea, offer ? 'CUSTOMER_CONFIRMED' : 'AI_INFERRED', offer ? 85 : 40),
      quantity: field('Not confirmed', 'UNKNOWN', 5, { assumption: true }),
      quality: field(constraints || 'Not confirmed', constraints ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', constraints ? 60 : 10),
      makeOrBuy: field(makeOrBuy || 'Not confirmed', makeOrBuy ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', makeOrBuy ? 85 : 10)
    },
    operationalNeeds,
    financialNotes: {
      customerBudget: field(budget || 'Not provided', budget ? 'CUSTOMER_CONFIRMED' : 'UNKNOWN', budget ? 85 : 10),
      setupCostEstimate: field(
        'Unknown — needs provider quotes and professional advice',
        'UNKNOWN',
        5,
        { assumption: true }
      ),
      disclaimer:
        'Financial figures are not guarantees. Customer budget ≠ AI estimate ≠ provider quotation ≠ market research.'
    },
    timelinePhases: [
      { name: 'Discovery & clarification', dependsOn: [], note: time || 'Timing flexible unless customer confirms a deadline.' },
      { name: 'Blueprint review', dependsOn: ['Discovery & clarification'], note: 'Buyer edits facts before ops review.' },
      { name: 'Requirement approval', dependsOn: ['Blueprint review'], note: 'Ops reviews category needs before publishing opportunities.' },
      { name: 'Sourcing & proposals', dependsOn: ['Requirement approval'], note: 'Real providers respond; AI does not invent quotes.' },
      { name: 'Launch / first delivery', dependsOn: ['Sourcing & proposals'], note: 'Depends on awarded providers and dependencies.' }
    ],
    risks: risks.slice(0, 12),
    completeness: {
      score: input.completeness.score,
      stage: input.completeness.stage,
      criticalUnknowns: input.completeness.criticalUnknowns,
      contradictions: input.completeness.contradictions
    },
    honesty:
      'This blueprint mixes customer-confirmed answers with labeled AI inferences. It is not market research, a supplier quote, or a promise of profit.'
  };
}

/** Map a blueprint into ProjectBriefForm defaults. */
export function blueprintToProjectBriefDefaults(blueprint: BusinessBlueprint): {
  name: string;
  idea: string;
  product: string;
  quantity: string;
  location: string;
  materials: string;
  quality: string;
  extras: string;
  budget: string;
  deadline: string;
} {
  const needs = blueprint.operationalNeeds
    .slice(0, 8)
    .map((need) => `- ${need.title}: ${need.reason}`)
    .join('\n');
  const unknowns = blueprint.completeness.criticalUnknowns.slice(0, 6).join('; ');
  return {
    name: blueprint.title.slice(0, 120),
    idea: [
      blueprint.overview.idea.value,
      blueprint.overview.objective.value !== blueprint.overview.idea.value
        ? `Objective: ${blueprint.overview.objective.value}`
        : '',
      blueprint.overview.businessModel.value !== 'Unknown'
        ? `Model: ${blueprint.overview.businessModel.value}`
        : ''
    ].filter(Boolean).join('\n\n').slice(0, 4000),
    product: blueprint.offer.what.value.slice(0, 1000),
    quantity: blueprint.offer.quantity.value.slice(0, 500),
    location: blueprint.customerContext.location.value.slice(0, 500),
    materials: blueprint.offer.makeOrBuy.value.slice(0, 1000),
    quality: blueprint.offer.quality.value.slice(0, 1000),
    extras: [
      needs ? `Suggested operational needs:\n${needs}` : '',
      unknowns ? `Critical unknowns: ${unknowns}` : '',
      blueprint.honesty
    ].filter(Boolean).join('\n\n').slice(0, 2000),
    budget: blueprint.customerContext.budget.value.slice(0, 1000),
    deadline: blueprint.timelinePhases[0]?.note.slice(0, 1000) ?? ''
  };
}

export type BlueprintRequirementDraft = {
  title: string;
  description: string;
  categorySlug: string | null;
  priority: 'critical' | 'high' | 'medium' | 'low' | 'optional';
  origin: 'ai_inferred';
  confidence: number;
  reason: string;
};

export function blueprintToRequirementDrafts(blueprint: BusinessBlueprint): BlueprintRequirementDraft[] {
  return blueprint.operationalNeeds.map((need) => ({
    title: need.title.slice(0, 160),
    description: need.reason.slice(0, 2000),
    categorySlug: need.categoryHint,
    priority: need.priority,
    origin: 'ai_inferred' as const,
    confidence: need.priority === 'critical' ? 75 : need.priority === 'high' ? 65 : 55,
    reason: need.reason.slice(0, 600)
  }));
}

export type RequirementDependencyNode = {
  id: string;
  title: string;
  dependsOn: string[];
  parallelOk: boolean;
  blocking: boolean;
};

/**
 * Deterministic dependency graph from blueprint operational needs + timeline phases.
 * Ops can edit later; this is an AI suggestion only.
 */
export function buildRequirementDependencyGraph(blueprint: BusinessBlueprint): {
  nodes: RequirementDependencyNode[];
  criticalPath: string[];
  honesty: string;
} {
  const nodes: RequirementDependencyNode[] = blueprint.operationalNeeds.map((need, index) => {
    const id = `need-${index + 1}`;
    const title = need.title;
    const lower = `${need.title} ${need.reason}`.toLowerCase();
    const dependsOn: string[] = [];
    if (index > 0 && /(install|production|launch|marketing|distribution|توزيع|تسويق|تشغيل)/i.test(lower)) {
      dependsOn.push(`need-${index}`);
    }
    if (/(construction|fit-out|إنشاء|تشطيب)/i.test(lower)) {
      const property = blueprint.operationalNeeds.findIndex((row) =>
        /(property|facility|مصنع|عقار|موقع)/i.test(row.title)
      );
      if (property >= 0 && property !== index) {
        dependsOn.push(`need-${property + 1}`);
      }
    }
    return {
      id,
      title,
      dependsOn: [...new Set(dependsOn)],
      parallelOk: need.priority === 'optional' || need.priority === 'low',
      blocking: need.priority === 'critical' || need.priority === 'high'
    };
  });

  const criticalPath = nodes.filter((node) => node.blocking).map((node) => node.id);
  return {
    nodes,
    criticalPath,
    honesty: 'Dependency graph is a labeled suggestion from blueprint needs — not a committed project schedule.'
  };
}
