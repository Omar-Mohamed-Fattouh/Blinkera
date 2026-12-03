import { presentAnalysisItemContent } from '@blinkera/domain/project-analysis';

export function splitLabeledContent(content: string): { label: string; value: string } | null {
  const presented = presentAnalysisItemContent(content).trim();
  const match = presented.match(/^([^:\n]{2,96}):\s*([\s\S]+)$/);
  if (!match) {
    return null;
  }
  const label = match[1]!.trim();
  const value = match[2]!.trim();
  if (!label || !value) {
    return null;
  }
  return { label, value };
}

export function previewLine(value: string, max = 110): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export function shortProjectId(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}
