import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReactNativeLegal } from 'react-native-legal';
import * as Sentry from '@sentry/react-native';
import { BECOMINGONE_DELETION_COPY, clearBecomingOneDevice } from '../src/account/becomingOneDeletion';
import { BECOMINGONE_RESET_COPY, confirmReset, resetBecomingOneDevice } from '../src/account/becomingOneReset';
import { confirmDeletion } from '../src/account/deletionDialog';
import { useAuthUser } from '../src/firebase/auth';
import { forgetPlayback } from '../src/playback/forgetPlayback';
import { becomingOnePracticeLog } from '../src/practiceLog/becomingOneLog';
import { Settings } from '../src/screens/Settings';
import { deleteMyData } from '../src/supabase/deletionClient';
import { USE_SUPABASE } from '../src/supabase/config';

/**
 * Settings (BOI-42, goodparts-emf). Delete my data deletes the anonymous account and clears the
 * phone, then starts onboarding again, as on the day the app was installed. It needs the Supabase
 * backend (the RPC and the session live there), so the Firebase build does not offer it until
 * BOI-20. Start fresh on this phone clears the same phone data and keeps the account; it needs no
 * backend, so every build offers it.
 */
export default function SettingsRoute() {
  const user = useAuthUser();
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const busy = deleting || resetting;

  const deviceDeps = {
    clearLog: () => becomingOnePracticeLog.clearAll(),
    removeItem: (key: string) => AsyncStorage.removeItem(key),
  };

  const askToReset = () => {
    if (busy) return;
    confirmReset({
      alert: Alert.alert,
      copy: BECOMINGONE_RESET_COPY,
      run: async () => {
        setResetting(true);
        try {
          await resetBecomingOneDevice({
            ...deviceDeps,
            forgetPlayback: () =>
              forgetPlayback((event, error) => Sentry.captureException(error, { tags: { area: 'reset', event } })),
          });
        } catch (err) {
          Sentry.captureException(err, { tags: { area: 'reset', event: 'clear_device_data_failed' } });
          throw err;
        } finally {
          setResetting(false);
        }
      },
      onFinished: (ok) => {
        if (ok) router.replace('/onboarding');
      },
    });
  };

  const askToDelete = () => {
    const uid = user?.uid;
    if (!uid || busy) return;
    confirmDeletion({
      alert: Alert.alert,
      copy: BECOMINGONE_DELETION_COPY,
      run: async () => {
        setDeleting(true);
        try {
          return await deleteMyData(uid, () => clearBecomingOneDevice(deviceDeps));
        } finally {
          setDeleting(false);
        }
      },
      onFinished: (result) => {
        if (result) router.replace('/onboarding');
      },
    });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Settings
        onBack={() => router.back()}
        onOpenLicenses={() => ReactNativeLegal.launchLicenseListScreen('Open-source licenses')}
        reset={{ label: BECOMINGONE_RESET_COPY.button, onReset: askToReset, disabled: busy }}
        deletion={
          USE_SUPABASE
            ? { label: BECOMINGONE_DELETION_COPY.button, onDelete: askToDelete, disabled: busy || !user }
            : undefined
        }
      />
    </>
  );
}
