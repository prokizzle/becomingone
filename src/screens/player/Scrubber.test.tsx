// The scrubber seeks to where the finger is, gives a vertical flick to the page's ScrollView,
// keeps a horizontal scrub from it, and reads its position as "m:ss of m:ss". Simulator repro it
// guards: grabbing the thumb at 25% landed at 0%.
import React from 'react';
import { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { render } from '../../testing/render.testutil';
import { Scrubber } from './Scrubber';

const TRACK_WIDTH = 300;
/** The hit area overhangs the track by half the 15pt thumb on each side. */
const INSET = 7.5;
const GUTTER = 30;

/** A one-finger responder event `dx`/`dy` from where it touched down at track x `grabX`. */
function touchEvent(grabX: number, dx: number, dy: number, timestamp: number) {
  const startPageX = GUTTER + grabX;
  return {
    nativeEvent: { locationX: grabX + INSET + dx, pageX: startPageX + dx, touches: [], changedTouches: [] },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: timestamp,
      touchBank: [
        {
          touchActive: true,
          startPageX,
          startPageY: 0,
          startTimeStamp: 0,
          currentPageX: startPageX + dx,
          currentPageY: dy,
          currentTimeStamp: timestamp,
          previousPageX: startPageX,
          previousPageY: 0,
          previousTimeStamp: 0,
        },
      ],
    },
  };
}

type Handler = (event?: unknown) => unknown;

function hitArea(renderer: ReactTestRenderer): ReactTestInstance {
  const [area] = renderer.root.findAll(
    (n) => n.props.accessibilityLabel === 'Session progress' && typeof n.props.onResponderGrant === 'function',
  );
  if (!area) throw new Error('no scrubber hit area');
  return area;
}

/** The hit area's handler `name`, typed as callable. */
const on = (area: ReactTestInstance, name: string) => area.props[name] as Handler;

async function setup(livePosition = 0.6) {
  const onSeek = jest.fn();
  const onScrubbingChange = jest.fn();
  const renderer = await render(
    <Scrubber livePosition={livePosition} totalSeconds={600} onSeek={onSeek} onScrubbingChange={onScrubbingChange} />,
  );
  const area = hitArea(renderer);
  await act(async () => {
    on(area, 'onLayout')({ nativeEvent: { layout: { width: TRACK_WIDTH + 2 * INSET, height: 44, x: 0, y: 0 } } });
  });
  return { renderer, area, onSeek, onScrubbingChange };
}

async function grab(area: ReactTestInstance, grabX: number) {
  await act(async () => {
    on(area, 'onResponderGrant')(touchEvent(grabX, 0, 0, 1));
  });
}

async function move(area: ReactTestInstance, grabX: number, dx: number, dy = 0) {
  await act(async () => {
    on(area, 'onResponderMove')(touchEvent(grabX, dx, dy, 2));
  });
}

async function end(area: ReactTestInstance, grabX: number, dx: number, dy: number, how: 'release' | 'terminate') {
  await act(async () => {
    on(area, how === 'release' ? 'onResponderRelease' : 'onResponderTerminate')(touchEvent(grabX, dx, dy, 3));
  });
}

/** Grabs at track x `grabX`, drags `dx`/`dy`, then ends with `how`. */
async function drag(area: ReactTestInstance, grabX: number, dx: number, dy: number, how: 'release' | 'terminate') {
  await grab(area, grabX);
  if (dx !== 0 || dy !== 0) await move(area, grabX, dx, dy);
  await end(area, grabX, dx, dy, how);
}

describe('Scrubber', () => {
  it('lets no child of the track take a touch, so a grab on the thumb is track-relative', async () => {
    const { renderer } = await setup();
    const track = renderer.root.findAll((n) => n.props.pointerEvents === 'none');
    expect(track.length).toBeGreaterThan(0);
  });

  it('a tap seeks to the tapped point, without stopping the page from scrolling', async () => {
    const { area, onSeek, onScrubbingChange } = await setup();
    await drag(area, 75, 0, 0, 'release');
    expect(onSeek).toHaveBeenLastCalledWith(0.25);
    expect(onScrubbingChange).not.toHaveBeenCalled();
  });

  it('a horizontal drag seeks to the finger, and stops the page scrolling while it runs', async () => {
    const { area, onSeek, onScrubbingChange } = await setup();
    await drag(area, 147, 78, 3, 'release');
    expect(onSeek.mock.calls[0][0]).toBeCloseTo(0.75);
    expect(onScrubbingChange.mock.calls).toEqual([[true], [false]]);
  });

  it('grabs the thumb by its overhang past the start of the track', async () => {
    const { area, onSeek } = await setup();
    await drag(area, -6, 0, 0, 'release');
    expect(onSeek).toHaveBeenLastCalledWith(0);
  });

  it('gives a vertical flick to the ScrollView and never seeks', async () => {
    const { area, onSeek, onScrubbingChange } = await setup();
    await grab(area, 150);
    expect(on(area, 'onResponderTerminationRequest')()).toBe(true);
    await move(area, 150, 3, 40);
    expect(on(area, 'onResponderTerminationRequest')()).toBe(true);
    await end(area, 150, 3, 40, 'terminate');
    expect(onSeek).not.toHaveBeenCalled();
    expect(onScrubbingChange).not.toHaveBeenCalled();
  });

  it('a vertical drag released on the track does not seek', async () => {
    const { area, onSeek } = await setup();
    await drag(area, 150, 2, 40, 'release');
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('keeps a locked scrub from a ScrollView, and still seeks if the system cancels it', async () => {
    const { area, onSeek, onScrubbingChange } = await setup();
    await grab(area, 150);
    await move(area, 150, 30, 2);
    expect(on(area, 'onResponderTerminationRequest')()).toBe(false);
    await end(area, 150, 30, 2, 'terminate');
    expect(onSeek.mock.calls[0][0]).toBeCloseTo(0.6);
    expect(onScrubbingChange).toHaveBeenLastCalledWith(false);
  });

  it('a system cancel before the drag locked drops it without a seek', async () => {
    const { area, onSeek } = await setup();
    await drag(area, 150, 2, 1, 'terminate');
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('reads its position as elapsed of total', async () => {
    const { area } = await setup(0.25);
    expect(area.props.accessibilityValue).toEqual({ min: 0, max: 600, now: 150, text: '2:30 of 10:00' });
  });

  it('does not seek when read-only', async () => {
    const renderer = await render(<Scrubber livePosition={0.2} totalSeconds={600} />);
    const area = hitArea(renderer);
    expect(on(area, 'onStartShouldSetResponder')(touchEvent(10, 0, 0, 1))).toBe(false);
  });

  it('does not seek before the track is laid out', async () => {
    const onSeek = jest.fn();
    const renderer = await render(<Scrubber livePosition={0.2} totalSeconds={600} onSeek={onSeek} />);
    await drag(hitArea(renderer), 40, 30, 0, 'release');
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('re-enables scrolling when unmounted mid-drag', async () => {
    const { renderer, area, onScrubbingChange } = await setup();
    await grab(area, 30);
    await move(area, 30, 20, 0);
    await act(async () => {
      renderer.unmount();
    });
    expect(onScrubbingChange.mock.calls).toEqual([[true], [false]]);
  });
});
