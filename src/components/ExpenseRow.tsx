import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { Expense } from '../types/expense';
import { formatMoney, getMerchantInitials } from '../utils/format';
import { StatusPill } from './StatusPill';

interface ExpenseRowProps {
  expense: Expense;
  isLast?: boolean;
  onPress: (expense: Expense) => void;
}

export function ExpenseRow({ expense, isLast = false, onPress }: ExpenseRowProps) {
  const initials = getMerchantInitials(expense.merchant);
  const isFlagged = Boolean(expense.policyFlag) && expense.status === 'pending_approval';

  return (
    <Pressable
      onPress={() => onPress(expense)}
      style={({ pressed }) => [
        styles.row,
        isLast && styles.rowLast,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={[styles.monogram, isFlagged && styles.monogramFlagged]}>
        <Text style={[styles.monogramText, isFlagged && styles.monogramTextFlagged]}>
          {initials}
        </Text>
      </View>

      <View style={styles.middle}>
        <Text style={styles.merchant} numberOfLines={1}>
          {expense.merchant}
        </Text>
        <View style={styles.subRow}>
          <Text style={styles.subText} numberOfLines={1}>
            {expense.category}
          </Text>
          {expense.source === 'n8n_live' ? (
            <View style={styles.syncDotWrap}>
              <View style={styles.syncDot} />
              <Text style={styles.syncLabel}>Synced</Text>
            </View>
          ) : null}
        </View>
        {isFlagged ? (
          <View style={styles.flagStrip}>
            <Feather name="alert-circle" size={11} color={COLORS.amber} />
            <Text style={styles.flagText} numberOfLines={1}>
              {expense.policyFlag}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            expense.status === 'rejected' && styles.amountDeclined,
          ]}
        >
          {formatMoney(expense.total, expense.currency)}
        </Text>
        <StatusPill status={expense.status} compact />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 12,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowPressed: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  monogram: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramFlagged: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  monogramText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    letterSpacing: 0.4,
  },
  monogramTextFlagged: {
    color: COLORS.amber,
  },
  middle: {
    flex: 1,
    gap: 2,
  },
  merchant: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
    letterSpacing: -0.25,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subText: {
    fontSize: 12,
    color: COLORS.inkMuted,
    flexShrink: 1,
  },
  syncDotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  syncDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.emeraldBright,
  },
  syncLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.inkFaint,
  },
  flagStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  flagText: {
    fontSize: 11,
    color: COLORS.amber,
    fontWeight: '500',
    flexShrink: 1,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  amount: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  amountDeclined: {
    color: COLORS.inkFaint,
    textDecorationLine: 'line-through',
  },
});
