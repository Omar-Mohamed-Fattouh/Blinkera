import { z } from 'zod';
import * as eco from '@blinkera/database/provider-ecosystem';
import { readAiEnvironment } from '@blinkera/ai/config';
import { isLiveLlmConfigured } from '@blinkera/ai/live-llm';
import {
  extractProviderDocument, providerAssistantTasks, runProviderAssistant, type AssistantSource
} from '@blinkera/ai/provider-assistant';
import {
  asList, asText, capacityFieldsFor, ecoEntityKeys, entityDef, fieldVisible, hasValue
} from '@blinkera/domain/provider-ecosystem';
import { checkDiscoveryRateLimit } from '@/lib/server/discovery-rate-limit';
import { logServerError } from '@/lib/server/logger';
import {
  checkEcoOrigin, EcoHttpError, ecoActor, ecoDb, ecoError, ecoJson, readEcoJson
} from '@/lib/server/provider-eco-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const schema = z.object({
  task: z.enum(providerAssistantTasks),
  locale: z.enum(['en', 'ar']),
  instruction: z.string().trim().max(4000).default(''),
  opportunityId: z.uuid().optional(),
  fileId: z.uuid().optional(),
  organizationId: z.string().min(1).max(128).optional()
}).strict();

const opportunityTasks = new Set([
  'understand_opportunity', 'missing_requirements', 'prepare_proposal',
  'compare_capabilities', 'suggest_questions', 'explain_fit'
]);

export async function POST(request: Request) {
  try {
    checkEcoOrigin(request);
    const input = schema.parse(await readEcoJson(request));
    const actor = await ecoActor(input.organizationId);
    if (!actor) throw new EcoHttpError(401, 'Sign in to continue.');
    const db = ecoDb();
    const access = await eco.requireProvider(db, actor, 'manage');
    const env = readAiEnvironment(process.env);
    if (!isLiveLlmConfigured(env)) {
      throw new EcoHttpError(503, 'The AI assistant is not configured. You can continue editing your profile manually.');
    }
    const limit = checkDiscoveryRateLimit({
      key: `provider-assistant:${access.organizationId}`,
      maxRequests: 20,
      windowMs: 10 * 60 * 1000
    });
    if (!limit.allowed) throw new EcoHttpError(429, 'Too many assistant requests. Please try again in a few minutes.');

    const workspace = await eco.getProviderEcoWorkspace(db, actor);
    const bundle = workspace.bundle;
    const sources: AssistantSource[] = [];
    let total = 0;
    for (const key of ecoEntityKeys) {
      if (key === 'documents') continue;
      for (const record of bundle.records[key]) {
        if (record.flagged) continue;
        const data: Record<string, unknown> = {};
        for (const field of entityDef(key).fields) {
          if (field.type === 'secret' || field.privacy === 'secret') continue;
          if (['businessEmail', 'businessPhone', 'legalName'].includes(field.key)) continue;
          if (key === 'identity' && !fieldVisible(field, record.data)) continue;
          if (hasValue(record.data[field.key])) data[field.key] = record.data[field.key];
        }
        if (!Object.keys(data).length && !Object.keys(record.attributes).length) continue;
        const text = JSON.stringify({
          entity: key,
          recordId: record.id,
          data,
          attributes: record.attributes,
          verificationStatus: record.verificationStatus,
          updatedAt: record.updatedAt
        });
        if (total + text.length > 40000) continue;
        total += text.length;
        sources.push({
          id: `${key}:${record.id}`,
          label: asText(record.data.title) || asText(record.data.displayName) || entityDef(key).en,
          text
        });
      }
    }

    if (input.instruction) {
      sources.push({ id: 'provider-input', label: 'Information provided by you', text: input.instruction });
    }
    if (input.task === 'extract_document' && !input.fileId) {
      throw new EcoHttpError(400, 'Choose a document to extract information from.');
    }
    if (input.fileId) {
      const owned = bundle.files.find((f) => f.id === input.fileId);
      if (!owned) throw new EcoHttpError(404, 'File not found.');
      const file = await eco.readProviderFile(db, actor, input.fileId);
      try {
        const text = await extractProviderDocument(env, file);
        if (!text.trim()) throw new Error('No readable text was found.');
        sources.push({ id: `file:${input.fileId}`, label: owned.fileName, text: text.slice(0, 30000) });
      } catch (error) {
        logServerError('provider_ecosystem.extraction_failed', input.fileId, error);
        throw new EcoHttpError(422, 'Text could not be extracted from this file. Try a text-based PDF or a plain-text file.');
      }
    }

    if (opportunityTasks.has(input.task) && !input.opportunityId) {
      throw new EcoHttpError(400, 'Choose an opportunity for this task.');
    }
    if (input.opportunityId || input.task === 'improve_from_matching') {
      const opportunities = await eco.listEcoOpportunities(db, actor);
      if (input.opportunityId) {
        const opportunity = opportunities.find((o) => o.id === input.opportunityId);
        if (!opportunity) throw new EcoHttpError(404, 'Opportunity not found.');
        const { fees: _fees, ...safe } = opportunity;
        void _fees;
        sources.push({ id: `opportunity:${opportunity.id}`, label: opportunity.title, text: JSON.stringify(safe) });
      } else {
        for (const opportunity of opportunities.slice(0, 8)) {
          sources.push({
            id: `match:${opportunity.id}`,
            label: opportunity.title,
            text: JSON.stringify({ title: opportunity.title, category: opportunity.category, match: opportunity.match })
          });
        }
      }
    }
    if (input.task === 'suggest_capabilities') {
      const categories = eco.providerCategories(bundle);
      const mapped = workspace.mappings.filter((m) => categories.includes(m.category)).map((m) => m.capability);
      if (mapped.length) {
        sources.push({
          id: 'category-suggestions',
          label: 'Category capability suggestions',
          text: JSON.stringify({ note: 'Possible capabilities; do not save unless the provider confirms them.', capabilities: mapped })
        });
      }
    }

    const identity = eco.single(bundle, 'identity');
    const capacityFields = capacityFieldsFor({
      providerType: asText(identity.providerTypeSlug),
      secondaryTypes: asList(identity.secondaryTypes),
      categories: eco.providerCategories(bundle)
    });

    let result: Awaited<ReturnType<typeof runProviderAssistant>>;
    try {
      result = await runProviderAssistant({
        env,
        task: input.task,
        locale: input.locale,
        instruction: input.instruction,
        sources,
        capacityFields
      });
    } catch (error) {
      logServerError('provider_ecosystem.assistant_failed', access.organizationId, error);
      throw new EcoHttpError(503, 'The AI assistant could not complete this request. No changes were saved.');
    }

    const rejected = [...result.rejected];
    const suggestions = result.output.suggestions.flatMap((suggestion) => {
      if (suggestion.entity !== 'proposal' && suggestion.recordId) {
        const records = bundle.records[suggestion.entity];
        if (!records.some((r) => r.id === suggestion.recordId)) {
          rejected.push(`${suggestion.entity}: referenced record was not found`);
          return [];
        }
      }
      // Category suggestions are prompts for the provider, not evidence of actual capabilities.
      const fields = suggestion.fields.filter((field) => {
        if (field.sourceId === 'category-suggestions') {
          rejected.push(`${suggestion.entity}.${field.field}: add this capability manually if you provide it`);
          return false;
        }
        if (suggestion.entity !== 'proposal' && field.sourceId.startsWith('opportunity:')) {
          rejected.push(`${suggestion.entity}.${field.field}: buyer requirements cannot establish provider facts`);
          return false;
        }
        return true;
      });
      return fields.length ? [{ ...suggestion, fields }] : [];
    });

    const stored = await eco.storeEcoAiSuggestion(db, actor, {
      task: input.task,
      promptVersion: result.promptVersion,
      model: result.model,
      output: {
        ...result.output,
        suggestions,
        rejected,
        opportunityId: input.opportunityId ?? null,
        sources: sources.map(({ id, label }) => ({ id, label }))
      }
    });
    return ecoJson({ data: stored });
  } catch (error) {
    return ecoError(error);
  }
}
