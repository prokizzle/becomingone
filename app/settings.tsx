import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReactNativeLegal } from 'react-native-legal';
import { BECOMINGONE_DELETION_COPY, clearBecomingOneDevice } from '../src/account/becomingOneDeletion';
import { confirmDeletion } from '../src/account/deletionDialog';
import { useAuthUser } from '../src/firebase/auth';
import { becomingOnePracticeLog } from '../src/practiceLog/becomingOneLog';
import { Settings } from '../src/screens/Settings';
import { deleteMyData } from '../src/supabase/deletionClient';
import { USE_SUPABASE } from '../src/supabase/config';

/**
 * Settings (BOI-42). Delete my data deletes the anonymous account and clears the phone, then starts
 * onboarding again, as on the day the app was installed. It needs the Supabase backend (the RPC and
 * the session live there), so the Firebase build shows only the licenses until BOI-20.
 */
export default function SettingsRoute() {
  const user = useAuthUser();
  const [deleting, setDeleting] = useState(false);

  const askToDelete = () => {
    const uid = user?.uid;
    if (!uid || deleting) return;
    confirmDeletion({
      alert: Alert.alert,
      copy: BECOMINGONE_DELETION_COPY,
      run: async () => {
        setDeleting(true);
        try {
          return await deleteMyData(uid, () =>
            clearBecomingOneDevice({
              clearLog: () => becomingOnePracticeLog.clearAll(),
              removeItem: (key) => AsyncStorage.removeItem(key),
            }),
          );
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
        deletion={
          USE_SUPABASE
            ? { label: BECOMINGONE_DELETION_COPY.button, onDelete: askToDelete, disabled: deleting || !user }
            : undefined
        }
      />
    </>
  );
}
