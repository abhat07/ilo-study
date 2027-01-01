import type { MarkPoint } from '../types';
import { creditOf, isFiller, noCode } from '../engine/marking';
import { Icon } from './Icon';

/** Split paired **text** into safe text and underlined nodes. Unmatched markers are stripped. */
export function markLineParts(value: string): ({ text: string } | { fix: string })[] {
  const parts: ({ text: string } | { fix: string })[] = [];
  const re = /\*\*([\s\S]*?)\*\*/g;
  let at = 0, match: RegExpExecArray | null;
  while ((match = re.exec(value))) {
    if (match.index > at) parts.push({ text: value.slice(at, match.index).replace(/\*/g, '') });
    parts.push({ fix: match[1].replace(/\*/g, '') }); at = match.index + match[0].length;
  }
  const tail = value.slice(at).replace(/\*/g, '');
  if (tail) parts.push({ text: tail });
  return parts;
}

export function MarkPoints({ points }: { points: MarkPoint[] }) {
  return <ul class="mark-points">{points.map((p, i) => {
    const credit = creditOf(p), label = credit === 'full' ? 'Right' : credit === 'half' ? 'Half right' : 'Missed';
    const line = noCode(p.line ?? '') || p.point, note = noCode(p.note ?? ''); // marks saved before the marker's text was cleaned
    return <li class={credit === 'full' ? 'ok' : credit === 'half' ? 'half' : 'miss'} key={i}>
      <span class="mark-point-main"><span class="mark-point-icon" role="img" aria-label={label}><Icon name={credit === 'full' ? 'check' : credit === 'half' ? 'half' : 'close'} size={15} /></span>
        <span class="mark-point-line">{markLineParts(line).map((part, j) => 'fix' in part ? <span class="fix" key={j}>{part.fix}</span> : <span key={j}>{part.text}</span>)}</span>
        <span class="mark-point-credit">{credit === 'full' ? '1' : credit === 'half' ? '½' : '0'}</span>
      </span>
      {note && !(credit === 'full' && isFiller(note)) && <span class="mark-point-note">({note})</span>}
    </li>;
  })}</ul>;
}
