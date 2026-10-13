import { talkAsMeditation } from './talkAsMeditation';
import { sessionChunks } from '../playback/sessionChunks';

describe('talkAsMeditation (SAT-130)', () => {
  const talk = { id: 'shanks-talk-1', title: 'Why awareness', author: 'A', duration: 612, audioUrl: 'storage://b/k', coverAsset: 'storage://b/c.png', isDraft: true as const };

  it('presents a talk as one whole recording the shared player already plays', () => {
    const meditation = talkAsMeditation(talk);
    expect(meditation).toEqual({
      id: 'shanks-talk-1', title: 'Why awareness', theme: '', hasChunks: false, duration: 612,
      audioUrl: 'storage://b/k', author: 'A', coverAsset: 'storage://b/c.png', isDraft: true,
    });
    expect(sessionChunks(meditation, [])).toHaveLength(1);
  });

  it('leaves out what the talk does not have', () => {
    expect(talkAsMeditation({ id: 't', title: 'T', duration: 0, audioUrl: 'storage://b/k' })).toEqual({
      id: 't', title: 'T', theme: '', hasChunks: false, duration: 0, audioUrl: 'storage://b/k',
    });
  });
});
