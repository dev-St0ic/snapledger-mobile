import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EXPENSE_CATEGORIES, SAMPLE_RECEIPT_PRESETS } from '../data/samples';
import { fetchActiveN8nBaseUrl, scanReceiptWithN8n } from '../services/n8nClient';
import { COLORS, CODE_FONT, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import {
  AppSettings,
  Expense,
  ExpenseCategory,
  ExtractedReceiptDraft,
  SampleReceiptPreset,
} from '../types/expense';
import { formatMoney, generateExpenseCode } from '../utils/format';

interface ScanScreenProps {
  settings: AppSettings;
  n8nConnected: boolean;
  existingExpenses: Expense[];
  onExpenseCreated: (expense: Expense) => void;
  onGoToSettings: () => void;
}

export function ScanScreen({
  settings,
  n8nConnected,
  existingExpenses,
  onExpenseCreated,
  onGoToSettings,
}: ScanScreenProps) {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractStep, setExtractStep] = useState('');
  const [draft, setDraft] = useState<ExtractedReceiptDraft | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [merchant, setMerchant] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Meals & Client Dining');
  const [subtotalText, setSubtotalText] = useState('');
  const [vatText, setVatText] = useState('');
  const [totalText, setTotalText] = useState('');

  function hydrateForm(nextDraft: ExtractedReceiptDraft) {
    setDraft(nextDraft);
    setMerchant(nextDraft.merchant);
    setExpenseDate(nextDraft.expenseDate);
    setCategory(nextDraft.category);
    setSubtotalText(nextDraft.subtotal.toFixed(2));
    setVatText(nextDraft.vat.toFixed(2));
    setTotalText(nextDraft.total.toFixed(2));
  }

  function resetScan() {
    setImageUri(null);
    setDraft(null);
    setErrorBanner(null);
    setExtractStep('');
  }

  async function processImageAsset(uri: string) {
    setImageUri(uri);
    setErrorBanner(null);
    setExtracting(true);
    setExtractStep('Optimizing image…');

    try {
      const compressed = await manipulateAsync(
        uri,
        [{ resize: { width: 1024 } }],
        { compress: 0.72, format: SaveFormat.JPEG, base64: true }
      );

      if (!compressed.base64) {
        throw new Error('Unable to encode captured photo.');
      }

      const activeBaseUrl =
        (await fetchActiveN8nBaseUrl()) || settings.n8nBaseUrl.trim();

      if (!activeBaseUrl) {
        setExtractStep('');
        setExtracting(false);
        const today = new Date().toISOString().slice(0, 10);
        hydrateForm({
          merchant: '',
          category: 'Meals & Client Dining',
          expenseDate: today,
          currency: settings.currency,
          subtotal: 0,
          vat: 0,
          total: 0,
          aiConfidence: 1,
          policyFlag: null,
          aiNotes: 'Receipt saved locally while automation service is on standby.',
          lineItems: [],
          receiptHash: `local_${Date.now()}`,
          recommendedStatus: 'approved',
          source: 'demo_local',
        });
        setErrorBanner('Live OCR service is currently on standby — enter details manually or use a preset.');
        return;
      }

      setExtractStep('Reading line items & checking policy…');
      const extracted = await scanReceiptWithN8n({
        baseUrl: activeBaseUrl,
        imageBase64: compressed.base64,
        mimeType: 'image/jpeg',
        employeeName: settings.employeeName,
        employeeEmail: settings.employeeEmail,
        currency: settings.currency,
        autoApproveLimit: settings.autoApproveLimit,
        expoPushToken: settings.expoPushToken,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      hydrateForm(extracted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Extraction failed.';
      setErrorBanner(msg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setExtracting(false);
      setExtractStep('');
    }
  }

  async function handleTakePhoto() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Camera Access Required',
        'Enable camera access in system settings to scan paper receipts.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      await processImageAsset(result.assets[0].uri);
    }
  }

  async function handlePickGallery() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Photo Library Access Required',
        'Enable photo library access to upload receipt screenshots.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      await processImageAsset(result.assets[0].uri);
    }
  }

  async function handleRunSample(preset: SampleReceiptPreset) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setImageUri(null);
    setErrorBanner(null);
    setExtracting(true);
    setExtractStep('Parsing receipt & running policy check…');

    await new Promise((resolve) => setTimeout(resolve, 550));

    const duplicate = existingExpenses.some(
      (e) => e.receiptHash && e.receiptHash === preset.draft.receiptHash
    );
    const overLimit = preset.draft.total > settings.autoApproveLimit;

    const policyFlag = duplicate
      ? 'Possible duplicate receipt already logged'
      : preset.draft.policyFlag ??
        (overLimit
          ? `Exceeds ${formatMoney(settings.autoApproveLimit, settings.currency)} cap`
          : null);

    hydrateForm({
      ...preset.draft,
      currency: settings.currency,
      policyFlag,
      recommendedStatus: policyFlag ? 'pending_approval' : 'approved',
      source: 'demo_local',
      n8nLatencyMs: 540,
    });

    setExtracting(false);
    setExtractStep('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  function handleConfirmSubmit() {
    const parsedTotal = parseFloat(totalText);
    if (!merchant.trim() || !Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      Alert.alert('Missing Details', 'Enter a merchant name and total amount.');
      return;
    }

    const parsedVat = parseFloat(vatText) || 0;
    const parsedSubtotal = parseFloat(subtotalText) || Math.max(0, parsedTotal - parsedVat);
    const overCap = parsedTotal > settings.autoApproveLimit;
    const finalFlag =
      draft?.policyFlag ??
      (overCap ? `Exceeds ${formatMoney(settings.autoApproveLimit, settings.currency)} cap` : null);

    const status = finalFlag ? 'pending_approval' : 'approved';
    const now = new Date().toISOString();

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      expenseCode: draft?.persistedExpenseCode ?? generateExpenseCode(),
      merchant: merchant.trim(),
      category,
      expenseDate: expenseDate.trim() || now.slice(0, 10),
      currency: draft?.currency ?? settings.currency,
      subtotal: parsedSubtotal,
      vat: parsedVat,
      total: parsedTotal,
      status,
      employeeName: settings.employeeName,
      employeeEmail: settings.employeeEmail,
      receiptUri: imageUri ?? undefined,
      receiptHash: draft?.receiptHash ?? `hash_${Date.now()}`,
      aiConfidence: draft?.aiConfidence ?? 0.96,
      policyFlag: finalFlag,
      aiNotes:
        draft?.aiNotes ??
        (status === 'approved'
          ? 'Auto-approved under company spend cap.'
          : 'Routed to manager review queue.'),
      source: draft?.source ?? 'demo_local',
      lineItems: draft?.lineItems ?? [],
      createdAt: now,
      updatedAt: now,
    };

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onExpenseCreated(newExpense);
    resetScan();
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.canvas }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Minimal Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Scan receipt</Text>
          <Pressable onPress={onGoToSettings} style={styles.bridgePill}>
            <View
              style={[
                styles.bridgeDot,
                { backgroundColor: n8nConnected ? COLORS.emeraldBright : COLORS.amber },
              ]}
            />
            <Text style={styles.bridgeText}>
              {n8nConnected ? 'Live OCR' : 'Connect n8n'}
            </Text>
          </Pressable>
        </View>

        {/* Precision Dark Viewfinder */}
        {!draft && !extracting ? (
          <>
            <View style={styles.viewfinder}>
              {/* Subtle Corner Reticles */}
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              <View style={styles.vfCenter}>
                <Feather name="file-text" size={26} color={COLORS.inkOnDarkMuted} />
                <Text style={styles.vfHeading}>Paper receipt or e-receipt</Text>
                <Text style={styles.vfSub}>
                  Auto-reads merchant, 12% VAT & policy flags
                </Text>
              </View>

              <View style={styles.vfActions}>
                <Pressable
                  onPress={handleTakePhoto}
                  style={({ pressed }) => [styles.shutterBtn, pressed && { opacity: 0.88 }]}
                >
                  <Feather name="camera" size={16} color={COLORS.obsidian} />
                  <Text style={styles.shutterBtnText}>Take Photo</Text>
                </Pressable>
                <Pressable
                  onPress={handlePickGallery}
                  style={({ pressed }) => [styles.galleryBtn, pressed && { opacity: 0.8 }]}
                >
                  <Feather name="image" size={15} color={COLORS.inkOnDark} />
                  <Text style={styles.galleryBtnText}>Library</Text>
                </Pressable>
              </View>
            </View>

            {/* Quiet Horizontal Sample Strip */}
            <View style={styles.presetBlock}>
              <Text style={styles.presetHeading}>TEST PRESETS</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presetRow}
              >
                {SAMPLE_RECEIPT_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => handleRunSample(preset)}
                    style={({ pressed }) => [
                      styles.presetChip,
                      pressed && { backgroundColor: COLORS.surfaceMuted },
                    ]}
                  >
                    <Text style={styles.presetChipTitle}>{preset.label}</Text>
                    <Text style={styles.presetChipMeta}>{preset.badge}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}

        {/* Analyzing State */}
        {extracting ? (
          <View style={styles.loadingCard}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.loadingThumb} resizeMode="cover" />
            ) : null}
            <ActivityIndicator size="small" color={COLORS.ink} />
            <Text style={styles.loadingTitle}>Extracting receipt</Text>
            <Text style={styles.loadingStep}>{extractStep}</Text>
          </View>
        ) : null}

        {/* Info / Error Strip */}
        {errorBanner ? (
          <View style={styles.calloutAmber}>
            <Text style={styles.calloutAmberText}>{errorBanner}</Text>
          </View>
        ) : null}

        {/* Editorial Paper Receipt Review Card */}
        {draft && !extracting ? (
          <View style={styles.receiptSheet}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.receiptThumb} resizeMode="cover" />
            ) : null}

            {/* Top Verification Strip */}
            <View style={styles.receiptMetaRow}>
              <Text style={styles.receiptMetaLeft}>
                {draft.source === 'n8n_live'
                  ? `OCR VERIFIED · ${Math.round(draft.aiConfidence * 100)}%`
                  : draft.total > 0
                    ? `PRESET · ${Math.round(draft.aiConfidence * 100)}%`
                    : 'MANUAL ENTRY'}
              </Text>
              {draft.n8nLatencyMs ? (
                <Text style={styles.receiptMetaRight}>{draft.n8nLatencyMs}ms</Text>
              ) : null}
            </View>

            {/* Giant Editable Total + Merchant */}
            <View style={styles.receiptHero}>
              <TextInput
                value={merchant}
                onChangeText={setMerchant}
                placeholder="Merchant name"
                placeholderTextColor={COLORS.inkFaint}
                style={styles.merchantInput}
              />
              <View style={styles.totalRow}>
                <Text style={styles.currencyPrefix}>
                  {draft.currency === 'USD' ? '$' : '₱'}
                </Text>
                <TextInput
                  value={totalText}
                  onChangeText={setTotalText}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.totalHeroInput}
                />
              </View>
            </View>

            {/* Policy Strip (Left-Border Accent) */}
            {draft.policyFlag ? (
              <View style={styles.calloutAmber}>
                <Text style={styles.calloutAmberTitle}>Routed for manager review</Text>
                <Text style={styles.calloutAmberText}>{draft.policyFlag}</Text>
              </View>
            ) : (
              <View style={styles.calloutEmerald}>
                <Text style={styles.calloutEmeraldText}>
                  Within policy — auto-approves on submit
                </Text>
              </View>
            )}

            {/* Hairline Key-Value Fields */}
            <View style={styles.kvGroup}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Date</Text>
                <TextInput
                  value={expenseDate}
                  onChangeText={setExpenseDate}
                  style={styles.kvInput}
                  placeholder="YYYY-MM-DD"
                />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Subtotal</Text>
                <TextInput
                  value={subtotalText}
                  onChangeText={setSubtotalText}
                  keyboardType="decimal-pad"
                  style={styles.kvInput}
                />
              </View>
              <View style={[styles.kvRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.kvLabel}>VAT / Tax</Text>
                <TextInput
                  value={vatText}
                  onChangeText={setVatText}
                  keyboardType="decimal-pad"
                  style={styles.kvInput}
                />
              </View>
            </View>

            {/* Compact Category Selector */}
            <View style={styles.catSection}>
              <Text style={styles.microLabel}>CATEGORY</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catScroll}
              >
                {EXPENSE_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[styles.catChip, active && styles.catChipActive]}
                    >
                      <Text style={[styles.catText, active && styles.catTextActive]}>
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Line Items */}
            {draft.lineItems.length > 0 ? (
              <View style={styles.itemsBlock}>
                <Text style={styles.microLabel}>
                  ITEMS ({draft.lineItems.length})
                </Text>
                {draft.lineItems.map((li, idx) => (
                  <View key={`${li.description}-${idx}`} style={styles.itemLine}>
                    <Text style={styles.itemDesc} numberOfLines={1}>
                      {li.quantity}× {li.description}
                    </Text>
                    <Text style={styles.itemAmt}>
                      {formatMoney(li.amount, draft.currency)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Actions */}
            <View style={styles.actionRow}>
              <Pressable onPress={resetScan} style={styles.retakeBtn}>
                <Text style={styles.retakeText}>Retake</Text>
              </Pressable>
              <Pressable onPress={handleConfirmSubmit} style={styles.submitBtn}>
                <Text style={styles.submitText}>Submit expense</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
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
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  bridgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bridgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bridgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  viewfinder: {
    backgroundColor: COLORS.surfaceDark,
    borderRadius: RADIUS.xl,
    padding: 24,
    minHeight: 310,
    justifyContent: 'space-between',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  cornerTL: {
    top: 18,
    left: 18,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 4,
  },
  cornerTR: {
    top: 18,
    right: 18,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 4,
  },
  cornerBL: {
    bottom: 84,
    left: 18,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 4,
  },
  cornerBR: {
    bottom: 84,
    right: 18,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 4,
  },
  vfCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  vfHeading: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.inkOnDark,
    letterSpacing: -0.2,
    marginTop: 4,
  },
  vfSub: {
    fontSize: 12,
    color: COLORS.inkOnDarkMuted,
    textAlign: 'center',
  },
  vfActions: {
    flexDirection: 'row',
    gap: 10,
  },
  shutterBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  shutterBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.obsidian,
  },
  galleryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceDarkElevated,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  galleryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkOnDark,
  },
  presetBlock: {
    gap: 10,
  },
  presetHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.inkFaint,
  },
  presetRow: {
    gap: 10,
  },
  presetChip: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 3,
    minWidth: 165,
  },
  presetChipTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  presetChipMeta: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  loadingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  loadingThumb: {
    width: 110,
    height: 136,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 4,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  loadingStep: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  calloutAmber: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.amber,
    backgroundColor: COLORS.amberBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.xs,
    gap: 2,
  },
  calloutAmberTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  calloutAmberText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  calloutEmerald: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.emeraldBright,
    backgroundColor: COLORS.emeraldBg,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.xs,
  },
  calloutEmeraldText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.emerald,
  },
  receiptSheet: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    gap: 16,
  },
  receiptThumb: {
    width: '100%',
    height: 150,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
  },
  receiptMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  receiptMetaLeft: {
    fontFamily: CODE_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.inkMuted,
  },
  receiptMetaRight: {
    fontFamily: CODE_FONT,
    fontSize: 10,
    color: COLORS.inkFaint,
  },
  receiptHero: {
    gap: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  merchantInput: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.4,
    padding: 0,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  currencyPrefix: {
    fontFamily: MONO_FONT,
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  totalHeroInput: {
    fontFamily: MONO_FONT,
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -1,
    padding: 0,
    flex: 1,
  },
  kvGroup: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  kvLabel: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  kvInput: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    textAlign: 'right',
    minWidth: 110,
    padding: 0,
  },
  catSection: {
    gap: 8,
  },
  microLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkFaint,
  },
  catScroll: {
    gap: 6,
  },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  catChipActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  catText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  catTextActive: {
    color: COLORS.onObsidian,
  },
  itemsBlock: {
    gap: 6,
    paddingTop: 4,
  },
  itemLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemDesc: {
    flex: 1,
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  itemAmt: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  retakeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  retakeText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  submitBtn: {
    flex: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.obsidian,
  },
  submitText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
});
