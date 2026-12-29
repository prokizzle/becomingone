// Async render helpers for the `components` Jest project.
//
// @testing-library/react-native v14 needs the `test-renderer` peer, which the lockfile does not
// carry, so these wrap react-test-renderer (already a devDependency) with the same async shape:
// every render and press is awaited inside act(), so effects and promise callbacks have settled
// before a test asserts.

import type { ReactElement } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

export async function render(element: ReactElement): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (!renderer) throw new Error('render produced no renderer');
  return renderer;
}

/** Lets pending promise callbacks run, inside act(). */
export async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function isPressable(node: ReactTestInstance): boolean {
  return typeof node.props.onPress === 'function';
}

/** Drops matches nested inside another match: a composite and the host it renders are one control. */
function outermost(nodes: ReactTestInstance[]): ReactTestInstance[] {
  const set = new Set(nodes);
  return nodes.filter((node) => {
    for (let up = node.parent; up; up = up.parent) if (set.has(up)) return false;
    return true;
  });
}

/** The outermost pressable element whose accessibilityLabel is `label`. Throws when absent. */
export function getByLabel(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const found = queryAllByLabel(renderer, label);
  if (found.length === 0) throw new Error(`no pressable labelled "${label}"`);
  return found[0];
}

export function queryAllByLabel(renderer: ReactTestRenderer, label: string): ReactTestInstance[] {
  return outermost(
    renderer.root.findAll((node) => node.props.accessibilityLabel === label && isPressable(node)),
  );
}

function textOf(node: ReactTestInstance): string {
  return node.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('');
}

/** Every text the tree renders, joined, for "shows X" assertions. */
export function allText(renderer: ReactTestRenderer): string {
  return renderer.root
    .findAll((node) => node.type === 'Text')
    .map(textOf)
    .join('\n');
}

/** The outermost pressable whose rendered text is exactly `text`. Throws when absent. */
export function getByText(renderer: ReactTestRenderer, text: string): ReactTestInstance {
  const found = queryAllByText(renderer, text);
  if (found.length === 0) throw new Error(`no pressable with text "${text}"`);
  return found[0];
}

export function queryAllByText(renderer: ReactTestRenderer, text: string): ReactTestInstance[] {
  return outermost(renderer.root.findAll((node) => isPressable(node) && textOf(node) === text));
}

/** Presses `node` and waits for whatever its handler started. */
export async function press(node: ReactTestInstance): Promise<void> {
  await act(async () => {
    await (node.props.onPress as () => unknown)();
  });
  await settle();
}

/** Flips a Switch to `value` and waits for whatever its handler started. */
export async function flip(node: ReactTestInstance, value: boolean): Promise<void> {
  await act(async () => {
    await (node.props.onValueChange as (next: boolean) => unknown)(value);
  });
  await settle();
}
