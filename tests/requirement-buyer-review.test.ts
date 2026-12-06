import { describe, expect, it } from 'vitest';
import {
  classifyCustomerReviewItem,
  isOpsInternalAnalysisContent,
  presentAnalysisItemContent
} from '../shared/domain/src/project-analysis';
import { canDeleteProject } from '../shared/domain/src/projects';
import {
  canBuyerDecideRequirement,
  canPublishProjectRequirement
} from '../shared/domain/src/requirements';

describe('buyer requirement review separation', () => {
  it('hides ops-internal analysis content from customer approval surfaces', () => {
    expect(isOpsInternalAnalysisContent('[ops-internal] Prepare public brief')).toBe(true);
    expect(classifyCustomerReviewItem({
      kind: 'risk',
      content: '[ops-internal] Provider matching validation'
    })).toBe('hidden_ops');
    expect(presentAnalysisItemContent('[ops-internal] Ask for MOQ')).toBe('Ask for MOQ');
  });

  it('treats missing and risk gaps as notices, not Accept/Reject needs', () => {
    expect(classifyCustomerReviewItem({
      kind: 'missing',
      content: 'Fabric GSM is missing.'
    })).toBe('notice');
    expect(classifyCustomerReviewItem({
      kind: 'suggested',
      content: 'Branding & Visual Identity: helpful but optional'
    })).toBe('recommendation');
  });

  it('keeps buyer confirmation separate from opportunity publish readiness', () => {
    expect(canBuyerDecideRequirement('suggested')).toBe(true);
    expect(canPublishProjectRequirement('suggested')).toBe(false);
    expect(canPublishProjectRequirement('approved')).toBe(true);
    expect(canDeleteProject('awaiting_review')).toBe(true);
    expect(canDeleteProject('approved')).toBe(true);
    expect(canDeleteProject('active')).toBe(false);
  });
});
