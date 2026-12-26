/**
 * Reading a past paper (.docx) on the device, free, no AI:
 *  - Section 1 multiple choice: each numbered question (list level 0) with its options (level 1). Correct options
 *    are the highlighted ones (how the department marks the answer key). Text and figures between a question and
 *    its options belong to the question.
 *  - Sections 2 and 3: each essay question with its parts and weightings, and the "Outline answer" (mark scheme)
 *    kept separately for essay practice later. Marker/moderator names are dropped.
 * Works without a DOM (plain text matching) so it runs in the browser, in tests and on the write-ahead computer.
 */
import JSZip from 'jszip';

export interface PaperMcq { n: number; prompt: string; options: string[]; correct: number[]; figures: string[] }
export interface PaperEssay { section: number; n: number; prompt: string; outline: string; figures: string[] }
export interface ParsedPaper {
  title: string;
  year: number | null;
  code: string;
  mcqs: PaperMcq[];
  essays: PaperEssay[];
  /** the whole paper as plain text (for the computer's style guide) */
  text: string;
}

interface Para { text: string; level: number | null; numId: string; highlight: boolean; images: string[] }

const unescape = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');

export function paragraphs(documentXml: string): Para[] {
  const out: Para[] = [];
  for (const p of documentXml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []) {
    const text = unescape((p.match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, '')).join('')).replace(/\s+/g, ' ').trim();
    const num = p.match(/<w:ilvl w:val="(\d)"\/>\s*<w:numId w:val="(\d+)"/);
    const images = [...p.matchAll(/r:embed="([^"]+)"/g)].map((m) => m[1]);
    // a highlighted run that has text in it (an empty highlighted run doesn't mark an answer)
    const highlight = (p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? []).some((r) =>
      (/<w:highlight w:val="(?!none)[^"]+"/.test(r) || /<w:shd [^>]*w:fill="FFFF00"/i.test(r)) && /<w:t(?: [^>]*)?>[^<]*\S[^<]*<\/w:t>/.test(r));
    if (!text && !images.length) continue;
    out.push({ text, level: num ? Number(num[1]) : null, numId: num?.[2] ?? '', highlight, images });
  }
  return out;
}

const META = /^(first |second )?(marker|moderator)s?\b/i;

export function parsePaperXml(documentXml: string): ParsedPaper {
  const paras = paragraphs(documentXml);
  const text = paras.map((p) => p.text).filter(Boolean).join('\n');
  const year = Number(text.match(/\b(20\d\d)\b/)?.[1]) || null;
  const code = text.match(/\b([A-Z]{3,5}\d{4,6})\b/)?.[1] ?? '';
  const title = paras.slice(0, 12).map((p) => p.text).find((t) => /\b20\d\d\b/.test(t) && !/examination/i.test(t)) ?? paras[0]?.text ?? 'Past paper';

  const mcqs: PaperMcq[] = [];
  const essays: PaperEssay[] = [];
  let section = 0;
  let q: PaperMcq | null = null;
  let e: (PaperEssay & { state: 'prompt' | 'meta' | 'outline'; parts: number }) | null = null;
  let essayNum = '';
  const closeEssay = () => {
    if (e && e.prompt.trim()) essays.push({ section: e.section, n: e.n, prompt: e.prompt.trim(), outline: e.outline.trim(), figures: e.figures });
    e = null;
  };
  const runTogether = new Set<PaperMcq>();
  // some papers type most question numbers ("3.Which…"), so their options are at the top level, or typed "A. …"
  const typedMcqs = paras.slice(paras.findIndex((p) => /^SECTION\s+1\b/i.test(p.text)) + 1).filter((p) => p.level === null && /^\d{1,2}\.\s*which\b/i.test(p.text)).length > 2;
  for (const p of paras) {
    const sec = p.text.match(/^SECTION\s+(\d)\b/i);
    if (sec) { closeEssay(); q = null; section = Number(sec[1]); essayNum = ''; continue; }
    if (/^end of paper/i.test(p.text)) { closeEssay(); break; }
    if (section === 1) {
      // a question is numbered at the top level; one formatted like an option still counts if it asks "Which TWO…?"
      const asks = /\bwhich (one|two|three|four)\b/i.test(p.text) || /\?\s*(\([^)]*\))?\s*$/.test(p.text);
      if (typedMcqs) {
        const n = p.level === null ? p.text.match(/^\d{1,2}\.\s*(?=\S)/) : null, letter = p.level === null ? p.text.match(/^[A-F][.)]\s*(?=\S)/) : null;
        if (n || (p.level !== null && p.text && asks && (!q || q.options.length >= 2))) {
          q = { n: mcqs.length + 1, prompt: p.text.slice(n?.[0].length ?? 0), options: [], correct: [], figures: [...p.images] };
          mcqs.push(q);
          continue;
        }
        if (q && p.text && (letter || p.level !== null)) {
          if (p.highlight) q.correct.push(q.options.length);
          const option = p.text.slice(letter?.[0].length ?? 0);
          if (letter && /[^A-Z][B-F][.)] ?[A-Z]/.test(option)) runTogether.add(q); // several options in one paragraph: which are right can't be told
          q.options.push(option);
          continue;
        }
      }
      if (p.text && (p.level === 0 || (p.level !== null && asks && !!q?.options.length))) {
        q = { n: mcqs.length + 1, prompt: p.text, options: [], correct: [], figures: [...p.images] };
        mcqs.push(q);
      } else if (q && p.level !== null && p.level >= 1 && p.text) {
        if (p.highlight) q.correct.push(q.options.length);
        q.options.push(p.text);
      } else if (q && !q.options.length) {
        // text or a figure between the question and its options
        if (p.text) q.prompt += ' ' + p.text;
        q.figures.push(...p.images);
      }
    } else if (section >= 2) {
      // some papers type the number instead ("22.Discuss…"); numbered lists after it are its parts or mark scheme
      const typed = p.level === null && p.text.match(/^2\d\.\s*(?=\S)/);
      if (typed) {
        closeEssay();
        essayNum ||= 'typed';
        e = { section, n: essays.length + 1, prompt: p.text.slice(typed[0].length), outline: '', figures: [...p.images], state: 'prompt', parts: 0 };
        continue;
      }
      // essay questions share one numbering list; other numbered paragraphs are parts (a), (b)… or mark-scheme text
      if (p.level === 0 && p.text && (!essayNum || p.numId === essayNum)) {
        closeEssay();
        essayNum ||= p.numId;
        e = { section, n: essays.length + 1, prompt: p.text, outline: '', figures: [...p.images], state: 'prompt', parts: 0 };
        continue;
      }
      if (!e) continue;
      const cur = e as PaperEssay & { state: 'prompt' | 'meta' | 'outline'; parts: number };
      if (META.test(p.text)) { cur.state = 'meta'; continue; }
      if (/^(outline|model) answer/i.test(p.text)) { cur.state = 'outline'; const rest = p.text.replace(/^(outline|model) answer(\/outline)?:?\s*/i, ''); if (rest) cur.outline += rest + '\n'; continue; }
      if (cur.state === 'prompt') {
        if (p.level !== null && p.text) cur.prompt += `\n(${String.fromCharCode(97 + cur.parts++)}) ${p.text}`;
        else if (p.text) cur.prompt += '\n' + p.text;
        cur.figures.push(...p.images);
      } else if (cur.state === 'outline' && p.text) {
        cur.outline += p.text + '\n';
      }
    }
  }
  closeEssay();
  return { title, year, code, mcqs: mcqs.filter((m) => m.options.length >= 2 && !runTogether.has(m)), essays, text };
}

/** Read a .docx past paper; figures come back as their files inside the .docx (word/media/…). */
export async function readPaperDocx(buf: ArrayBuffer): Promise<{ paper: ParsedPaper; media: Map<string, { path: string; data: Uint8Array }> }> {
  const zip = await JSZip.loadAsync(buf);
  const doc = await zip.file('word/document.xml')?.async('string');
  if (!doc) throw new Error('This file is not a Word document (.docx).');
  const rels = (await zip.file('word/_rels/document.xml.rels')?.async('string')) ?? '';
  const paper = parsePaperXml(doc);
  const media = new Map<string, { path: string; data: Uint8Array }>();
  for (const m of rels.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="(media\/[^"]+)"/g)) {
    const f = zip.file('word/' + m[2]);
    if (f) media.set(m[1], { path: m[2], data: await f.async('uint8array') });
  }
  return { paper, media };
}
