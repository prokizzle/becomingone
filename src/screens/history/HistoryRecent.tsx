// Recent sessions: title, length and day of each, newest first.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BO } from '../../theme/tokens';
import { Eyebrow } from '../../theme/primitives';
import type { HistoryEntry } from '../historyData';

interface HistoryRecentProps {
  entries: readonly HistoryEntry[];
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function HistoryRecent({ entries }: HistoryRecentProps) {
  return (
    <View style={styles.section}>
      <Eyebrow>Recent sessions</Eyebrow>
      {entries.length === 0 ? (
        <Text style={styles.empty}>No sessions yet. Finished meditations show up here.</Text>
      ) : (
        entries.map((entry) => (
          <View key={`${entry.lessonId}-${entry.at.getTime()}`} style={styles.row}>
            <Text style={styles.title} numberOfLines={1}>
              {entry.title}
            </Text>
            <Text style={styles.meta}>{`${entry.minutes} min · ${entry.at.toLocaleDateString(undefined, DATE_FORMAT)}`}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 20, paddingTop: 28, gap: 12 },
  empty: { fontFamily: BO.sans, fontSize: 13, color: BO.textTer },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: BO.line,
  },
  title: { flex: 1, fontFamily: BO.sans, fontSize: 15, fontWeight: '600', color: BO.text },
  meta: { fontFamily: BO.sans, fontSize: 12, color: BO.textTer, fontVariant: ['tabular-nums'] },
});
