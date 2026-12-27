import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { capacityFieldsFor, entityDef, asList, asText, type EcoEntityKey } from '@blinkera/domain/provider-ecosystem';
import * as s from './schema';
import {
  audit, conflict, invalid, loadProviderBundle, lockKey, missing, providerCategories,
  requireProvider, single, type EcoActor, type EcoDb
} from './provider-eco-core';
import { saveProviderRecordTx } from './provider-eco-profile';

export async function storeEcoAiSuggestion(
  db: EcoDb,
  actor: EcoActor,
  input: { task: string; promptVersion: string; model: string; output: unknown }
) {
  const access = await requireProvider(db, actor, 'manage');
  const [row] = await db.insert(s.providerAiSuggestions).values({
    organizationId: access.organizationId,
    createdBy: actor.userId,
    task: input.task,
    promptVersion: input.promptVersion,
    model: input.model,
    output: input.output as Record<string, unknown>
  }).returning();
  return row!;
}

export async function listEcoAiSuggestions(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'manage');
  return db.select().from(s.providerAiSuggestions)
    .where(eq(s.providerAiSuggestions.organizationId, access.organizationId))
    .orderBy(desc(s.providerAiSuggestions.createdAt)).limit(20);
}

const storedSchema = z.object({
  answer: z.string(),
  suggestions: z.array(z.object({
    entity: z.string(),
    recordId: z.string().nullable(),
    fields: z.array(z.object({
      field: z.string(),
      value: z.union([z.string(), z.array(z.string()), z.boolean()]),
      sourceId: z.string(),
      quote: z.string(),
      confidence: z.number()
    }))
  })),
  questions: z.array(z.string())
}).passthrough();

export async function decideEcoAiSuggestion(
  db: EcoDb,
  actor: EcoActor,
  input: {
    id: string;
    decision: 'apply' | 'dismiss';
    confirmed?: boolean;
    suggestionIndex?: number;
    corrections?: Record<string, unknown>;
  }
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    await lockKey(tx, `ai:${input.id}`);
    const [row] = await tx.select().from(s.providerAiSuggestions).where(and(
      eq(s.providerAiSuggestions.id, input.id),
      eq(s.providerAiSuggestions.organizationId, access.organizationId)
    )).limit(1);
    if (!row) return missing();
    if (row.status !== 'pending') return conflict('This suggestion has already been handled.');

    if (input.decision === 'dismiss' && input.suggestionIndex !== undefined) {
      const output = storedSchema.parse(row.output);
      const index = input.suggestionIndex;
      if (!Number.isInteger(index) || !output.suggestions[index]) return missing();
      const remaining = output.suggestions.filter((_, i) => i !== index);
      await tx.update(s.providerAiSuggestions).set({
        output: { ...output, suggestions: remaining },
        status: remaining.length ? 'pending' : 'dismissed',
        decidedAt: remaining.length ? null : new Date()
      }).where(eq(s.providerAiSuggestions.id, row.id));
      await audit(tx, {
        organizationId: access.organizationId,
        actorUserId: actor.userId,
        action: 'ai.suggestion_dismissed',
        entityType: 'ai_suggestion',
        entityId: row.id,
        details: { suggestionIndex: index }
      });
      return { status: remaining.length ? 'pending' as const : 'dismissed' as const };
    }
    if (input.decision === 'dismiss') {
      await tx.update(s.providerAiSuggestions).set({ status: 'dismissed', decidedAt: new Date() })
        .where(eq(s.providerAiSuggestions.id, row.id));
      return { status: 'dismissed' as const };
    }
    if (input.confirmed !== true) return invalid('Confirm the suggestion before saving it.');
    const output = storedSchema.parse(row.output);
    const index = input.suggestionIndex ?? 0;
    const suggestion = output.suggestions[index];
    if (!suggestion) return missing();
    if (suggestion.entity === 'proposal') return invalid('Review proposal drafts in the proposal editor.');

    const entity = suggestion.entity as EcoEntityKey;
    const def = entityDef(entity);
    const bundle = await loadProviderBundle(tx, access.organizationId);
    const identity = single(bundle, 'identity');
    const attrs = entity === 'capacity' ? capacityFieldsFor({
      providerType: asText(identity.providerTypeSlug),
      secondaryTypes: asList(identity.secondaryTypes),
      categories: providerCategories(bundle)
    }) : [];

    const values: Record<string, unknown> = Object.fromEntries(suggestion.fields.map((f) => [f.field, f.value]));
    for (const [key, value] of Object.entries(input.corrections ?? {})) {
      if (!(key in values)) invalid(`Unknown correction field: ${key}`);
      values[key] = value;
    }
    const data: Record<string, unknown> = {};
    const attributes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      if (def.fields.some((f) => f.key === key)) data[key] = value;
      else if (attrs.some((f) => f.key === key)) attributes[key] = value;
      else invalid(`Unsupported field: ${key}`);
    }

    const sourceRefs = [...new Set(suggestion.fields.map((f) => f.sourceId))].join(',');
    const confidence = Math.round(suggestion.fields.reduce((sum, f) => sum + f.confidence, 0) / suggestion.fields.length);
    const saved = await saveProviderRecordTx(tx, actor, entity, {
      ...(suggestion.recordId && !def.singleton ? { id: suggestion.recordId } : {}),
      data,
      ...(Object.keys(attributes).length ? { attributes } : {})
    }, {
      source: row.task === 'extract_document' ? 'document_extraction' : 'ai_assisted',
      sourceRef: `${row.id}:${sourceRefs}`.slice(0, 1000),
      confidence
    });

    // Record field-level provenance for each extracted field.
    await tx.insert(s.providerFieldProvenance).values(suggestion.fields.map((f) => ({
      organizationId: access.organizationId,
      entityType: entity,
      entityId: saved.id,
      field: def.fields.some((d) => d.key === f.field) ? f.field : `attributes.${f.field}`,
      source: input.corrections && f.field in input.corrections
        ? 'provider_reported'
        : row.task === 'extract_document' ? 'document_extraction' : 'ai_assisted',
      sourceRef: `${f.sourceId}: ${f.quote}`.slice(0, 1000),
      confidence: Math.round(f.confidence),
      actorUserId: actor.userId
    })));

    const remaining = output.suggestions.filter((_, i) => i !== index);
    await tx.update(s.providerAiSuggestions).set({
      output: { ...output, suggestions: remaining },
      status: remaining.length ? 'pending' : 'applied',
      decidedAt: remaining.length ? null : new Date()
    }).where(eq(s.providerAiSuggestions.id, row.id));
    await audit(tx, {
      organizationId: access.organizationId,
      actorUserId: actor.userId,
      action: 'ai.suggestion_applied',
      entityType: entity,
      entityId: saved.id,
      details: { suggestionId: row.id }
    });
    return { status: 'applied' as const, id: saved.id };
  });
}
