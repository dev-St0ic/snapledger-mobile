import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { normalizeBaseUrl, pingN8nBackend } from '../services/n8nClient';
import {
  registerForPushNotificationsAsync,
  sendLocalNotificationAsync,
} from '../services/notifications';
import { COLORS, CODE_FONT, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { AppSettings, CurrencyCode } from '../types/expense';

interface SettingsModalProps {
  visible: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onConnectionStatusChange: (connected: boolean) => void;
}

export function SettingsScreen({
  visible,
  settings,
  onClose,
  onSaveSettings,
  onResetDemo,
  onConnectionStatusChange,
}: SettingsModalProps) {
  const [n8nUrl, setN8nUrl] = useState(settings.n8nBaseUrl);
  const [employeeName, setEmployeeName] = useState(settings.employeeName);
  const [employeeEmail, setEmployeeEmail] = useState(settings.employeeEmail);
  const [capText, setCapText] = useState(String(settings.autoApproveLimit));
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);

  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pushStatus, setPushStatus] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setN8nUrl(settings.n8nBaseUrl);
      setEmployeeName(settings.employeeName);
      setEmployeeEmail(settings.employeeEmail);
      setCapText(String(settings.autoApproveLimit));
      setCurrency(settings.currency);
    }
  }, [visible, settings]);

  async function handleSaveAndPing() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const cleanedUrl = normalizeBaseUrl(n8nUrl);
    const parsedCap = Math.max(0, parseFloat(capText) || 5000);

    const updated: AppSettings = {
      ...settings,
      n8nBaseUrl: cleanedUrl,
      employeeName: employeeName.trim() || 'Jerald Reyes',
      employeeEmail: employeeEmail.trim() || 'jerald@snapledger.demo',
      autoApproveLimit: parsedCap,
      currency,
    };

    setN8nUrl(cleanedUrl);
    await onSaveSettings(updated);

    if (!cleanedUrl) {
      setPingResult({ ok: false, message: 'Saved in local mode (no n8n URL).' });
      onConnectionStatusChange(false);
      return;
    }

    setPinging(true);
    const res = await pingN8nBackend(cleanedUrl);
    setPinging(false);
    setPingResult({ ok: res.ok, message: res.message });
    onConnectionStatusChange(res.ok);
  }

  async function handleRegisterPush() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const res = await registerForPushNotificationsAsync();
    setPushStatus(res.statusMessage);
    if (res.token) {
      await onSaveSettings({ ...settings, expoPushToken: res.token });
    }
  }

  async function handleTestPush() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await sendLocalNotificationAsync(
      'SnapLedger Approved',
      'EXP-4107 (Wildflour BGC · ₱6,280.00) synced to Finance.'
    );
  }

  function handleConfirmReset() {
    Alert.alert(
      'Reset Demo Ledger?',
      'Restores the 4 sample receipts without clearing your n8n URL.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            onResetDemo();
          },
        },
      ]
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.sheet}>
        <View style={styles.topBar}>
          <Text style={styles.title}>Settings</Text>
          <Pressable onPress={onClose} style={styles.doneBtn}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Automation Bridge */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>N8N AUTOMATION BRIDGE</Text>
            <View style={styles.group}>
              <View style={styles.rowBlock}>
                <Text style={styles.rowLabel}>Webhook Base URL</Text>
                <TextInput
                  value={n8nUrl}
                  onChangeText={setN8nUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="https://your-tunnel.trycloudflare.com"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.urlInput}
                />
              </View>

              <View style={styles.endpointList}>
                <Text style={styles.endpoint}>POST /webhook/snapledger-scan</Text>
                <Text style={styles.endpoint}>POST /webhook/snapledger-decision</Text>
                <Text style={styles.endpoint}>GET  /webhook/snapledger-expenses</Text>
              </View>

              {pingResult ? (
                <View
                  style={[
                    styles.pingStrip,
                    pingResult.ok ? styles.pingOk : styles.pingWarn,
                  ]}
                >
                  <Text
                    style={[
                      styles.pingText,
                      { color: pingResult.ok ? COLORS.emerald : COLORS.amber },
                    ]}
                  >
                    {pingResult.message}
                  </Text>
                </View>
              ) : null}

              <Pressable
                disabled={pinging}
                onPress={handleSaveAndPing}
                style={[styles.primaryBtn, pinging && { opacity: 0.65 }]}
              >
                <Text style={styles.primaryBtnText}>
                  {pinging ? 'Testing connection…' : 'Save & Test Connection'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Profile & Policy */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>PROFILE & SPEND POLICY</Text>
            <View style={styles.group}>
              <View style={styles.inlineRow}>
                <Text style={styles.inlineLabel}>Name</Text>
                <TextInput
                  value={employeeName}
                  onChangeText={setEmployeeName}
                  style={styles.inlineInput}
                />
              </View>
              <View style={styles.inlineRow}>
                <Text style={styles.inlineLabel}>Email</Text>
                <TextInput
                  value={employeeEmail}
                  onChangeText={setEmployeeEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.inlineInput}
                />
              </View>
              <View style={styles.inlineRow}>
                <Text style={styles.inlineLabel}>Auto-approve cap</Text>
                <TextInput
                  value={capText}
                  onChangeText={setCapText}
                  keyboardType="numeric"
                  style={[styles.inlineInput, { fontFamily: MONO_FONT }]}
                />
              </View>
              <View style={[styles.inlineRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.inlineLabel}>Currency</Text>
                <View style={styles.currSwitch}>
                  {(['PHP', 'USD'] as CurrencyCode[]).map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setCurrency(c)}
                      style={[styles.currPill, currency === c && styles.currPillActive]}
                    >
                      <Text style={[styles.currText, currency === c && styles.currTextActive]}>
                        {c}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          </View>

          {/* Push Notifications */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
            <View style={styles.group}>
              <View style={styles.rowBlock}>
                <Text style={styles.rowLabel}>Expo Push Token</Text>
                <Text selectable style={styles.tokenText}>
                  {settings.expoPushToken ?? 'Unavailable inside Expo Go sandbox (local alerts active)'}
                </Text>
                {pushStatus ? <Text style={styles.pushNote}>{pushStatus}</Text> : null}
              </View>
              <View style={styles.dualRow}>
                <Pressable onPress={handleRegisterPush} style={styles.ghostBtn}>
                  <Text style={styles.ghostBtnText}>Refresh Token</Text>
                </Pressable>
                <Pressable onPress={handleTestPush} style={styles.ghostBtn}>
                  <Text style={styles.ghostBtnText}>Test Alert</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {Platform.OS === 'web' ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>NATIVE ANDROID BUILD</Text>
              <View style={styles.group}>
                <Text style={styles.pushNote}>
                  Install the standalone Android APK built with Expo EAS (camera, haptics, and native notifications).
                </Text>
                <Pressable
                  onPress={() =>
                    Linking.openURL(
                      process.env.EXPO_PUBLIC_ANDROID_APK_URL ??
                        'https://expo.dev/accounts/st0icc/projects/snapledger-mobile/builds/c7f080d8-0dcd-4a9e-acc9-3fd5dbb24167'
                    )
                  }
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Download Android APK</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <Pressable onPress={handleConfirmReset} style={styles.resetRow}>
            <Feather name="rotate-ccw" size={14} color={COLORS.inkMuted} />
            <Text style={styles.resetText}>Reset local demo receipts</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  doneBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  doneText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  content: {
    padding: SPACING.xl,
    gap: 22,
    paddingBottom: 48,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkFaint,
    paddingHorizontal: 4,
  },
  group: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 12,
  },
  rowBlock: {
    gap: 6,
  },
  rowLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  urlInput: {
    fontFamily: CODE_FONT,
    fontSize: 12,
    color: COLORS.ink,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  endpointList: {
    gap: 3,
    paddingHorizontal: 2,
  },
  endpoint: {
    fontFamily: CODE_FONT,
    fontSize: 10.5,
    color: COLORS.inkFaint,
  },
  pingStrip: {
    borderLeftWidth: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.xs,
  },
  pingOk: {
    borderLeftColor: COLORS.emeraldBright,
    backgroundColor: COLORS.emeraldBg,
  },
  pingWarn: {
    borderLeftColor: COLORS.amber,
    backgroundColor: COLORS.amberBg,
  },
  pingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.obsidian,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 10,
  },
  inlineLabel: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  inlineInput: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    padding: 0,
  },
  currSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 2,
  },
  currPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  currPillActive: {
    backgroundColor: COLORS.obsidian,
  },
  currText: {
    fontFamily: CODE_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  currTextActive: {
    color: COLORS.onObsidian,
  },
  tokenText: {
    fontFamily: CODE_FONT,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  pushNote: {
    fontSize: 11,
    color: COLORS.inkSecondary,
  },
  dualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ghostBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  ghostBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  resetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
});
