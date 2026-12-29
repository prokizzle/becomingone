// "Last 5 weeks" calendar — weekday labels + grid of CalendarCells.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BO } from '../../theme/tokens';
import { Eyebrow, Sans } from '../../theme/primitives';
import { WEEKDAY_LABELS, type CalendarDay } from '../historyData';
import { CalendarCell } from './CalendarCell';

interface HistoryCalendarProps {
  days: readonly CalendarDay[];
  totalSessions: number;
}

const DAYS_PER_WEEK = 7;

function weeksOf(days: readonly CalendarDay[]): CalendarDay[][] {
  return Array.from({ length: Math.ceil(days.length / DAYS_PER_WEEK) }, (_, i) =>
    days.slice(i * DAYS_PER_WEEK, (i + 1) * DAYS_PER_WEEK),
  );
}

export function HistoryCalendar({ days, totalSessions }: HistoryCalendarProps) {
  const weeks = weeksOf(days);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Eyebrow>Last 5 weeks</Eyebrow>
        <Sans size={11.5} color={BO.textTer}>
          {`${totalSessions} ${totalSessions === 1 ? 'session' : 'sessions'}`}
        </Sans>
      </View>
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((d, i) => (
          <Text key={`${d}-${i}`} style={styles.weekdayLabel}>
            {d}
          </Text>
        ))}
      </View>
      <View style={styles.weekStack}>
        {weeks.map((week) => (
          <View key={week[0].date} style={styles.weekRow}>
            {week.map((cell) => (
              <CalendarCell key={cell.date} cell={cell} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 20, paddingTop: 24 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 12,
  },
  weekdayRow: { flexDirection: 'row', gap: 7, marginBottom: 8 },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: BO.sans,
    fontSize: 10.5,
    fontWeight: '600',
    color: BO.textTer,
  },
  weekStack: { gap: 7 },
  weekRow: { flexDirection: 'row', gap: 7 },
});
