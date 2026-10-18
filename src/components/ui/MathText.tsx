import React from 'react';

/**
 * Splits text into plain parts and fractions. "2/5" is a fraction; dates such as 23/10/2026
 * and longer chains are left alone.
 */
const FRACTION = /(?<![\d/.])(\d{1,4})\/(\d{1,4})(?![\d/])/g;

export function splitFractions(text: string): Array<string | { top: string; bottom: string }> {
  const parts: Array<string | { top: string; bottom: string }> = [];
  let last = 0;
  for (const m of text.matchAll(FRACTION)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push({ top: m[1], bottom: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** Text with fractions written the way children write them: the top number over the bottom number. */
export const MathText: React.FC<{ text: string | null | undefined; className?: string }> = ({ text, className }) => {
  if (!text) return null;
  const parts = splitFractions(text);
  if (parts.length === 1 && typeof parts[0] === 'string') return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      {parts.map((p, i) => typeof p === 'string' ? <React.Fragment key={i}>{p}</React.Fragment> : (
        <span key={i} className="inline-flex flex-col items-center align-middle mx-1 leading-none text-[0.95em] font-semibold" role="math" aria-label={`${p.top} over ${p.bottom}`}>
          <span aria-hidden="true" className="px-0.5 pb-px">{p.top}</span>
          <span aria-hidden="true" className="px-0.5 pt-px border-t-[1.5px] border-current">{p.bottom}</span>
        </span>
      ))}
    </span>
  );
};
