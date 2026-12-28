// You: settings entry, practice stats and the calendar.
//
// Composes the you/* sub-components. Each section owns its own
// StyleSheet so the screen file stays a thin orchestrator.

import React from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '../theme/primitives';
import { YouNav } from './you/YouNav';
import { YouStatsRow } from './you/YouStatsRow';
import { YouCalendar } from './you/YouCalendar';

interface YouProps {
  totalSessions?: number;
  onOpenSettings?: () => void;
  onAdd?: () => void;
}

export function You({ totalSessions = 21, onOpenSettings, onAdd }: YouProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
      >
        <YouNav onOpenSettings={onOpenSettings} onAdd={onAdd} />
        <YouStatsRow />
        <YouCalendar totalSessions={totalSessions} />
      </ScrollView>
    </Screen>
  );
}
