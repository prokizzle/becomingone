// History: settings entry, practice stats, the calendar and the recent sessions.
//
// Presentational: the route (app/(tabs)/history.tsx) reads the practice log and passes the
// computed values down. Each section owns its own StyleSheet.

import React from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '../theme/primitives';
import type { CalendarDay, HistoryEntry, HistoryStats } from './historyData';
import { HistoryCalendar } from './history/HistoryCalendar';
import { HistoryNav } from './history/HistoryNav';
import { HistoryRecent } from './history/HistoryRecent';
import { HistoryStatsRow } from './history/HistoryStatsRow';

export interface HistoryProps {
  stats: HistoryStats;
  calendar: CalendarDay[];
  recent: HistoryEntry[];
  onOpenSettings?: () => void;
}

export function History({ stats, calendar, recent, onOpenSettings }: HistoryProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
      >
        <HistoryNav onOpenSettings={onOpenSettings} />
        <HistoryStatsRow stats={stats} />
        <HistoryCalendar days={calendar} totalSessions={stats.sessions} />
        <HistoryRecent entries={recent} />
      </ScrollView>
    </Screen>
  );
}
