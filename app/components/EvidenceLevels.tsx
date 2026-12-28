'use client';

import { useState } from 'react';
import { evidenceLabels } from '../../lib/opportunity-schema';

const explanations = [
  '缺少可核对的公开信息，暂时无法判断这个渠道是否可用。',
  '确认过网址能打开。能否申请、如何结算，还需要查看正式规则。',
  '已读过官网公开规则。实际签约资格、能否接单和最终到账仍需分别核实。',
  '有经复核的入驻记录。平台是否提供订单，还要看后续成交凭证。',
  '有经复核的交易记录。订单金额和实际到手的金额可能不同。',
  '有经复核的到账记录。到账金额还没有扣除全部成本，也不代表未来的收益。',
];

export default function EvidenceLevels() {
  const [level, setLevel] = useState(2);
  return (
    <div className="level-reader">
      <div className="casebook-levels-list tabular" role="group" aria-label="选择证据等级">
        {evidenceLabels.map((label, index) => (
          <button
            className="casebook-level-item btn-press"
            key={label} type="button" aria-pressed={level === index}
            aria-controls="level-note" onClick={() => setLevel(index)}
          >
            <strong className="casebook-level-code">L{index}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div id="level-note" className="level-note" role="status" aria-atomic="true">
        <p key={level} className="switch-surface">
          <strong>L{level} · {evidenceLabels[level]}</strong>
          {explanations[level]}
        </p>
      </div>
    </div>
  );
}
