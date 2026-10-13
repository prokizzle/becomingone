import { sessionMetadataFor } from './sessionMetadata';

describe('sessionMetadataFor (SAT-130)', () => {
  it('a talk asks the native engine not to write mindful minutes to Apple Health or Health Connect', () => {
    expect(sessionMetadataFor({ title: 'Why awareness', artist: 'Shanks', kind: 'talk' })).toEqual({
      title: 'Why awareness',
      artist: 'Shanks',
      writeHealthKit: false,
    });
  });

  it('a meditation leaves the flag unset, so the engine keeps its default of writing', () => {
    expect(sessionMetadataFor({ title: 'Breath', artist: 'BecomingOne' })).toEqual({
      title: 'Breath',
      artist: 'BecomingOne',
    });
  });
});
