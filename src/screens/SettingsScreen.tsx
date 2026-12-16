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
import { fetchActiveN8nBaseUrl, pingN8nBackend } from '../services/n8nClient';
import {
  registerForPushNotificationsAsync,
  sendLocalNotificationAsync,
} from '../services/notifications';
import { COLORS, CODE_FONT, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { AppSettings, CurrencyCode } from '../types/expense';

interface SettingsModalProps {
  visible: boolean;
  settings: AppSettings;
  n8nConnected: boolean;
  onClose: () => void;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onConnectionStatusChange: (connected: boolean) => void;
  onSyncRemote: (baseUrl: string) => Promise<void>;
}

export function SettingsScreen({
  visible,
  settings,
  n8nConnected,
  onClose,
  onSaveSettings,
  onResetDemo,
  onConnectionStatusChange,
  onSyncRemote,
}: SettingsModalProps) {
  const [employeeName, setEmployeeName] = useState(settings.employeeName);
  const [employeeEmail, setEmployeeEmail] = useState(settings.employeeEmail);
  const [capText, setCapText] = useState(String(settings.autoApproveLimit));
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);

  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pushStatus, setPushStatus] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setEmployeeName(settings.employeeName);
      setEmployeeEmail(settings.employeeEmail);
      setCapText(String(settings.autoApproveLimit));
      setCurrency(settings.currency);
      setStatusMessage(null);
    }
  }, [visible, settings]);

  async function handleSaveProfile() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const parsedCap = Math.max(0, parseFloat(capText) || 5000);
    const updated: AppSettings = {
      ...settings,
      employeeName: employeeName.trim() || 'Jerald Reyes',
      employeeEmail: employeeEmail.trim() || 'jeraldgreyes.dev@gmail.com',
      autoApproveLimit: parsedCap,
      currency,
    };
    await onSaveSettings(updated);
    setStatusMessage({ ok: true, text: 'Profile and spend policy saved.' });
  }

  async function handleReconnect() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setChecking(true);
    setStatusMessage(null);

    try {
      const latestUrl = (await fetchActiveN8nBaseUrl()) || settings.n8nBaseUrl;
      if (!latestUrl) {
        onConnectionStatusChange(false);
        setStatusMessage({
          ok: false,
          text: 'Automation service is currently offline — local demo mode active.',
        });
        return;
      }

      const ping = await pingN8nBackend(latestUrl);
      if (ping.ok) {
        await onSaveSettings({ ...settings, n8nBaseUrl: latestUrl });
        await onSyncRemote(latestUrl);
        onConnectionStatusChange(true);
        setStatusMessage({
          ok: true,
          text: `Connected to live OCR & approval engine (${ping.latencyMs}ms).`,
        });
      } else {
        onConnectionStatusChange(false);
        setStatusMessage({
          ok: false,
          text: 'Automation host is currently on standby — local demo mode active.',
        });
      }
    } finally {
      setChecking(false);
    }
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
      'Restores the 4 sample receipts.',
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
      <View style={styles.modalBackdrop}>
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
          {/* Automation Cloud Status (No Raw Tunnel URL Exposed) */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>AUTOMATION ENGINE</Text>
            <View style={styles.group}>
              <View style={styles.statusRow}>
                <View style={styles.statusLeft}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: n8nConnected
                          ? COLORS.emeraldBright
                          : COLORS.amber,
                      },
                    ]}
                  />
                  <View>
                    <Text style={styles.statusTitle}>
                      {n8nConnected ? 'Live Cloud Sync Active' : 'Standby · Demo Mode'}
                    </Text>
                    <Text style={styles.statusSub}>
                      {n8nConnected
                        ? 'Gemini Vision OCR, Postgres & Gmail connected'
                        : 'Auto-connects silently when your n8n host is online'}
                    </Text>
                  </View>
                </View>
              </View>

              {statusMessage ? (
                <View
                  style={[
                    styles.pingStrip,
                    statusMessage.ok ? styles.pingOk : styles.pingWarn,
                  ]}
                >
                  <Text
                    style={[
                      styles.pingText,
                      { color: statusMessage.ok ? COLORS.emerald : COLORS.amber },
                    ]}
                  >
                    {statusMessage.text}
                  </Text>
                </View>
              ) : null}

              <Pressable
                disabled={checking}
                onPress={handleReconnect}
                style={[styles.primaryBtn, checking && { opacity: 0.65 }]}
              >
                <Text style={styles.primaryBtnText}>
                  {checking ? 'Checking connection…' : 'Sync & Reconnect'}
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

              <Pressable onPress={handleSaveProfile} style={styles.ghostBtnFull}>
                <Text style={styles.ghostBtnText}>Save Profile & Policy</Text>
              </Pressable>
            </View>
          </View>

          {/* Push Notifications */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
            <View style={styles.group}>
              <View style={styles.rowBlock}>
                <Text style={styles.rowLabel}>Device Alert Status</Text>
                <Text selectable style={styles.tokenText}>
                  {settings.expoPushToken
                    ? 'Push token registered'
                    : 'Local mobile notifications active'}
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
                        'https://expo.dev/accounts/st0icc/projects/snapledger-mobile/builds/9d56ffe9-b6c1-4745-b69f-c21d507fd939'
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#E8E6DF' : COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Platform.OS === 'web' ? 16 : 0,
    paddingHorizontal: Platform.OS === 'web' ? 12 : 0,
  },
  sheet: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 404 : undefined,
    maxHeight: Platform.OS === 'web' ? 820 : undefined,
    borderRadius: Platform.OS === 'web' ? 28 : 0,
    overflow: 'hidden',
    borderWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: COLORS.borderStrong,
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
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  statusSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 1,
  },
  rowBlock: {
    gap: 4,
  },
  rowLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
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
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  pushNote: {
    fontSize: 12,
    lineHeight: 17,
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
  ghostBtnFull: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    marginTop: 4,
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
