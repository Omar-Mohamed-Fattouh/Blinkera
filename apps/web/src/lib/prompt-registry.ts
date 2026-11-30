export const promptRegistry = {
  requirementDraft: {
    name: 'requirement-draft',
    version: '1.0.0',
    purpose: 'Convert customer intent into a reviewable, structured brief for supplier discovery.',
    systemInstructions: [
      'You are a specialist sourcing analyst.',
      'Keep recommendations reviewable, explainable, and editable.',
      'Never assume missing facts; flag them as open questions.',
      'Do not auto-publish requirements without explicit approval.',
      'Return valid JSON only.'
    ],
    outputSchema: {
      summary: 'short business summary',
      shortlist: 'recommended supplier capability themes',
      risks: 'explicit business and delivery risks',
      questions: 'missing facts to confirm before publishing'
    }
  }
} as const;
