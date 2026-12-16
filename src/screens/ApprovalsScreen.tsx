import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusPill } from '../components/StatusPill';
import { COLORS, CODE_FONT, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { Expense, UserRole } from '../types/expense';
import { formatMoney, formatShortDate } from '../utils/format';

interface ApprovalsScreenProps {
  expenses: Expense[];
  role: UserRole;
  onSwitchToManager: () => void;
  onDecision: (
    expense: Expense,
    decision: 'approved' | 'rejected',
    note: string
  ) => Promise<void>;
  onSelectExpense: (expense: Expense) => void;
}

export function ApprovalsScreen({
  expenses,
  role,
  onSwitchToManager,
  onDecision,
  onSelectExpense,
}: ApprovalsScreenProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pending = useMemo(
    () => expenses.filter((e) => e.status === 'pending_approval'),
    [expenses]
  );

  const reviewed = useMemo(
    () => expenses.filter((e) => e.status !== 'pending_approval').slice(0, 6),
    [expenses]
  );

  async function handlePress(expense: Expense, decision: 'approved' | 'rejected') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusyId(expense.id);
    try {
      const note =
        (notes[expense.id] ?? '').trim() ||
        (decision === 'approved'
          ? 'Approved via SnapLedger Mobile'
          : 'Declined — please attach compliant receipt');
      await onDecision(expense, decision, note);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Approvals</Text>
        <Text style={styles.countText}>
          {pending.length} {pending.length === 1 ? 'item' : 'items'} pending
        </Text>
      </View>

      {role !== 'manager' ? (
        <View style={styles.roleStrip}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.roleTitle}>Staff view</Text>
            <Text style={styles.roleSub}>Switch to Manager to approve or decline claims.</Text>
          </View>
          <Pressable onPress={onSwitchToManager} style={styles.switchBtn}>
            <Text style={styles.switchBtnText}>Switch</Text>
          </Pressable>
        </View>
      ) : null}

      {pending.length === 0 ? (
        <View style={styles.emptyCard}>
          <Feather name="check" size={20} color={COLORS.emerald} />
          <Text style={styles.emptyTitle}>All caught up</Text>
          <Text style={styles.emptyBody}>No expenses waiting for review.</Text>
        </View>
      ) : (
        <View style={styles.queueList}>
          {pending.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <View key={item.id} style={styles.reviewCard}>
                <Pressable onPress={() => onSelectExpense(item)} style={styles.cardTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.metaTop}>
                      {item.employeeName} · {formatShortDate(item.expenseDate)}
                    </Text>
                    <Text style={styles.merchant}>{item.merchant}</Text>
                    <Text style={styles.code}>
                      {item.expenseCode} · {item.category}
                    </Text>
                  </View>
                  <Text style={styles.amount}>{formatMoney(item.total, item.currency)}</Text>
                </Pressable>

                {item.policyFlag ? (
                  <View style={styles.flagStrip}>
                    <Text style={styles.flagText}>{item.policyFlag}</Text>
                  </View>
                ) : null}

                {role === 'manager' ? (
                  <View style={styles.controls}>
                    <TextInput
                      value={notes[item.id] ?? ''}
                      onChangeText={(txt) =>
                        setNotes((prev) => ({ ...prev, [item.id]: txt }))
                      }
                      placeholder="Add a note (optional)"
                      placeholderTextColor={COLORS.inkFaint}
                      style={styles.noteInput}
                    />
                    <View style={styles.btnRow}>
                      <Pressable
                        disabled={isBusy}
                        onPress={() => handlePress(item, 'rejected')}
                        style={[styles.declineBtn, isBusy && { opacity: 0.5 }]}
                      >
                        <Text style={styles.declineText}>Decline</Text>
                      </Pressable>
                      <Pressable
                        disabled={isBusy}
                        onPress={() => handlePress(item, 'approved')}
                        style={[styles.approveBtn, isBusy && { opacity: 0.5 }]}
                      >
                        <Text style={styles.approveText}>
                          {isBusy ? 'Syncing…' : 'Approve'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      {reviewed.length > 0 ? (
        <View style={styles.historySection}>
          <Text style={styles.sectionLabel}>RECENT DECISIONS</Text>
          <View style={styles.historyCard}>
            {reviewed.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={() => onSelectExpense(item)}
                style={[
                  styles.historyRow,
                  idx === reviewed.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.historyMerchant} numberOfLines={1}>
                    {item.merchant}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {item.expenseCode} · {formatShortDate(item.expenseDate)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Text style={styles.historyAmt}>
                    {formatMoney(item.total, item.currency)}
                  </Text>
                  <StatusPill status={item.status} compact />
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: 110,
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  roleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  roleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  roleSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  switchBtn: {
    backgroundColor: COLORS.obsidian,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  switchBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 4,
  },
  emptyBody: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  queueList: {
    gap: 12,
  },
  reviewCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaTop: {
    fontSize: 12,
    color: COLORS.inkMuted,
    fontWeight: '500',
  },
  merchant: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  code: {
    fontFamily: CODE_FONT,
    fontSize: 11,
    color: COLORS.inkFaint,
  },
  amount: {
    fontFamily: MONO_FONT,
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  flagStrip: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.amber,
    backgroundColor: COLORS.amberBg,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.xs,
  },
  flagText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.amber,
    lineHeight: 17,
  },
  controls: {
    gap: 10,
  },
  noteInput: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.ink,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  declineBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  declineText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  approveBtn: {
    flex: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.obsidian,
  },
  approveText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
  historySection: {
    gap: 8,
    marginTop: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkFaint,
  },
  historyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 10,
  },
  historyMerchant: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  historyMeta: {
    fontFamily: CODE_FONT,
    fontSize: 11,
    color: COLORS.inkFaint,
  },
  historyAmt: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
});
