// The root layout wraps the whole Stack in the account-keyed played-set provider (BOI-33), so the
// played set follows a sign-in, a sign-out or a merge rather than the first account's.
import type React from 'react';
import { Text } from 'react-native';

import RootLayout from '../../app/_layout';
import { allText, render } from '../testing/render.testutil';

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureMessage: jest.fn(),
  wrap: (component: unknown) => component,
  TouchEventBoundary: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: () => Promise.resolve(),
  hideAsync: () => Promise.resolve(),
}));
jest.mock('react-native-reanimated', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  const Stack = () => <MockText>stack</MockText>;
  Stack.Screen = () => null;
  return {
    DefaultTheme: { colors: {} },
    ErrorBoundary: () => null,
    Stack,
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});
jest.mock('../navigation/useSessionLifecycle', () => ({ useSessionLifecycle: jest.fn() }));
jest.mock('../practiceLog/becomingOneLog', () => ({ becomingOnePracticeLog: { marker: 'device log' } }));
jest.mock('../observability/sentry', () => ({
  SENTRY_SAMPLE_RATES: {},
  beforeBreadcrumb: jest.fn(),
  beforeSendEvent: jest.fn(),
  beforeSendTransactionEvent: jest.fn(),
  buildSentryIntegrations: jest.fn(),
}));
jest.mock('../firebase', () => ({
  AccountPlayedLessonIdsProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe('root layout (BOI-33)', () => {
  it('renders the Stack inside the account-keyed played-set provider', async () => {
    const { AccountPlayedLessonIdsProvider } = jest.requireMock<{
      AccountPlayedLessonIdsProvider: React.ComponentType<{ children: React.ReactNode }>;
    }>('../firebase');
    const screen = await render(<RootLayout />);
    const [provider] = screen.root.findAll((node) => node.type === AccountPlayedLessonIdsProvider);
    expect(provider).toBeDefined();
    expect(allText(screen)).toContain('stack');
    expect(provider.findAll((node) => node.type === Text).map((node) => node.props.children)).toContain('stack');
  });
});
