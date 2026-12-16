import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ExpenseDetailModal } from './src/components/ExpenseDetailModal';
import { DEFAULT_SETTINGS } from './src/data/samples';
import { ApprovalsScreen } from './src/screens/ApprovalsScreen';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  fetchActiveN8nBaseUrl,
  fetchExpensesFromN8n,
  sendApprovalDecisionToN8n,
} from './src/services/n8nClient';
import {
  registerForPushNotificationsAsync,
  sendLocalNotificationAsync,
} from './src/services/notifications';
import {
  loadExpenses,
  loadSettings,
  resetDemoData,
  saveExpenses,
  saveSettings,
} from './src/services/storage';
import { COLORS, CODE_FONT, RADIUS } from './src/theme/tokens';
import { AppSettings, Expense, UserRole } from './src/types/expense';
import { formatMoney } from './src/utils/format';

type TabKey = 'expenses' | 'scan' | 'approvals';

function getWebParam(key: string): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

function SnapLedgerApp() {
  const initialTab = ((): TabKey => {
    const param = getWebParam('tab');
    if (param === 'scan' || param === 'approvals' || param === 'expenses') return param;
    return 'expenses';
  })();
  const initialRole: UserRole = getWebParam('role') === 'manager' ? 'manager' : 'employee';

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [role, setRole] = useState<UserRole>(initialRole);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [n8nConnected, setN8nConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3000);
  }, []);

  const syncFromN8n = useCallback(async (baseUrl: string) => {
    if (!baseUrl.trim()) {
      setN8nConnected(false);
      return;
    }
    const remote = await fetchExpensesFromN8n(baseUrl);
    if (remote) {
      setN8nConnected(true);
      if (remote.length > 0) {
        setExpenses(remote);
        await saveExpenses(remote);
      }
    } else {
      setN8nConnected(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const [loadedExpenses, loadedSettings] = await Promise.all([
        loadExpenses(),
        loadSettings(),
      ]);
      if (!mounted) return;
      setExpenses(loadedExpenses);
      setSettings(loadedSettings);

      const remoteUrl = (await fetchActiveN8nBaseUrl()) || loadedSettings.n8nBaseUrl;
      if (mounted && remoteUrl) {
        if (remoteUrl !== loadedSettings.n8nBaseUrl) {
          const syncedSettings = { ...loadedSettings, n8nBaseUrl: remoteUrl };
          setSettings(syncedSettings);
          await saveSettings(syncedSettings);
        }
        syncFromN8n(remoteUrl);
      }

      const push = await registerForPushNotificationsAsync();
      if (mounted && push.token && push.token !== loadedSettings.expoPushToken) {
        const nextSettings = {
          ...loadedSettings,
          n8nBaseUrl: remoteUrl || loadedSettings.n8nBaseUrl,
          expoPushToken: push.token,
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [syncFromN8n]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const activeUrl = (await fetchActiveN8nBaseUrl()) || settings.n8nBaseUrl.trim();
      if (activeUrl) {
        if (activeUrl !== settings.n8nBaseUrl) {
          const updated = { ...settings, n8nBaseUrl: activeUrl };
          setSettings(updated);
          await saveSettings(updated);
        }
        await syncFromN8n(activeUrl);
      } else {
        const local = await loadExpenses();
        setExpenses(local);
      }
    } finally {
      setRefreshing(false);
    }
  }, [settings, syncFromN8n]);

  const handleExpenseCreated = useCallback(
    async (expense: Expense) => {
      const next = [expense, ...expenses];
      setExpenses(next);
      await saveExpenses(next);
      setActiveTab('expenses');

      if (expense.status === 'pending_approval') {
        showToast(`${expense.expenseCode} sent to review`);
        await sendLocalNotificationAsync(
          'Expense Routed for Review',
          `${expense.merchant} (${formatMoney(expense.total, expense.currency)}) needs approval.`
        );
      } else {
        showToast(`${expense.expenseCode} auto-approved`);
        await sendLocalNotificationAsync(
          'Expense Auto-Approved',
          `${expense.merchant} (${formatMoney(expense.total, expense.currency)}) logged.`
        );
      }
    },
    [expenses, showToast]
  );

  const handleDecision = useCallback(
    async (expense: Expense, decision: 'approved' | 'rejected', note: string) => {
      const now = new Date().toISOString();
      const updatedList = expenses.map((item) =>
        item.id === expense.id
          ? { ...item, status: decision, reviewerNote: note, updatedAt: now }
          : item
      );
      setExpenses(updatedList);
      await saveExpenses(updatedList);

      const activeUrl = (await fetchActiveN8nBaseUrl()) || settings.n8nBaseUrl;
      const sync = await sendApprovalDecisionToN8n({
        baseUrl: activeUrl,
        expenseCode: expense.expenseCode,
        merchant: expense.merchant,
        total: expense.total,
        currency: expense.currency,
        decision,
        reviewerNote: note,
        employeeName: expense.employeeName,
        employeeEmail: expense.employeeEmail,
        expoPushToken: settings.expoPushToken,
      });

      Haptics.notificationAsync(
        decision === 'approved'
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      ).catch(() => {});

      showToast(
        `${expense.expenseCode} ${decision}${sync.synced ? ' · synced' : ''}`
      );

      await sendLocalNotificationAsync(
        decision === 'approved' ? 'Expense Approved' : 'Expense Declined',
        `${expense.merchant} (${formatMoney(expense.total, expense.currency)}) — ${note}`
      );
    },
    [expenses, settings.expoPushToken, settings.n8nBaseUrl, showToast]
  );

  const handleSaveSettings = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
  }, []);

  const handleResetDemo = useCallback(async () => {
    const fresh = await resetDemoData();
    setExpenses(fresh);
    showToast('Demo ledger restored');
  }, [showToast]);

  const pendingCount = useMemo(
    () => expenses.filter((e) => e.status === 'pending_approval').length,
    [expenses]
  );

  function selectTab(tab: TabKey) {
    Haptics.selectionAsync().catch(() => {});
    setActiveTab(tab);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      <View style={styles.screenBody}>
        {activeTab === 'expenses' ? (
          <ExpensesScreen
            expenses={expenses}
            settings={settings}
            role={role}
            n8nConnected={n8nConnected}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onChangeRole={setRole}
            onOpenSettings={() => setSettingsOpen(true)}
            onSelectExpense={setSelectedExpense}
          />
        ) : null}

        {activeTab === 'scan' ? (
          <ScanScreen
            settings={settings}
            n8nConnected={n8nConnected}
            existingExpenses={expenses}
            onExpenseCreated={handleExpenseCreated}
            onGoToSettings={() => setSettingsOpen(true)}
          />
        ) : null}

        {activeTab === 'approvals' ? (
          <ApprovalsScreen
            expenses={expenses}
            role={role}
            onSwitchToManager={() => setRole('manager')}
            onDecision={handleDecision}
            onSelectExpense={setSelectedExpense}
          />
        ) : null}

        {toast ? (
          <View style={styles.toastBar}>
            <View style={styles.toastDot} />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}
      </View>

      {/* Native 3-Slot Fintech Bottom Dock with Center Obsidian Scan Trigger */}
      <View style={styles.dockWrap}>
        <View style={styles.dock}>
          <Pressable onPress={() => selectTab('expenses')} style={styles.dockItem}>
            <Feather
              name="list"
              size={19}
              color={activeTab === 'expenses' ? COLORS.ink : COLORS.inkFaint}
            />
            <Text style={[styles.dockLabel, activeTab === 'expenses' && styles.dockLabelActive]}>
              Ledger
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setActiveTab('scan');
            }}
            style={({ pressed }) => [
              styles.scanFab,
              activeTab === 'scan' && styles.scanFabActive,
              pressed && { opacity: 0.9 },
            ]}
          >
            <Feather name="camera" size={18} color={COLORS.onObsidian} />
            <Text style={styles.scanFabText}>Scan</Text>
          </Pressable>

          <Pressable onPress={() => selectTab('approvals')} style={styles.dockItem}>
            <View style={styles.iconBadgeWrap}>
              <Feather
                name="check-circle"
                size={19}
                color={activeTab === 'approvals' ? COLORS.ink : COLORS.inkFaint}
              />
              {pendingCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{pendingCount}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.dockLabel, activeTab === 'approvals' && styles.dockLabelActive]}>
              Approvals
            </Text>
          </Pressable>
        </View>
      </View>

      <ExpenseDetailModal
        expense={selectedExpense}
        role={role}
        onClose={() => setSelectedExpense(null)}
        onDecision={handleDecision}
      />

      <SettingsScreen
        visible={settingsOpen}
        settings={settings}
        n8nConnected={n8nConnected}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onResetDemo={handleResetDemo}
        onConnectionStatusChange={setN8nConnected}
        onSyncRemote={syncFromN8n}
      />
    </SafeAreaView>
  );
}

const ANDROID_APK_URL =
  process.env.EXPO_PUBLIC_ANDROID_APK_URL ??
  'https://expo.dev/accounts/st0icc/projects/snapledger-mobile/builds/c7f080d8-0dcd-4a9e-acc9-3fd5dbb24167';
const GITHUB_REPO_URL = 'https://github.com/dev-St0ic/snapledger-mobile';

export default function App() {
  const { width } = useWindowDimensions();

  if (Platform.OS === 'web' && width > 500) {
    return (
      <SafeAreaProvider>
        <View style={styles.webStage}>
          <View style={styles.webPhoneFrame}>
            <SnapLedgerApp />
          </View>
          <View style={styles.webFooterBar}>
            <Text style={styles.webFooterLabel}>SnapLedger Mobile · Expo + n8n</Text>
            <View style={styles.webFooterActions}>
              <Pressable
                onPress={() => Linking.openURL(GITHUB_REPO_URL)}
                style={({ pressed }) => [styles.webLinkBtn, pressed && { opacity: 0.7 }]}
              >
                <Feather name="github" size={13} color={COLORS.inkSecondary} />
                <Text style={styles.webLinkText}>GitHub</Text>
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(ANDROID_APK_URL)}
                style={({ pressed }) => [styles.webApkBtn, pressed && { opacity: 0.88 }]}
              >
                <Feather name="download" size={13} color={COLORS.onObsidian} />
                <Text style={styles.webApkText}>Download Android APK</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SnapLedgerApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  webStage: {
    flex: 1,
    backgroundColor: '#E8E6DF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 12,
  },
  webPhoneFrame: {
    width: '100%',
    maxWidth: 404,
    flex: 1,
    maxHeight: 808,
    borderRadius: 32,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.canvas,
  },
  webFooterBar: {
    width: '100%',
    maxWidth: 404,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 10,
  },
  webFooterLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  webFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  webLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  webLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  webApkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.obsidian,
  },
  webApkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  screenBody: {
    flex: 1,
  },
  toastBar: {
    position: 'absolute',
    bottom: 84,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.obsidian,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  toastDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.emeraldBright,
  },
  toastText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
  dockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 16,
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dockItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  dockLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkFaint,
  },
  dockLabelActive: {
    color: COLORS.ink,
  },
  scanFab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.obsidian,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
  },
  scanFabActive: {
    backgroundColor: COLORS.obsidianPressed,
  },
  scanFabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.onObsidian,
    letterSpacing: -0.1,
  },
  iconBadgeWrap: {
    position: 'relative',
    paddingHorizontal: 6,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -2,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: CODE_FONT,
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.onObsidian,
  },
});
