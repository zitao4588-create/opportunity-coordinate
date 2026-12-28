import { ChevronDown } from 'lucide-react';
import { displaySourceText } from '../../lib/radar-state';
import MeasureText from './MeasureText';

// Imported listings can contain several snippets of the original careers
// page. Keep the Chinese review separate from those source quotations.
export default function SourceExcerpt({ value, lead, archive = false }: {
  value?: string;
  lead?: string;
  archive?: boolean;
}) {
  const text = displaySourceText(value);
  const className = archive ? 'archive-summary-text' : 'dossier-fact-body';
  if (!text.includes(' | ') || /[\u3400-\u9fff]/.test(text)) {
    return <p className={className}>{lead}<MeasureText value={text} /></p>;
  }
  const parts = text.split(' | ').map((part) => part.replace(/\s*·\s*$/, '').trim()).filter(Boolean);
  const show = text.length > 220 && parts.length > 2 ? 2 : parts.length;
  const snippets = parts.map((part, index) => <p key={index} dir="auto">{part}</p>);
  return (
    <div className={className}>
      {lead && <p>{lead}</p>}
      <figure className="source-excerpt">
        <figcaption>原页摘录</figcaption>
        <blockquote>{snippets.slice(0, show)}</blockquote>
        {show < parts.length && (
          <details>
            <summary>
              <span className="excerpt-more">查看其余 {parts.length - show} 段</span>
              <span className="excerpt-less">收起摘录</span>
              <ChevronDown size={16} absoluteStrokeWidth strokeWidth={1.5} aria-hidden="true" />
            </summary>
            <blockquote>{snippets.slice(show)}</blockquote>
          </details>
        )}
      </figure>
    </div>
  );
}
