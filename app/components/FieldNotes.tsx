import { ArrowUpRight } from 'lucide-react';
import FieldRoutes, { SharedAccountLink } from './FieldRoutes';
import type { SharedAccount } from '../../lib/shared-accounts';
import MeasureText from './MeasureText';
import { hasPersonalAccount, primaryAccount, opportunityPath, type FieldReview } from '../../lib/opportunity-schema';

export default function FieldNotes({ review, id, compact = false, shared }: {
  review: FieldReview;
  id: string;
  compact?: boolean;
  shared?: SharedAccount;
}) {
  const accounts = hasPersonalAccount(review);
  const lead = primaryAccount(review) ?? review.sources[0];
  const heading = accounts ? '亲历与规则对照' : '依据与限制';

  if (compact) {
    return (
      <div className="field-brief">
        <div className="field-kicker">
          <strong>{heading}</strong>
          <a href={opportunityPath(id) + '#feedback'}>查看 {review.sources.length} 条来源 →</a>
        </div>
        <p><MeasureText value={lead.summary} /></p>
        <small>{lead.by}{lead.date && ' · ' + lead.date}{accounts && ' · 未核账'}</small>
        {lead.disclosure && <small>{lead.disclosure}</small>}
      </div>
    );
  }

  return (
    <section className="archive-section field-section" id="feedback" aria-labelledby="field-heading">
      <div className="field-kicker">
        <h2 id="field-heading">{heading}</h2>
        <span className="tabular">资料核对 {review.checked_at}</span>
      </div>
      {accounts && (
        <p className="field-intro">亲历和访谈来自公开原文，未核对个人流水。平台报价和个人收入分别列出。</p>
      )}
      <ol className="field-list">
        {review.sources.map((source) => (
          <li key={source.url} data-kind={source.kind}>
            <span className="field-kind">{source.kind}</span>
            <div>
              <a href={source.url} data-event="source_click" data-entry="detail"
                data-record={id} data-source="evidence" target="_blank" rel="noopener noreferrer nofollow">
                <span>{source.by}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
                {source.date && <time className="tabular" dateTime={source.date}>{source.date}</time>}
              </a>
              <p><MeasureText value={source.summary} /></p>
              {source.disclosure && <small>{source.disclosure}</small>}
            </div>
          </li>
        ))}
      </ol>
      <SharedAccountLink group={shared} />
    </section>
  );
}

export function FieldActions({ id, review, caution, initialIndex = 0 }: {
  id: string; review: FieldReview; caution: boolean; initialIndex?: number;
}) {
  return (
    <div className="field-section">
      <FieldRoutes key={id + ':' + initialIndex} id={id} items={review.routes} initialIndex={initialIndex} entry="detail" />
      <p className="field-try">
        <strong>{caution ? '注意事项' : '第一步与投入限制'}</strong>{' '}
        <MeasureText value={review.test} />
      </p>
    </div>
  );
}
