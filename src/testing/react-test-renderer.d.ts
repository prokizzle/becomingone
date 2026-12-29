// The slice of react-test-renderer's API the component tests use. The package is a
// devDependency already; its @types package is not, and adding one would change the lockfile.
declare module 'react-test-renderer' {
  import type { ReactElement } from 'react';

  export interface ReactTestInstance {
    type: unknown;
    props: Record<string, unknown>;
    children: (ReactTestInstance | string)[];
    parent: ReactTestInstance | null;
    findAll(predicate: (node: ReactTestInstance) => boolean): ReactTestInstance[];
    findAllByProps(props: Record<string, unknown>): ReactTestInstance[];
    findByType(type: unknown): ReactTestInstance;
    findAllByType(type: unknown): ReactTestInstance[];
  }

  export interface ReactTestRenderer {
    root: ReactTestInstance;
    toJSON(): unknown;
    unmount(): void;
    update(element: ReactElement): void;
  }

  export function create(element: ReactElement): ReactTestRenderer;
  export function act(callback: () => Promise<void>): Promise<void>;
  export function act(callback: () => void): void;
}
