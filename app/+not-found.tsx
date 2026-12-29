import { Link, Stack } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Sans, Screen, Serif } from '../src/theme/primitives';
import { BO } from '../src/theme/tokens';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <Screen style={styles.container}>
        <Serif italic={false} size={22}>
          This screen doesn’t exist.
        </Serif>
        <Link href="/" style={styles.link}>
          <Sans size={14} weight="600" color={BO.primary}>
            Go to Today
          </Sans>
        </Link>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
});
