import type { ComponentType, SVGProps } from 'react';
import {
  BeakerIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
  LightBulbIcon,
  MapPinIcon,
  QueueListIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import { parseProjectBrief } from '@blinkera/domain/project-analysis';
import { ExpandableText } from '@/components/project-workspace/ExpandableText';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

type BriefSection = {
  key: string;
  title: string;
  text: string;
  Icon: HeroIcon;
};

export function ProjectBriefSections({
  objective,
  titles,
  expandLabel,
  collapseLabel,
  fallbackTitle
}: {
  objective: string;
  titles: {
    idea: string;
    product: string;
    quantity: string;
    location: string;
    materials: string;
    quality: string;
    extras: string;
  };
  expandLabel: string;
  collapseLabel: string;
  fallbackTitle: string;
}) {
  const brief = parseProjectBrief(objective);
  const sections: BriefSection[] = [
    { key: 'idea', title: titles.idea, text: brief.idea, Icon: LightBulbIcon },
    { key: 'product', title: titles.product, text: brief.product, Icon: ClipboardDocumentListIcon },
    { key: 'quantity', title: titles.quantity, text: brief.quantity, Icon: QueueListIcon },
    { key: 'location', title: titles.location, text: brief.location, Icon: MapPinIcon },
    { key: 'materials', title: titles.materials, text: brief.materials, Icon: CubeIcon },
    { key: 'quality', title: titles.quality, text: brief.quality, Icon: ShieldCheckIcon },
    { key: 'extras', title: titles.extras, text: brief.extras, Icon: BeakerIcon }
  ].filter((section) => section.text.trim().length > 0);

  const structured =
    sections.length > 1 ||
    (sections.length === 1 && sections[0]?.key !== 'idea') ||
    (brief.idea && (brief.product || brief.quantity || brief.location || brief.materials || brief.quality || brief.extras));

  if (!structured) {
    return (
      <section className="pw-block">
        <div className="pw-block-head">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <ClipboardDocumentListIcon />
            </span>
            {fallbackTitle}
          </h2>
        </div>
        <ExpandableText
          text={objective}
          limit={140}
          expandLabel={expandLabel}
          collapseLabel={collapseLabel}
          className="pw-body"
        />
      </section>
    );
  }

  return (
    <div className="pw-brief-grid">
      {sections.map((section) => (
        <section key={section.key} className={`pw-brief-card${section.key === 'idea' ? ' is-lead' : ''}`}>
          <header className="pw-brief-card-head">
            <span className="pw-brief-icon" aria-hidden>
              <section.Icon />
            </span>
            <h2>{section.title}</h2>
          </header>
          <ExpandableText
            text={section.text}
            limit={section.key === 'idea' ? 150 : 100}
            expandLabel={expandLabel}
            collapseLabel={collapseLabel}
            className="pw-body"
          />
        </section>
      ))}
    </div>
  );
}
