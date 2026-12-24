import type { BriefSectionKey } from '@blinkera/domain/conversational-discovery';

/**
 * Canonical layout of the project brief. Shared by the Brief Studio (client) and the
 * read-only brief snapshot on the project page (server), so both render the same structure.
 */
export const BRIEF_SECTION_FIELDS: Array<{
  key: BriefSectionKey;
  fields: string[];
  mandatoryFields: string[];
}> = [
  {
    key: 'overview',
    fields: ['objective', 'businessType', 'industry', 'targetMarket', 'location'],
    mandatoryFields: ['objective', 'location']
  },
  {
    key: 'productOrService',
    fields: ['description', 'categories', 'technicalSpecs', 'qualityExpectations', 'customization'],
    mandatoryFields: ['description']
  },
  {
    key: 'budgetAndResources',
    fields: ['estimatedBudget', 'availableResources', 'budgetAllocation', 'financialConstraints'],
    mandatoryFields: ['estimatedBudget']
  },
  {
    key: 'executionRequirements',
    fields: [
      'requiredServices',
      'requiredSuppliers',
      'productionRequirements',
      'operationalRequirements',
      'dependencies'
    ],
    mandatoryFields: ['requiredServices']
  },
  {
    key: 'timeline',
    fields: ['expectedLaunchDate', 'deliveryDates', 'milestones'],
    mandatoryFields: []
  },
  {
    key: 'additionalInfo',
    fields: ['preferences', 'constraints', 'risks', 'unresolvedDecisions'],
    mandatoryFields: []
  }
];
