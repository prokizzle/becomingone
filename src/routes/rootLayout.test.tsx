// The root layout wraps the whole Stack in the played-set provider.
import type React from 'react';
import { Text } from 'react-native';

import RootLayout from '../../app/_layout';
import { allText, render } from '../testing/render.testutil';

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
jest.mock('../firebase', () => ({
  AccountPlayedLessonIdsProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe('root layout', () => {
  it('renders the Stack inside the played-set provider', async () => {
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
