import { generateBusinessBlueprint, type GenerateBlueprintResult } from './blueprint';
import { assistBuyerProject, type BuyerAssistantInput, type BuyerAssistantResult } from './buyer-assistant';
import { interpretCeoMetrics, type CeoInsightsResult, type CeoMetricsInput } from './ceo-insights';
import {
  runConversationalDiscoveryTurn,
  type ConversationalDiscoveryResult,
  type RunConversationalDiscoveryInput
} from './conversational-discovery';
import { runDiscoveryTurn, type DiscoveryTurnResult, type RunDiscoveryTurnInput } from './discovery';
import { embedText, type EmbeddingResult } from './embeddings';
import { extractDocumentText, type DocumentExtractionResult } from './multimodal';
import { buildOpsReviewPackage, type OpsReviewPackage } from './ops-review';
import { analyzeProjectRequest, type AnalyzeProjectOptions, type ProjectAnalysisResult } from './project-analysis';
import { draftProviderProposal, type ProposalDraftInput, type ProposalDraftResult } from './proposal-draft';
import { evaluateProposalWithAi, type ProposalEvaluationResult } from './proposal-evaluation';
import { runResearchAgent, type ResearchResult } from './research';
import type { DeterministicProposalScoreInput } from '@blinkera/domain/proposal-scoring';
import type { ProjectAnalysisInput } from '@blinkera/domain/project-analysis';
import type { DiscoveryAnswer } from '@blinkera/domain/business-discovery';
import type { AiUsageRecorder } from './usage';

export type AiWorkflow =
  | 'business_discovery_turn'
  | 'business_discovery_chat'
  | 'business_blueprint_generate'
  | 'project_analysis'
  | 'ops_review_package'
  | 'proposal_evaluation'
  | 'research_gather'
  | 'buyer_assist'
  | 'provider_proposal_draft'
  | 'ceo_insights'
  | 'embedding_generate'
  | 'document_extract';

export type OrchestratorOptions = {
  environment?: Readonly<Record<string, string | undefined>>;
  usage?: AiUsageRecorder;
  organizationId?: string | null;
  projectId?: string | null;
};

/**
 * Central AI orchestrator entry — routes to specialized workflows.
 * Does not mutate business tables; callers persist after authz.
 */
export async function runAiWorkflow(
  workflow: 'business_discovery_turn',
  input: RunDiscoveryTurnInput,
  options?: OrchestratorOptions
): Promise<DiscoveryTurnResult>;
export async function runAiWorkflow(
  workflow: 'business_discovery_chat',
  input: RunConversationalDiscoveryInput,
  options?: OrchestratorOptions
): Promise<ConversationalDiscoveryResult>;
export async function runAiWorkflow(
  workflow: 'business_blueprint_generate',
  input: { idea: string; answers: DiscoveryAnswer[] },
  options?: OrchestratorOptions
): Promise<GenerateBlueprintResult>;
export async function runAiWorkflow(
  workflow: 'project_analysis',
  input: ProjectAnalysisInput,
  options?: OrchestratorOptions
): Promise<ProjectAnalysisResult>;
export async function runAiWorkflow(
  workflow: 'ops_review_package',
  input: {
    name: string;
    objective: string;
    budget: string;
    deadline: string;
    analysisSummary?: string | null;
    requirementTitles?: string[];
  },
  options?: OrchestratorOptions
): Promise<OpsReviewPackage>;
export async function runAiWorkflow(
  workflow: 'proposal_evaluation',
  input: DeterministicProposalScoreInput,
  options?: OrchestratorOptions
): Promise<ProposalEvaluationResult>;
export async function runAiWorkflow(
  workflow: 'research_gather',
  input: { query: string; contextHints?: string[] },
  options?: OrchestratorOptions
): Promise<ResearchResult>;
export async function runAiWorkflow(
  workflow: 'buyer_assist',
  input: BuyerAssistantInput,
  options?: OrchestratorOptions
): Promise<BuyerAssistantResult>;
export async function runAiWorkflow(
  workflow: 'provider_proposal_draft',
  input: ProposalDraftInput,
  options?: OrchestratorOptions
): Promise<ProposalDraftResult>;
export async function runAiWorkflow(
  workflow: 'ceo_insights',
  input: CeoMetricsInput,
  options?: OrchestratorOptions
): Promise<CeoInsightsResult>;
export async function runAiWorkflow(
  workflow: 'embedding_generate',
  input: { text: string },
  options?: OrchestratorOptions
): Promise<EmbeddingResult>;
export async function runAiWorkflow(
  workflow: 'document_extract',
  input: { fileName: string; mimeType: string; content: string },
  options?: OrchestratorOptions
): Promise<DocumentExtractionResult>;
export async function runAiWorkflow(
  workflow: AiWorkflow,
  input: unknown,
  options: OrchestratorOptions = {}
): Promise<
  | DiscoveryTurnResult
  | ConversationalDiscoveryResult
  | GenerateBlueprintResult
  | ProjectAnalysisResult
  | OpsReviewPackage
  | ProposalEvaluationResult
  | ResearchResult
  | BuyerAssistantResult
  | ProposalDraftResult
  | CeoInsightsResult
  | EmbeddingResult
  | DocumentExtractionResult
> {
  switch (workflow) {
    case 'business_discovery_turn':
      return runDiscoveryTurn(input as RunDiscoveryTurnInput, options);
    case 'business_discovery_chat':
      return runConversationalDiscoveryTurn(input as RunConversationalDiscoveryInput, options);
    case 'business_blueprint_generate':
      return generateBusinessBlueprint(input as { idea: string; answers: DiscoveryAnswer[] }, options);
    case 'project_analysis':
      return analyzeProjectRequest(input as ProjectAnalysisInput, options as AnalyzeProjectOptions);
    case 'ops_review_package':
      return buildOpsReviewPackage(input as {
        name: string;
        objective: string;
        budget: string;
        deadline: string;
        analysisSummary?: string | null;
        requirementTitles?: string[];
      }, options);
    case 'proposal_evaluation':
      return evaluateProposalWithAi(input as DeterministicProposalScoreInput, options);
    case 'research_gather':
      return runResearchAgent(input as { query: string; contextHints?: string[] }, options);
    case 'buyer_assist':
      return assistBuyerProject(input as BuyerAssistantInput, options);
    case 'provider_proposal_draft':
      return draftProviderProposal(input as ProposalDraftInput, options);
    case 'ceo_insights':
      return interpretCeoMetrics(input as CeoMetricsInput, options);
    case 'embedding_generate':
      return embedText((input as { text: string }).text, options);
    case 'document_extract':
      return extractDocumentText(input as { fileName: string; mimeType: string; content: string });
    default: {
      const exhaustive: never = workflow;
      throw new Error(`Unsupported AI workflow: ${String(exhaustive)}`);
    }
  }
}
