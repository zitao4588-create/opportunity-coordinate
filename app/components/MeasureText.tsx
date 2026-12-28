// Preserve the original text for copying and search. Only short numeric phrases
// need protection from line breaks between CJK characters on narrow screens.
const measure = /(\d{4} ?年 ?\d{1,2} ?月 ?\d{1,2} ?日|(?:至少|最多)?[一二三四五六七八九十百两]{1,4}(?:个工作日|个小时|小时|个月|分钟|年|天|周)|\d{1,9}(?:,\d{3}){0,2}(?:\.\d{1,4})?[ \u00a0]?(?:万?美元|港元|欧元|日元|英镑|加元|澳元|元人民币|万元|元|个工作日|个自然日|个小时|小时|个月|分钟|天|周|%))/gu;

export default function MeasureText({ value }: { value: string }) {
  const parts = value.split(measure);
  if (parts.length === 1) return value;
  return parts.map((part, index) => index % 2
    ? <span key={index} className="inline-measure">{part}</span>
    : part);
}
