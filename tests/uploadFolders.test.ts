import { describe, expect, it } from 'vitest';
import { isModuleWideFile, lectureNumbers, lectureNumbersForUpload } from '../src/learn/lectures';

describe('folder uploads', () => {
  it.each([
    ['AMB/L10 Transgenic organisms/10. Transgenic organisms_26_canvas.pptx', '10. Transgenic organisms_26_canvas.pptx', [10]],
    ['Genetics/L09-10 Developmental genetics/Developmental genetics_L7_8_2026_Canvas.pptx', 'Developmental genetics_L7_8_2026_Canvas.pptx', [9, 10]],
    ['Genetics/L13 Hardy-Weinberg/26GEN-HWE Pre-work.pptx', '26GEN-HWE Pre-work.pptx', [13]],
    ['Genetics/L11-12 GWAS/transcript L12 (Panopto 17 Nov).srt', 'transcript L12 (Panopto 17 Nov).srt', [12]],
    ['Genetics/L09-10 Developmental genetics/transcript L9 (Panopto 16 Nov).srt', 'transcript L9 (Panopto 16 Nov).srt', [9]],
    ['AMB/L16-17 Gene interventions/AMB L17 - Gene Interventions 2.pptx', 'AMB L17 - Gene Interventions 2.pptx', [17]],
    ['AMB/L11-15 RNA workshop/AMB RNA workshop 2026.pptx', 'AMB RNA workshop 2026.pptx', [0]],
    ['Genetics/L20 DNA sequencing/ILOs.txt', 'ILOs.txt', [20]],
  ])('%s → %j', (path, name, expected) => {
    expect(lectureNumbersForUpload(path, name)).toEqual(expected);
  });

  it('recognises module-wide ILOs from the module root', () => {
    expect(isModuleWideFile('ILOs - module-wide.txt', 'AMB/ILOs - module-wide.txt')).toBe(true);
    expect(isModuleWideFile('ILOs - module-wide.txt')).toBe(true);
  });

  it('keeps flat uploads and existing lecture-list parsing unchanged', () => {
    expect(lectureNumbersForUpload(undefined, 'Lecture_05_Genomic_libraries.pptx')).toEqual([5]);
    expect(lectureNumbers('AMB_ILO_list_Lectures_1-9.txt')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(lectureNumbersForUpload(undefined, 'transcript L13 (Panopto 15 Oct).srt')).toEqual([13]);
  });

  it('does not mistake dates, recording dates or module codes for lecture numbers', () => {
    expect(lectureNumbers('transcript (Panopto 15 Oct).srt')).toEqual([]);
    expect(lectureNumbers('26GEN-HWE Pre-work.pptx')).toEqual([]);
    expect(lectureNumbers('Epigenetics I_CM_26_Canvas.pptx')).toEqual([]);
    expect(lectureNumbers('NaturalHistory and Markers 2026.pptx')).toEqual([]);
    expect(lectureNumbers('slides_2027.pptx')).toEqual([]);
  });
});

describe('split proposals after a folder upload', () => {
  it('skips transcripts a folder already ties to one lecture, keeps checking the rest', async () => {
    const { alreadyOneLecture } = await import('../src/learn/split');
    expect(alreadyOneLecture({ name: 'transcript L13 (Panopto 15 Oct).srt', relPath: 'AMB/L13 RNA regulation and translation/transcript L13 (Panopto 15 Oct).srt' })).toBe(true);
    expect(alreadyOneLecture({ name: 'transcript L9 (Panopto 16 Nov).srt', relPath: 'Genetics/L09-10 Developmental genetics/transcript L9 (Panopto 16 Nov).srt' })).toBe(true);
    expect(alreadyOneLecture({ name: 'Lecture 7 recording.vtt' })).toBe(false); // flat upload: still checked
    expect(alreadyOneLecture({ name: 'recording.vtt', relPath: 'Genetics/L09-10 Developmental genetics/recording.vtt' })).toBe(false); // two lectures
  });
});
