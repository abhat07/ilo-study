/** Help chat during a session: cheapest model, grounded in the question's own slide. */
import { questionText } from './itemText';
import type { Ilo, Item } from '../types';
import { db } from '../db';
import { callJSON } from '../ai/client';
import { TUTOR_SCHEMA, TUTOR_SYSTEM, tutorUser, type TutorOut } from '../ai/prompts';
import { passageFor } from './marking';
import { locatorLabel } from '../ingest/text';

export interface ChatTurn {
  role: 'student' | 'helper';
  text: string;
  beyond?: string;
  error?: boolean;
  diagram?: import('../types').Visual;
}

/** A lesson step the student is reading (the helper explains it freely). */
export interface StepCtx { chunkId: string; label: string; text: string; quote: string }

/** The question as it is on screen: options in the shown order, so "B" means the same to the helper and the student. Text only: the right-answer indices are not moved. */
export const shownAs = (item: Item, order?: number[]): Item =>
  order?.length === item.options.length ? { ...item, options: order.map((i) => item.options[i]) } : item;

export async function askTutor(args: {
  item?: Item;
  /** the order its options are on screen */
  order?: number[];
  step?: StepCtx;
  ilo?: Ilo;
  answered: boolean;
  studentAnswer: string;
  correctAnswer: string;
  history: ChatTurn[];
  message: string;
}): Promise<TutorOut> {
  const { step } = args;
  const item = args.item && shownAs(args.item, args.order);
  const d = await db();
  const chunk = step ? await d.get('chunks', step.chunkId) : undefined;
  return callJSON<TutorOut>({
    purpose: 'tutor chat',
    tier: 'BULK',
    system: TUTOR_SYSTEM,
    user: tutorUser({
      ilo: args.ilo ? `${args.ilo.id}: ${args.ilo.text}` : item?.iloIds.join(', ') ?? '',
      passage: item ? await passageFor(item) : chunk?.text ?? step?.quote ?? '',
      where: item ? `${item.source.fileName}, ${locatorLabel(item.source.locator)}` : chunk ? `${chunk.fileName}, ${locatorLabel(chunk.locator)}` : '',
      question: item ? questionText(item) : `Lesson step "${step?.label}": ${step?.text}`,
      // ordering questions: show the steps alphabetically so the order isn't leaked before answering
      options: !item ? [] : item.type === 'mcq' || item.type === 'multi' ? item.options : item.type === 'order' ? [...item.steps].sort() : [],
      reading: !item,
      answered: args.answered,
      studentAnswer: args.studentAnswer,
      correctAnswer: args.correctAnswer,
      history: args.history.filter((h) => !h.error).slice(-6).map((h) => ({ role: h.role, text: h.text })),
      message: args.message.slice(0, 600),
    }),
    schema: TUTOR_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 400,
    effort: 'low',
  });
}
