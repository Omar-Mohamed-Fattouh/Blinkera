export type TranslateFn = {
  (key: string, values?: Record<string, string | number | Date>): string;
  has: (key: string) => boolean;
};

export function discoveryStageLabel(t: TranslateFn, stage: string): string {
  const key = `stages.${stage}`;
  return t.has(key) ? t(key) : stage.replaceAll('_', ' ');
}

export function discoveryDimensionLabel(t: TranslateFn, dimension: string): string {
  const key = `dimensions.${dimension}`;
  return t.has(key) ? t(key) : dimension;
}

export function discoveryQuestionPrompt(t: TranslateFn, questionId: string, fallback: string): string {
  const key = `questions.${questionId}.prompt`;
  return t.has(key) ? t(key) : fallback;
}

export function discoveryQuestionWhy(t: TranslateFn, questionId: string, fallback: string): string {
  const key = `questions.${questionId}.why`;
  return t.has(key) ? t(key) : fallback;
}

export function discoveryOptionLabel(
  t: TranslateFn,
  questionId: string,
  option: string
): string {
  const slug = option
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const key = `questions.${questionId}.options.${slug}`;
  return t.has(key) ? t(key) : option;
}

export function discoveryAnswerLabel(
  t: TranslateFn,
  questionId: string,
  answer: string
): string {
  return discoveryOptionLabel(t, questionId, answer);
}
