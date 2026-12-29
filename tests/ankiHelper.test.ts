import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addWritten, deliver, lecturesOf, statusOf, type DeliverDeps, type PackageCard } from '../scripts/anki/deliver';
import { cardProblems, emptyLedger, fieldsOf, html, linkReady, localDay, seedFor, setProblems, tidyCard, type Api, type Card } from '../scripts/anki/core';
import { editedByStudent, frozen, trouble } from '../scripts/anki/improve';
import { beforeExams } from '../scripts/anki/beforeExam';
import { fixQuestions } from '../scripts/anki/fixQuestions';
import { nextToWrite, parseArgs, publish, runAnki } from '../scripts/anki/job';
// @ts-expect-error a plain script, no types
import { parseAnkiUrl } from '../scripts/nodeApp.mjs';
import { MemoryRemote } from '../src/sync/remote';
import type { Item } from '../src/types';
import { IDBFactory } from 'fake-indexeddb';
import { __resetDbForTests } from '../src/db';
import { DATA_PATH, exportSnapshot } from '../src/sync/sync';

const DAY = 86_400_000, NOW = new Date(2026, 11, 29, 18).getTime();
const card = (id: string, x: Partial<Card> = {}): Card => ({
  id: `ilo-LIFE50016-L1-${id}`, moduleId: 'LIFE50016', lectureIds: ['LIFE50016-L1'], iloIds: ['A1'], front: `Why does the ${id} step need an enzyme?`,
  answer: 'Because it is slow.', points: [], why: 'slow → enzyme', source: { file: 'L1', locator: 's2', quote: 'it is slow' }, questionIds: ['q1'], seedQuestionIds: ['q1'], oldCardIds: [], kind: 'mechanism', ...x,
});
const item = (id: string, x: object = {}) => ({ id, moduleId: 'LIFE50016', seenCount: 1, status: 'active', card: { stability: 4, difficulty: 6, reps: 3, lapses: 1, last_review: new Date(NOW - 2 * DAY).toISOString() }, ...x }) as unknown as Item;

/** A stand-in for Anki that keeps notes, memory and reviews, and can fail on request. */
function fakeAnki() {
  const s = { notes: new Map<string, { noteId: number; pack: PackageCard }>(), profile: 'User 1', reviewing: false, crash: false, spoil: false, imports: 0, writes: [] as string[], reviews: {} as Record<string, object[]>, next: 1, pack: [] as PackageCard[], due: [1, 2] };
  const api: Api = {
    async invoke(action: string, p: any = {}) {
      const all = [...s.notes.values()];
      const r = (() => {
        switch (action) {
          case 'getActiveProfile': return s.profile;
          case 'guiReviewActive': return s.reviewing;
          case 'findNotes': return all.map((n) => n.noteId);
          case 'notesInfo': return all.map((n) => ({ noteId: n.noteId, cards: [n.noteId + 1000], tags: [], fields: Object.fromEntries(Object.entries(n.pack.fields).map(([k, value]) => [k, { value }])) }));
          case 'deckNames': return ['Default'];
          case 'sync': return null;
          case 'suspend': s.writes.push(`suspend ${p.cards}`); return true;
          case 'findCards': return s.due;
          case 'getReviewsOfCards': return s.reviews;
          case 'importPackage':
            s.imports++;
            for (const pack of s.pack) if (!s.notes.has(pack.id)) s.notes.set(pack.id, { noteId: s.next++, pack });
            if (s.crash) { s.crash = false; throw new Error('Mac went to sleep'); }
            return true;
          default: throw new Error(`unexpected ${action}`);
        }
      })();
      return r as never;
    },
    async rpc(method: string, p: any = {}) {
      if (method === 'deckPresets.list') return [{ name: 'Default' }] as never;
      if (method === 'deckPresets.get') return { settings: { desiredRetention: 0.9 } } as never;
      if (method === 'cards.getMany') return { items: p.ids.map((id: string) => {
        const st = [...s.notes.values()].find((n) => n.noteId + 1000 === Number(id))!.pack.state;
        return { result: { id, scheduling: { type: st ? 'review' : 'new', repetitions: st?.reps ?? 0, fsrsMemory: st && { stabilityDays: st.stability * (s.spoil ? 2 : 1), difficulty: st.difficulty } } } };
      }) } as never;
      s.writes.push(method);
      return null as never;
    },
  };
  return { s, api };
}
const setup = () => {
  const { s, api } = fakeAnki();
  const d: DeliverDeps = { api, ledger: emptyLedger(), save() {}, items: [item('q1')], ready: new Set(['LIFE50016-L1']), now: NOW, log() {}, async build(c) { s.pack = c; return '/x.apkg'; } };
  return { s, d };
};
const states = (d: DeliverDeps) => d.ledger.entries.map((e) => e.state);

describe('putting cards into Anki', () => {
  it('adds a finished lecture once: the preset comes before the import, and a second run does nothing', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, [card('a'), card('b')], NOW);
    expect(await deliver(d)).toBe(2);
    expect(s.writes).toEqual(['deckPresets.create', 'deckPresets.update', 'decks.create', 'decks.create', 'deckPresets.assign']);
    expect(states(d)).toEqual(['confirmed', 'confirmed']);
    const before = JSON.stringify(d.ledger);
    expect(await deliver(d)).toBe(0);
    expect(s.imports).toBe(1);
    expect(JSON.stringify(d.ledger)).toBe(before);
  });
  it('leaves an unfinished lecture until it is finished or asked for', async () => {
    const { s, d } = setup();
    d.ready.clear();
    addWritten(d.ledger, [card('a')], NOW);
    expect(await deliver(d)).toBe(0);
    d.ready.add('LIFE50016-L1');
    expect(await deliver(d)).toBe(1);
    expect(s.imports).toBe(1);
  });
  it('a crash after the import is repaired without a second copy', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, [card('a')], NOW);
    s.crash = true;
    await expect(deliver(d)).rejects.toThrow('sleep');
    expect(states(d)).toEqual(['pending']);
    expect(await deliver(d)).toBe(1);
    expect(s.imports).toBe(1);
    expect(states(d)).toEqual(['confirmed']);
  });
  it('does not confirm a card whose memory arrived wrong', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, [card('a')], NOW);
    s.spoil = true;
    await expect(deliver(d)).rejects.toThrow('did not arrive correctly');
    expect(states(d)).toEqual(['pending']);
  });
  it('changes nothing with the wrong profile or during a review', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, [card('a')], NOW);
    s.profile = 'Other';
    await expect(deliver(d)).rejects.toThrow('User 1');
    s.profile = 'User 1'; s.reviewing = true;
    await expect(deliver(d)).rejects.toThrow('open for review');
    expect(s.imports).toBe(0);
    expect(states(d)).toEqual(['written']);
  });
  it('never brings back a card you deleted, but stops if most have vanished', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, 'abcdefgh'.split('').map((x) => card(x)), NOW);
    await deliver(d);
    s.notes.delete(card('a').id);
    await deliver(d);
    expect(states(d)[0]).toBe('deleted');
    expect(s.imports).toBe(1);
    s.notes.clear();
    await expect(deliver(d)).rejects.toThrow('missing from Anki');
    expect(states(d).filter((x) => x === 'deleted')).toHaveLength(1);
  });
  it('counts only your own answers, not the carried-over row', async () => {
    const { s, d } = setup();
    addWritten(d.ledger, [card('a')], NOW);
    await deliver(d);
    const e = d.ledger.entries[0], later = e.sentAt! + 1000;
    s.reviews = { [e.cardId!]: [{ id: NOW - 2 * DAY, ease: 3, time: 0, type: 1 }, { id: later, ease: 3, time: 9000, type: 1 }, { id: later + 1, ease: 0, time: 0, type: 4 }] };
    expect(await statusOf(d.api, d.ledger)).toEqual({ days: { [localDay(later)]: { LIFE50016: 1 } }, due: { LIFE50016: 2, LIFE50011: 2 } });
    expect(lecturesOf(d.ledger, new Set(['LIFE50016-L1', 'LIFE50016-L9']), NOW)).toMatchObject({ 'LIFE50016-L1': { state: 'sent', cards: 1 }, 'LIFE50016-L9': { state: 'writing' } });
  });
});

describe('card rules', () => {
  it('starts from the weakest answered group; never answered is new', () => {
    const items = [item('q1'), item('q2', { card: { stability: 1, difficulty: 8, reps: 2, lapses: 0, last_review: new Date(NOW - 2 * DAY).toISOString() } }), item('q3', { seenCount: 0 })];
    expect(seedFor(card('a', { seedQuestionIds: ['q1', 'q2'] }), items, NOW)?.stability).toBe(1);
    expect(seedFor(card('a', { seedQuestionIds: ['q3'] }), items, NOW)).toBeNull();
  });
  it('a link card waits for the day after both lectures', () => {
    const c = card('l', { kind: 'link', lectureIds: ['x', 'y'] });
    expect(linkReady(c, { x: NOW - 3 * DAY }, NOW)).toBe(false);
    expect(linkReady(c, { x: NOW - 3 * DAY, y: NOW }, NOW)).toBe(false);
    expect(linkReady(c, { x: NOW - 3 * DAY, y: NOW }, NOW + DAY)).toBe(true);
  });
  it('finds faults in a card and a set', () => {
    const ids = new Set(['q1', 'A1']);
    expect(cardProblems(card('a'), 'LIFE50016-L1', ids, ['Here it is\nslow.'])).toEqual([]);
    expect(cardProblems(card('a', { front: 'Which of the following is an enzyme here?', points: [], questionIds: ['zz'], source: { file: '', locator: '', quote: 'made up' } }), 'LIFE50016-L1', ids, ['text'])).toHaveLength(3);
    expect(setProblems([card('a'), card('a')], ['A1', 'A2'])).toHaveLength(3);
  });
  it('keeps simple formatting and nothing else', () => {
    expect(html('<b>x</b> <img src=x onerror=1> 5 < 6 & y')).toBe('<b>x</b> &lt;img src=x onerror=1&gt; 5 &lt; 6 &amp; y');
    expect(fieldsOf(tidyCard(card('a', { answer: 'The **ori** -> copy' })), false).Answer).toBe('The <b>ori</b> → copy');
  });
});

describe('improvement', () => {
  const r = (day: number, x: object = {}) => ({ id: NOW + day * DAY, ease: 3, time: 5000, type: 1, ...x });
  it('acts on two bad days, not one', () => {
    expect(trouble([r(0, { ease: 1 }), r(0, { ease: 1, time: 1 })])).toBeNull();
    expect(trouble([r(0, { ease: 1 }), r(2, { ease: 1 })])).toContain('two different days');
    expect(trouble([r(0, { time: 60000 }), r(1, { time: 60000 })])).toBeNull();
    expect(trouble([r(0), r(1, { time: 60000 }), r(3, { time: 60000 })])).toContain('minute');
  });
  it('freezes only the 48 hours before the exam', () => {
    expect(frozen('2027-01-12', NOW)).toBe(false);
    expect(frozen('2027-01-12', new Date(2027, 0, 11).getTime())).toBe(true);
    expect(frozen('2027-01-12', new Date(2027, 0, 14).getTime())).toBe(false);
  });
  it("notices the student's edits", () => {
    expect(editedByStudent({ Front: 'a  b', Answer: 'x' }, { Front: 'a b', Answer: 'x' })).toBe(false);
    expect(editedByStudent({ Front: 'mine' }, { Front: 'a b' })).toBe(true);
  });
});

describe('the last look before an exam', () => {
  const at = (m: number, d: number, h = 18) => new Date(2026, m, d, h).getTime();
  const exams = { LIFE50016: '2027-01-12' };
  /** cards: [stability, day last answered, day due] with January days as 32+ */
  const run = async (cards: { s: number; seen: number; due: number }[], now: number) => {
    const moves: Record<number, number> = {};
    const today = new Date(now - 4 * 3600_000).setHours(0, 0, 0, 0);
    const n = (t: number) => Math.round((new Date(t).setHours(0, 0, 0, 0) - today) / DAY);
    const ledger = emptyLedger();
    cards.forEach((c, i) => ledger.entries.push({ id: `c${i}`, card: card(`c${i}`), state: 'confirmed', cardId: i + 1, sentAt: at(11, 1), seed: null } as never));
    const api = {
      async invoke(action: string, p: any) {
        if (action === 'getActiveProfile') return 'User 1';
        if (action === 'guiReviewActive') return false;
        if (action === 'getReviewsOfCards') return Object.fromEntries(p.cards.map((id: number) => [id, [{ id: cards[id - 1].seen, ease: 3, time: 1, type: 1 }]]));
        if (action === 'setDueDate') { for (const id of p.cards) { moves[id - 1] = Number(p.days); cards[id - 1].due = today + Number(p.days) * DAY; } return true; }
        const [, op, x] = /prop:due(>=|=)(-?\d+)/.exec(p.query)!;
        return p.query.includes('AMB') ? cards.flatMap((c, i) => ((op === '=' ? n(c.due) === +x : n(c.due) >= +x) ? [i + 1] : [])) : [];
      },
      async rpc(_: string, p: any) { return { items: p.ids.map((id: string) => ({ result: { id, scheduling: { fsrsMemory: { stabilityDays: cards[+id - 1].s, difficulty: 5 } } } })) }; },
    } as unknown as Api;
    const moved = await beforeExams(api, ledger, exams, now);
    return { moved, moves, again: await beforeExams(api, ledger, exams, now) };
  };
  it('brings late cards into 7 to 11 January, weakest first, and does nothing the second time', async () => {
    const late = [90, 50, 70, 60, 80, 100].map((s) => ({ s, seen: at(11, 28), due: at(12, 20) }));
    const r = await run([...late, { s: 5, seen: at(11, 28), due: at(12, 3) }], at(11, 29));
    expect(r.moved).toBe(6);
    expect(r.moves).toEqual({ 1: 9, 3: 10, 2: 11, 4: 12, 0: 13, 5: 9 }); // 29 Dec + 9 = 7 Jan … + 13 = 11 Jan
    expect(r.again).toBe(0);
  });
  it('fills the emptiest day, counts exam day as too late, and leaves cards already seen in the last days', async () => {
    const r = await run([{ s: 50, seen: at(12, 1), due: at(12, 12) }, { s: 5, seen: at(12, 1), due: at(12, 10) }, { s: 50, seen: at(12, 8), due: at(12, 30) }], at(12, 10));
    expect(r.moves).toEqual({ 0: 1 }); // the 11th: the 10th already has one
  });
  it('stops on exam day', async () => expect((await run([{ s: 50, seen: at(12, 1), due: at(12, 30) }], at(12, 12, 8))).moved).toBe(0));
});

describe('the job', () => {
  it('refuses anything but known jobs and plain lecture ids', () => {
    expect(parseArgs([])).toEqual({ mode: 'scheduled', rest: [] });
    expect(parseArgs(['finish', 'LIFE50016-L1']).mode).toBe('finish');
    expect(() => parseArgs(['finish', '$(rm x)'])).toThrow();
    expect(() => parseArgs(['delete'])).toThrow();
  });
  it("only lets ILO's own links through", () => {
    expect(parseAnkiUrl('ilo-anki://run?reason=finish&lecture=LIFE50016-L1')).toEqual(['finish', 'LIFE50016-L1']);
    expect(parseAnkiUrl('ilo-anki://run?reason=refresh')).toEqual(['refresh']);
    for (const bad of ['ilo-anki://run?reason=undo', 'ilo-anki://run', 'ilo-anki://run?reason=send&lecture=%24(rm%20x)', 'https://run?reason=send']) expect(() => parseAnkiUrl(bad)).toThrow();
  });
  it('writes started lectures first, then alternates modules', () => {
    const L = (m: string, n: number, started = false) => ({ lecture: { id: `${m}-L${n}`, moduleId: m, number: n } as never, done: false, started });
    expect(nextToWrite([L('LIFE50016', 5), L('LIFE50016', 6), L('LIFE50011', 3), L('LIFE50011', 4, true)], emptyLedger(), { LIFE50016: '2027-01-12', LIFE50011: '2027-01-14' }).map((l) => l.id)).toEqual(['LIFE50011-L4', 'LIFE50016-L5', 'LIFE50011-L3']);
  });
  it('keeps the last counts when Anki could not be read', async () => {
    const remote = new MemoryRemote();
    await publish(remote, { days: { '2026-12-29': { LIFE50016: 4 } }, due: { LIFE50016: 1 }, lectures: {}, problem: null }, 1);
    await publish(remote, { lectures: {}, problem: 'closed' }, 2);
    const f = JSON.parse(new TextDecoder().decode((await remote.get('sync/anki.json'))!.bytes));
    expect(f).toMatchObject({ v: 1, at: 2, readAt: 1, ok: false, problem: 'closed', days: { '2026-12-29': { LIFE50016: 4 } } });
  });
  it('corrects the reversed question once and leaves others alone', () => {
    const q = item('it_fcf7262090ee4ee3', { rubric: [{ point: 'A loop on the template strand gives an insertion and a loop on the new strand gives a deletion', marks: 2 }], explanation: 'So. A loop on the new strand gives a deletion, and a loop on the template gives an insertion.' });
    const [fixed] = fixQuestions([q, item('q1')], 5);
    expect(fixed.rubric[0]).toMatchObject({ marks: 2, point: expect.stringContaining('new strand gives an insertion') });
    expect(fixed.explanation).toContain('new strand gives an insertion');
    expect(fixQuestions([fixed], 6)).toEqual([]);
  });
});

describe('splitting long cards', () => {
  it('adds the short ones with the long card\'s memory, then suspends it, and a repeat changes nothing', async () => {
    (globalThis as any).indexedDB = new IDBFactory();
    __resetDbForTests();
    const remote = new MemoryRemote();
    await remote.put(DATA_PATH, new Uint8Array(await new Response(new Blob([JSON.stringify(await exportSnapshot())]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()), null, 'x');
    const { s, d } = setup();
    addWritten(d.ledger, [card('long')], NOW);
    await deliver(d);
    const short = ['one', 'two'].map((x) => ({ ...card(`long-${x}`), from: 'ilo-LIFE50016-L1-long' }));
    const run = () => runAnki('split', ['x'], { api: d.api, remote, ledger: d.ledger, save() {}, build: d.build, readCards: () => short, now: () => NOW, log() {} } as any);
    await run();
    const [long, ...rest] = d.ledger.entries;
    expect(rest.map((e) => [e.state, e.seed?.stability, e.seed?.lastReview])).toEqual([['confirmed', 4, long.seed!.lastReview], ['confirmed', 4, long.seed!.lastReview]]);
    expect([long.state, s.writes.filter((w) => w.startsWith('suspend'))]).toEqual(['replaced', [`suspend ${long.cardId}`]]);
    await run();
    expect(d.ledger.entries).toHaveLength(3);
  });
});
