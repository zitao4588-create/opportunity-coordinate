import { ChevronDown, FileText, MessageCircleMore, MessageCircleWarning, Mic } from 'lucide-react';
import type { FieldSource } from '../../lib/opportunity-schema';
import { audiences, profile } from '../../lib/participation';

export function ReadingFilters({ audience, onAudience, feedback, onToggle }: {
  audience: string;
  onAudience?: (value: string) => void;
  feedback: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      {onAudience && (
        <label className="reader-select" data-active={Boolean(audience)}>
          {audience || '适合谁'} <ChevronDown size={14} aria-hidden="true" />
          <select aria-label="适合谁" value={audience} onChange={event => onAudience(event.target.value)}>
            <option value="">全部人群</option>
            {audiences.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="pick-voices btn-press" aria-pressed={feedback} onClick={onToggle}>
        <span className="reader-switch" aria-hidden="true" />只看真人反馈
      </button>
    </>
  );
}

export function AudienceTags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <span className="audience-tags">
      <span className="sr-only">适合</span>
      {tags.map(tag => (
        <span className="audience-tag" data-audience={tag} key={tag}>{tag}</span>
      ))}
    </span>
  );
}

// A public account can describe a setback as well as a success.
function EvidenceMark({ voice }: { voice?: FieldSource }) {
  const kind = voice?.kind ?? '规则';
  const [Icon, fallback] = kind === '访谈' ? [Mic, '公开访谈'] as const
    : kind === '受阻' ? [MessageCircleWarning, '受阻记录'] as const
    : kind === '亲历' ? [MessageCircleMore, '真人反馈'] as const
    : [FileText, '规则依据'] as const;
  const label = voice?.badge ?? fallback;
  return (
    <span className="evidence-mark" data-voice={kind} title={voice ? label + ' · ' + voice.by : label}>
      <Icon size={14} strokeWidth={1.9} aria-hidden="true" />
      <span className="evidence-label">{label}</span>
    </span>
  );
}

// The surrounding button owns the action (expand on the home page, select in the library).
export function OpportunitySummary({ rank, id, name, voice, fallback }: {
  rank: number;
  id: string;
  name: string;
  voice?: FieldSource;
  fallback?: string;
}) {
  const {tags, brief} = profile(id);
  return (
    <>
      <span className="reading-order tabular">{String(rank).padStart(2, '0')}</span>
      <span className="col-main">
        <strong className="reading-title">{name}</strong>
        <AudienceTags tags={tags} />
      </span>
      <span className="reading-brief">{brief || fallback}</span>
      <EvidenceMark voice={voice} />
    </>
  );
}
