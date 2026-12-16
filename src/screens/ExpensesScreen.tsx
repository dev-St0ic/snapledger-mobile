import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ExpenseRow } from '../components/ExpenseRow';
import { COLORS, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { AppSettings, Expense, ExpenseStatus, UserRole } from '../types/expense';
import {
  formatDateGroupLabel,
  formatMoney,
  formatWholeMoney,
} from '../utils/format';

interface ExpensesScreenProps {
  expenses: Expense[];
  settings: AppSettings;
  role: UserRole;
  n8nConnected: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onChangeRole: (role: UserRole) => void;
  onOpenSettings: () => void;
  onSelectExpense: (expense: Expense) => void;
}

type FilterOption = 'all' | ExpenseStatus;

const FILTERS: { key: FilterOption; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending_approval', label: 'In Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Declined' },
];

export function ExpensesScreen({
  expenses,
  settings,
  role,
  n8nConnected,
  refreshing,
  onRefresh,
  onChangeRole,
  onOpenSettings,
  onSelectExpense,
}: ExpensesScreenProps) {
  const [filter, setFilter] = useState<FilterOption>('all');

  const stats = useMemo(() => {
    let approvedTotal = 0;
    let pendingTotal = 0;
    let pendingCount = 0;

    for (const item of expenses) {
      if (item.status === 'approved') {
        approvedTotal += item.total;
      } else if (item.status === 'pending_approval') {
        pendingTotal += item.total;
        pendingCount += 1;
      }
    }

    const total = approvedTotal + pendingTotal;
    const approvedPct = total > 0 ? Math.min(100, (approvedTotal / total) * 100) : 0;
    const pendingPct = total > 0 ? Math.min(100 - approvedPct, (pendingTotal / total) * 100) : 0;

    return {
      total,
      approvedTotal,
      pendingTotal,
      pendingCount,
      approvedPct,
      pendingPct,
    };
  }, [expenses]);

  const groupedExpenses = useMemo(() => {
    const filtered =
      filter === 'all' ? expenses : expenses.filter((e) => e.status === filter);

    const groups = new Map<string, Expense[]>();
    for (const item of filtered) {
      const key = item.expenseDate.slice(0, 10) || 'unknown';
      const bucket = groups.get(key) ?? [];
      bucket.push(item);
      groups.set(key, bucket);
    }

    return Array.from(groups.entries()).map(([dateKey, items]) => ({
      dateKey,
      label: formatDateGroupLabel(dateKey),
      subtotal: items.reduce((sum, i) => sum + (i.status === 'rejected' ? 0 : i.total), 0),
      items,
    }));
  }, [expenses, filter]);

  function handleRoleToggle(nextRole: UserRole) {
    if (nextRole === role) return;
    Haptics.selectionAsync().catch(() => {});
    onChangeRole(nextRole);
  }

  const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long' }).toUpperCase();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.ink} />
      }
    >
      {/* Minimal Native Fintech Header */}
      <View style={styles.topBar}>
        <Text style={styles.wordmark}>SnapLedger</Text>

        <View style={styles.headerRight}>
          <View style={styles.roleSwitch}>
            <Pressable
              onPress={() => handleRoleToggle('employee')}
              style={[styles.rolePill, role === 'employee' && styles.rolePillActive]}
            >
              <Text style={[styles.roleText, role === 'employee' && styles.roleTextActive]}>
                Staff
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleRoleToggle('manager')}
              style={[styles.rolePill, role === 'manager' && styles.rolePillActive]}
            >
              <Text style={[styles.roleText, role === 'manager' && styles.roleTextActive]}>
                Manager
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onOpenSettings();
            }}
            style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.7 }]}
            accessibilityLabel="Integrations and Settings"
          >
            <Feather name="sliders" size={16} color={COLORS.ink} />
            <View
              style={[
                styles.liveDot,
                { backgroundColor: n8nConnected ? COLORS.emeraldBright : COLORS.amber },
              ]}
            />
          </Pressable>
        </View>
      </View>

      {/* Open-Canvas Balance / Spend Section (Mercury / Ramp Hierarchy) */}
      <View style={styles.balanceSection}>
        <View style={styles.eyebrowRow}>
          <Text style={styles.eyebrow}>{monthLabel} REIMBURSABLE</Text>
          <Text style={styles.capText}>
            Cap {formatWholeMoney(settings.autoApproveLimit, settings.currency)}
          </Text>
        </View>

        <Text style={styles.balanceFigure}>
          {formatMoney(stats.total, settings.currency)}
        </Text>

        {/* Slim Stacked Spend Bar */}
        <View style={styles.barTrack}>
          {stats.approvedPct > 0 ? (
            <View
              style={[
                styles.barSegment,
                { width: `${stats.approvedPct}%`, backgroundColor: COLORS.obsidian },
              ]}
            />
          ) : null}
          {stats.pendingPct > 0 ? (
            <View
              style={[
                styles.barSegment,
                { width: `${stats.pendingPct}%`, backgroundColor: COLORS.amber },
              ]}
            />
          ) : null}
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.obsidian }]} />
            <Text style={styles.legendLabel}>Approved</Text>
            <Text style={styles.legendVal}>
              {formatMoney(stats.approvedTotal, settings.currency)}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.amber }]} />
            <Text style={styles.legendLabel}>In review ({stats.pendingCount})</Text>
            <Text style={styles.legendVal}>
              {formatMoney(stats.pendingTotal, settings.currency)}
            </Text>
          </View>
        </View>
      </View>

      {/* Clean Underlined Filter Tabs */}
      <View style={styles.filterBar}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setFilter(f.key);
              }}
              style={[styles.filterTab, active && styles.filterTabActive]}
            >
              <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date-Grouped Expense Ledger */}
      {groupedExpenses.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Nothing in this view</Text>
          <Text style={styles.emptyBody}>
            Tap Scan below to capture a receipt or switch filters.
          </Text>
        </View>
      ) : (
        <View style={styles.groupsWrap}>
          {groupedExpenses.map((group) => (
            <View key={group.dateKey} style={styles.groupBlock}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <Text style={styles.groupSubtotal}>
                  {formatMoney(group.subtotal, settings.currency)}
                </Text>
              </View>
              <View style={styles.groupCard}>
                {group.items.map((expense, idx) => (
                  <ExpenseRow
                    key={expense.id}
                    expense={expense}
                    isLast={idx === group.items.length - 1}
                    onPress={onSelectExpense}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  content: {
    paddingTop: SPACING.sm,
    paddingBottom: 100,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 2,
  },
  rolePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  rolePillActive: {
    backgroundColor: COLORS.surface,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  roleTextActive: {
    color: COLORS.ink,
  },
  settingsBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: COLORS.surface,
  },
  balanceSection: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xl,
    gap: 10,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.inkMuted,
  },
  capText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkFaint,
    fontFamily: MONO_FONT,
  },
  balanceFigure: {
    fontFamily: MONO_FONT,
    fontSize: 38,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.surfaceMuted,
    flexDirection: 'row',
    overflow: 'hidden',
    marginTop: 2,
  },
  barSegment: {
    height: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendLabel: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  legendVal: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  filterBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    gap: 20,
    marginBottom: SPACING.lg,
  },
  filterTab: {
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterTabActive: {
    borderBottomColor: COLORS.ink,
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  filterTabTextActive: {
    color: COLORS.ink,
  },
  groupsWrap: {
    paddingHorizontal: SPACING.lg,
    gap: 20,
  },
  groupBlock: {
    gap: 8,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  groupLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 0.2,
  },
  groupSubtotal: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkFaint,
    fontVariant: ['tabular-nums'],
  },
  groupCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  emptyWrap: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: 48,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  emptyBody: {
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
});
