import type { DiscoveryAnswer } from '@blinkera/domain/business-discovery';
import type { BuyerAssistantInput } from '../buyer-assistant';
import type { CeoMetricsInput } from '../ceo-insights';

export const clothingDiscoveryAnswers: DiscoveryAnswer[] = [
  { dimension: 'goal', questionId: 'goal_outcome', question: 'goal', answer: 'Launch clothing brand', skipped: false, source: 'customer_confirmed' },
  { dimension: 'situation', questionId: 'situation_new_or_existing', question: 'sit', answer: 'Brand new', skipped: false, source: 'customer_confirmed' },
  { dimension: 'financial', questionId: 'financial_budget', question: 'budget', answer: 'EGP 300000', skipped: false, source: 'customer_confirmed' },
  { dimension: 'location', questionId: 'location_ops', question: 'loc', answer: 'Cairo local', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_offer', question: 'offer', answer: 'Casual apparel', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_make_or_buy', question: 'make', answer: 'Manufacture', skipped: false, source: 'customer_confirmed' }
];

export const packagingProposalInput = {
  summary: 'We will deliver a complete packaging line with QC samples and staged shipment for food-grade cartons.',
  priceAmount: '45000.00',
  currency: 'EGP',
  deliveryTimeline: '5 weeks after artwork approval',
  commercialTerms: '40% deposit, 60% before shipment, two revision rounds.',
  providerListed: true,
  providerCategoryMatch: true,
  opportunityCategorySlug: 'packaging-and-printing',
  peerPriceAmounts: ['50000.00', '42000.00']
};

export const foodPlantOpsInput = {
  name: 'Food plant',
  objective: 'Establish a small food manufacturing line in Giza',
  budget: 'EGP 2,000,000',
  deadline: '9 months',
  requirementTitles: ['Machinery', 'Packaging', 'Licensing']
};

export const clothingProjectAnalysisInput = {
  name: 'Clothing brand launch',
  objective: 'Start a casual apparel brand with local manufacturing in Cairo',
  budget: 'EGP 300000',
  deadline: '6 months'
};

export const buyerAssistDraftInput: BuyerAssistantInput = {
  projectName: 'Clothing brand launch',
  projectStatus: 'draft',
  objective: 'Launch casual apparel with local manufacturing',
  budget: 'EGP 300000',
  shortlistedCount: 0,
  publishedOpportunityCount: 0,
  requirementCount: 0
};

export const ceoSparseMetrics: CeoMetricsInput = {
  customerOrganizations: 12,
  providerOrganizations: 40,
  listedProviders: 8,
  verifiedProviders: 0,
  projects: 20,
  opportunities: 15,
  publishedOpportunities: 5,
  proposals: 0,
  agreements: 2,
  recordedAgreements: 0,
  publishedReviews: 0
};
