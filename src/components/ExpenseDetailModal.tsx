import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, MONO_FONT, RADIUS, SPACING } from '../theme/tokens';
import { Expense, UserRole } from '../types/expense';
import { formatMoney, formatShortDate } from '../utils/format';
import { StatusPill } from './StatusPill';

interface ExpenseDetailModalProps {
  expense: Expense | null;
  role: UserRole;
  onClose: () => void;
  onDecision?: (expense: Expense, decision: 'approved' | 'rejected', note: string) => Promise<void>;
}

export function ExpenseDetailModal({
  expense,
  role,
  onClose,
  onDecision,
}: ExpenseDetailModalProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!expense) return null;

  const canReview = role === 'manager' && expense.status === 'pending_approval' && !!onDecision;

  async function handleAction(decision: 'approved' | 'rejected') {
    if (!expense || !onDecision) return;
    setSubmitting(true);
    try {
      await onDecision(
        expense,
        decision,
        note.trim() || (decision === 'approved' ? 'Approved via SnapLedger Mobile' : 'Needs revised receipt')
      );
      setNote('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={!!expense} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.code}>{expense.expenseCode}</Text>
            <Text style={styles.headerTitle}>Receipt Details</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Feather name="x" size={18} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <StatusPill status={expense.status} />
              <Text style={styles.confidence}>
                AI OCR {Math.round(expense.aiConfidence * 100)}%
              </Text>
            </View>
            <Text style={styles.merchant}>{expense.merchant}</Text>
            <Text style={styles.totalAmount}>{formatMoney(expense.total, expense.currency)}</Text>
            <Text style={styles.metaSub}>
              {expense.category} · {formatShortDate(expense.expenseDate)} · {expense.employeeName}
            </Text>
          </View>

          {expense.policyFlag ? (
            <View style={styles.alertBox}>
              <Feather name="alert-triangle" size={16} color={COLORS.amber} />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>Policy Check Triggered</Text>
                <Text style={styles.alertBody}>{expense.policyFlag}</Text>
              </View>
            </View>
          ) : null}

          {expense.receiptUri ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>CAPTURED RECEIPT</Text>
              <Image source={{ uri: expense.receiptUri }} style={styles.receiptImage} resizeMode="cover" />
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>AMOUNT BREAKDOWN</Text>
            <View style={styles.card}>
              <View style={styles.kvRow}>
                <Text style={styles.kvKey}>Subtotal</Text>
                <Text style={styles.kvVal}>{formatMoney(expense.subtotal, expense.currency)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvKey}>VAT / Tax</Text>
                <Text style={styles.kvVal}>{formatMoney(expense.vat, expense.currency)}</Text>
              </View>
              <View style={[styles.kvRow, styles.kvRowTotal]}>
                <Text style={styles.kvKeyBold}>Total Reimbursable</Text>
                <Text style={styles.kvValBold}>{formatMoney(expense.total, expense.currency)}</Text>
              </View>
            </View>
          </View>

          {expense.lineItems.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>EXTRACTED LINE ITEMS</Text>
              <View style={styles.card}>
                {expense.lineItems.map((item, idx) => (
                  <View
                    key={`${item.description}-${idx}`}
                    style={[
                      styles.lineRow,
                      idx === expense.lineItems.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lineDesc}>{item.description}</Text>
                      <Text style={styles.lineQty}>Qty {item.quantity}</Text>
                    </View>
                    <Text style={styles.lineAmt}>{formatMoney(item.amount, expense.currency)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {expense.aiNotes ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>AI AUDIT NOTE</Text>
              <View style={styles.card}>
                <Text style={styles.noteBody}>{expense.aiNotes}</Text>
                <Text style={styles.sourceCaption}>
                  Pipeline: {expense.source === 'n8n_live' ? 'n8n + Gemini Vision (Live)' : 'Local Sample Mode'}
                </Text>
              </View>
            </View>
          ) : null}

          {expense.reviewerNote ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>MANAGER DECISION NOTE</Text>
              <View style={styles.card}>
                <Text style={styles.noteBody}>{expense.reviewerNote}</Text>
              </View>
            </View>
          ) : null}

          {canReview ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>MANAGER REVIEW</Text>
              <View style={styles.card}>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Optional reviewer note (sent in push & email)..."
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
                <View style={styles.actionRow}>
                  <Pressable
                    disabled={submitting}
                    onPress={() => handleAction('rejected')}
                    style={[styles.btnOutline, submitting && { opacity: 0.6 }]}
                  >
                    <Feather name="x" size={15} color={COLORS.crimson} />
                    <Text style={styles.btnRejectText}>Reject</Text>
                  </Pressable>
                  <Pressable
                    disabled={submitting}
                    onPress={() => handleAction('approved')}
                    style={[styles.btnPrimary, submitting && { opacity: 0.6 }]}
                  >
                    <Feather name="check" size={15} color={COLORS.onObsidian} />
                    <Text style={styles.btnPrimaryText}>
                      {submitting ? 'Syncing...' : 'Approve Expense'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#E8E6DF' : COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Platform.OS === 'web' ? 16 : 0,
    paddingHorizontal: Platform.OS === 'web' ? 12 : 0,
  },
  container: {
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  code: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: COLORS.inkMuted,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: SPACING.xl,
    gap: 18,
    paddingBottom: 40,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    gap: 6,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  confidence: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  merchant: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  totalAmount: {
    fontFamily: MONO_FONT,
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  metaSub: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amber,
  },
  alertBody: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkMuted,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 10,
  },
  receiptImage: {
    width: '100%',
    height: 240,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kvRowTotal: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
    marginTop: 2,
  },
  kvKey: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  kvVal: {
    fontSize: 13,
    fontFamily: MONO_FONT,
    color: COLORS.inkSecondary,
  },
  kvKeyBold: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  kvValBold: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    color: COLORS.ink,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  lineDesc: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.ink,
  },
  lineQty: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  lineAmt: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  noteBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
  },
  sourceCaption: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
    backgroundColor: COLORS.surfaceSubtle,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.crimsonBorder,
    backgroundColor: COLORS.crimsonBg,
  },
  btnRejectText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.crimson,
  },
  btnPrimary: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.obsidian,
  },
  btnPrimaryText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.onObsidian,
  },
});
