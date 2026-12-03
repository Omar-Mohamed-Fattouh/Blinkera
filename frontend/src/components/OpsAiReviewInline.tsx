import { buildOpsReviewPackage } from '@blinkera/ai/ops-review';

export async function OpsAiReviewInline({
  name,
  objective,
  budget,
  deadline,
  analysisSummary,
  requirementTitles,
  labels
}: {
  name: string;
  objective: string;
  budget: string;
  deadline: string;
  analysisSummary: string | null;
  requirementTitles: string[];
  labels: {
    heading: string;
    missing: string;
    risks: string;
    questions: string;
    strategy: string;
    categories: string;
  };
}) {
  const review = await buildOpsReviewPackage({
    name,
    objective,
    budget,
    deadline,
    analysisSummary,
    requirementTitles
  });

  return (
    <div className="ops-analysis-panel">
      <p className="ops-analysis-kicker">{labels.heading} · {review.adapter}</p>
      <p>{review.projectSummary}</p>
      <p className="muted">{review.budgetInterpretation}</p>
      {review.fallbackReason ? <p className="notice">{review.fallbackReason}</p> : null}
      <p className="notice">{review.honesty}</p>
      {review.missingInformation.length > 0 ? (
        <>
          <p><strong>{labels.missing}</strong></p>
          <ul className="summary-list">
            {review.missingInformation.slice(0, 5).map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      ) : null}
      {review.risks.length > 0 ? (
        <>
          <p><strong>{labels.risks}</strong></p>
          <ul className="summary-list">
            {review.risks.slice(0, 4).map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      ) : null}
      {review.suggestedQuestions.length > 0 ? (
        <>
          <p><strong>{labels.questions}</strong></p>
          <ul className="summary-list">
            {review.suggestedQuestions.slice(0, 4).map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      ) : null}
      {review.suggestedCategories.length > 0 ? (
        <p><strong>{labels.categories}:</strong> {review.suggestedCategories.join(', ')}</p>
      ) : null}
      <p><strong>{labels.strategy}:</strong> {review.publishingStrategy}</p>
    </div>
  );
}
