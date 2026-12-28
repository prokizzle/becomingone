import config from '../../../meditation.config';
import { render } from '../../testing/render.testutil';
import { Cover } from './Cover';

function stopColors(renderer: Awaited<ReturnType<typeof render>>): string[] {
  return renderer.root
    .findAll((node) => typeof node.props.stopColor === 'string' && typeof node.props.offset === 'string')
    .map((node) => node.props.stopColor as string);
}

describe('Cover', () => {
  it('paints the configured palette for a known cover', async () => {
    const [key, stops] = Object.entries(config.covers)[0];
    const renderer = await render(<Cover kind={key} />);
    expect(stopColors(renderer)).toEqual(expect.arrayContaining([...stops]));
  });

  it('paints the default cover for a cover key the config does not know', async () => {
    const renderer = await render(<Cover kind="no-such-cover" />);
    expect(stopColors(renderer)).toEqual(expect.arrayContaining([...config.covers[config.defaultCover]]));
  });

  it('paints the default cover when no key is given', async () => {
    const renderer = await render(<Cover />);
    expect(stopColors(renderer)).toEqual(expect.arrayContaining([...config.covers[config.defaultCover]]));
  });
});
