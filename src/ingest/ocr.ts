/**
 * On-device OCR with Tesseract. Nothing is sent anywhere: the engine and English language
 * data are downloaded once (from jsDelivr) and cached by the service worker.
 */
import type { Worker } from 'tesseract.js';
import { isDemo } from '../mode';

let workerP: Promise<Worker> | null = null;

async function worker(): Promise<Worker> {
  if (!workerP) {
    workerP = import('tesseract.js').then((t) => t.createWorker('eng'));
  }
  return workerP;
}

export async function ocrImage(img: Blob | HTMLCanvasElement): Promise<string> {
  if (isDemo()) return '';
  try {
    const w = await worker();
    const { data } = await w.recognize(img);
    if (data.confidence < 45) return '';
    return data.text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => (l.match(/[A-Za-z]/g) ?? []).length >= 2)
      .join('\n');
  } catch (e) {
    console.warn('OCR failed', e);
    return '';
  }
}

export async function terminateOcr(): Promise<void> {
  // forget the engine first, so an upload starting during the shutdown makes a fresh one
  const p = workerP;
  workerP = null;
  if (p) await (await p).terminate();
}
