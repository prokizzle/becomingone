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

  it('hands the engine the signed session cover for the lock screen', () => {
    expect(
      sessionMetadataFor({ title: 'Breath', artist: 'Shanks', artworkUrl: 'https://signed.example.com/a.jpg' }),
    ).toEqual({ title: 'Breath', artist: 'Shanks', artworkUrl: 'https://signed.example.com/a.jpg' });
  });

  it('leaves artworkUrl out when there is no loadable cover, so the engine shows the app icon', () => {
    expect(sessionMetadataFor({ title: 'Breath', artist: 'Shanks', artworkUrl: undefined })).toEqual({
      title: 'Breath',
      artist: 'Shanks',
    });
    expect(sessionMetadataFor({ title: 'Breath', artist: 'Shanks', artworkUrl: 'storage://b/k.jpg' })).toEqual({
      title: 'Breath',
      artist: 'Shanks',
    });
  });
});
