import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { ExpenseStatus } from '../types/expense';

interface StatusPillProps {
  status: ExpenseStatus;
  compact?: boolean;
}

const STATUS_META: Record<
  ExpenseStatus,
  { label: string; color: string; bg: string; dot: string }
> = {
  approved: {
    label: 'Approved',
    color: COLORS.emerald,
    bg: COLORS.emeraldBg,
    dot: COLORS.emeraldBright,
  },
  pending_approval: {
    label: 'Review',
    color: COLORS.amber,
    bg: COLORS.amberBg,
    dot: COLORS.amber,
  },
  rejected: {
    label: 'Declined',
    color: COLORS.crimson,
    bg: COLORS.crimsonBg,
    dot: COLORS.crimson,
  },
};

export function StatusPill({ status, compact = false }: StatusPillProps) {
  const meta = STATUS_META[status];
  if (compact) {
    return (
      <View style={styles.compactWrap}>
        <View style={[styles.dotSmall, { backgroundColor: meta.dot }]} />
        <Text style={[styles.compactLabel, { color: meta.color }]}>{meta.label}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.pill, { backgroundColor: meta.bg }]}>
      <View style={[styles.dot, { backgroundColor: meta.dot }]} />
      <Text style={[styles.label, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  compactWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dotSmall: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  compactLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
