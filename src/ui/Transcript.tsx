import { useState } from 'preact/hooks';
import type { Lecture } from '../types';
import { addTranscript, TRANSCRIPT_ACCEPT, transcriptsOf } from '../learn/transcript';
import { proposeForLecture } from '../learn/split';
import { go, useLive } from './common';
import { toast } from './fun';
import { Icon } from './Icon';

/** "Transcript added" or a button to add the lecture's recording transcript. */
export function TranscriptButton({ lecture, compact }: { lecture: Lecture; compact?: boolean }) {
  const have = useLive(() => transcriptsOf(lecture), [lecture.id, lecture.fileIds.join()]);
  const [busy, setBusy] = useState('');
  if (!have || !lecture.number) return null;
  const pick = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    setBusy('Reading…');
    try {
      toast(await addTranscript(lecture, f, setBusy));
    } catch (err) {
      toast(`Couldn't add it: ${(err as Error).message}`);
    } finally {
      setBusy('');
    }
  };
  if (busy) return <span class="small muted tr-btn"><Icon name="mic" size={13} /> {busy}</span>;
  const split = async () => {
    if (await proposeForLecture(lecture)) go(`/m/${lecture.moduleId}`);
    else toast('That transcript is too short to split.');
  };
  return (
    <>
    <label class={'tr-btn small' + (have.length ? ' have' : '')} title={have.length ? `Transcript: ${have.join(', ')}. Add another (e.g. a second recording).` : 'Add the recording transcript (VTT, SRT, TXT or DOCX) so lessons use the lecturer\'s explanations too'}>
      <Icon name={have.length ? 'mic' : 'plus'} size={13} />{' '}{have.length ? (compact ? <Icon name="check" size={13} /> : 'Transcript added') : compact ? 'transcript' : 'Add the recording transcript'}
      <input type="file" accept={TRANSCRIPT_ACCEPT} onChange={pick} hidden />
    </label>
    {have.length > 0 && (
      <button class="tr-btn small linkish" title="Two lectures in this transcript? Choose where to split it" onClick={() => void split()}><Icon name="scissors" size={13} /> {compact ? 'split' : 'Two lectures in it? Split'}</button>
    )}
    </>
  );
}
