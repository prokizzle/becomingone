// Three-up stat cards: streak, minutes and sessions.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BO, withAlpha } from '../../theme/tokens';
import { Icon } from '../../theme/Icon';
import type { IconName } from '../../theme/iconNames';
import type { HistoryStats } from '../historyData';

interface HistoryStatsRowProps {
  stats: HistoryStats;
}

function statCards(stats: HistoryStats): { value: string; label: string; icon: IconName }[] {
  return [
    { value: String(stats.streakDays), label: 'day streak', icon: 'flame' },
    { value: String(stats.minutes), label: 'minutes', icon: 'clock' },
    { value: String(stats.sessions), label: 'sessions', icon: 'leaf' },
  ];
}

export function HistoryStatsRow({ stats }: HistoryStatsRowProps) {
  return (
    <View style={styles.statRow}>
      {statCards(stats).map((stat) => (
        <View key={stat.label} style={styles.statCard}>
          <Icon name={stat.icon} size={19} color={BO.primary} strokeWidth={1.7} />
          <Text style={styles.statValue}>{stat.value}</Text>
          <Text style={styles.statLabel}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  statRow: {
    paddingHorizontal: 16,
    paddingTop: 22,
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    paddingVertical: 15,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: BO.surface,
    borderWidth: 0.5,
    borderColor: BO.line,
    alignItems: 'center',
    shadowColor: withAlpha(BO.text, 0.06),
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 2,
  },
  statValue: {
    fontFamily: BO.serif,
    fontSize: 26,
    fontWeight: '600',
    color: BO.text,
    marginTop: 7,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: BO.sans,
    fontSize: 11,
    color: BO.textTer,
    marginTop: 2,
  },
});
