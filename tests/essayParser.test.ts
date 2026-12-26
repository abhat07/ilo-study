import { describe, expect, it } from 'vitest';
import { parsePaperXml } from '../src/papers/parse';

const p = (text: string, level?: number, num = '1') => `<w:p>${level === undefined ? '' : `<w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${num}"/></w:numPr></w:pPr>`}<w:r><w:t>${text}</w:t></w:r></w:p>`;

describe('typed essay question parsing', () => {
  it('keeps level-zero parts and model outlines together, including numbered outline lines', () => {
    const xml = [p('Synthetic exam'), p('SECTION 2'), p('22.Discuss the invented cell response.'), p('Compare invented control A and invented treatment B.', 0, '5'), p('Model answer/outline', 0, '8'), p('1. The invented response rises in condition B.', 0, '9'), p('23.Evaluate the invented second experiment.')].join('');
    const paper = parsePaperXml(xml);
    expect(paper.essays).toHaveLength(2);
    expect(paper.essays[0].prompt).toContain('(a) Compare invented control A and invented treatment B.');
    expect(paper.essays[0].outline).toContain('1. The invented response rises in condition B.');
    expect(paper.essays[1].prompt).toBe('Evaluate the invented second experiment.');
  });
});
