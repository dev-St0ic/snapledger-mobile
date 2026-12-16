import {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  ExtractedReceiptDraft,
  LineItem,
} from '../types/expense';

export const RUNTIME_CONFIG_URL =
  process.env.EXPO_PUBLIC_RUNTIME_CONFIG_URL ??
  'https://frontdesk-ai-woad.vercel.app/api/runtime-n8n';

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function fetchActiveN8nBaseUrl(): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      RUNTIME_CONFIG_URL,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      6000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; n8nBaseUrl?: string | null };
    if (json?.ok && typeof json.n8nBaseUrl === 'string' && json.n8nBaseUrl.trim()) {
      return normalizeBaseUrl(json.n8nBaseUrl);
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 25000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function pingN8nBackend(baseUrl: string): Promise<{
  ok: boolean;
  latencyMs: number;
  statusCode?: number;
  message: string;
}> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) {
    return { ok: false, latencyMs: 0, message: 'Enter your n8n HTTPS URL first.' };
  }

  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${normalized}/webhook/snapledger-expenses`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      8000
    );
    const latencyMs = Date.now() - startedAt;
    if (res.ok) {
      return {
        ok: true,
        latencyMs,
        statusCode: res.status,
        message: `Connected to n8n (${latencyMs}ms)`,
      };
    }
    return {
      ok: false,
      latencyMs,
      statusCode: res.status,
      message: `n8n responded with HTTP ${res.status}. Make sure workflow 05b is published.`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request timed out (8s). Check your Cloudflare Tunnel.'
        : err instanceof Error
          ? err.message
          : 'Network error reaching n8n.';
    return { ok: false, latencyMs, message: msg };
  }
}

export interface ScanReceiptPayload {
  baseUrl: string;
  imageBase64: string;
  mimeType: string;
  employeeName: string;
  employeeEmail: string;
  currency: CurrencyCode;
  autoApproveLimit: number;
  expoPushToken: string | null;
}

const VALID_CATEGORIES: ExpenseCategory[] = [
  'Meals & Client Dining',
  'Transport & Grab',
  'Office & Supplies',
  'Software & Cloud',
  'Travel & Lodging',
  'Hardware & Field',
];

function coerceCategory(raw: unknown): ExpenseCategory {
  if (typeof raw === 'string') {
    const exact = VALID_CATEGORIES.find(
      (c) => c.toLowerCase() === raw.trim().toLowerCase()
    );
    if (exact) return exact;
    const lower = raw.toLowerCase();
    if (lower.includes('meal') || lower.includes('food') || lower.includes('din') || lower.includes('coffee')) {
      return 'Meals & Client Dining';
    }
    if (lower.includes('grab') || lower.includes('trans') || lower.includes('fuel') || lower.includes('taxi')) {
      return 'Transport & Grab';
    }
    if (lower.includes('soft') || lower.includes('cloud') || lower.includes('saas')) {
      return 'Software & Cloud';
    }
    if (lower.includes('hotel') || lower.includes('travel') || lower.includes('flight')) {
      return 'Travel & Lodging';
    }
    if (lower.includes('hard') || lower.includes('tool') || lower.includes('equip')) {
      return 'Hardware & Field';
    }
  }
  return 'Office & Supplies';
}

function coerceLineItems(raw: unknown): LineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      return {
        description: String(obj.description ?? obj.name ?? 'Receipt Item'),
        quantity: Number(obj.quantity ?? 1) || 1,
        amount: Number(obj.amount ?? obj.price ?? 0) || 0,
      };
    })
    .filter((item): item is LineItem => item !== null);
}

export async function scanReceiptWithN8n(
  payload: ScanReceiptPayload
): Promise<ExtractedReceiptDraft> {
  const normalized = normalizeBaseUrl(payload.baseUrl);
  if (!normalized) {
    throw new Error('NO_N8N_URL');
  }

  const startedAt = Date.now();
  const res = await fetchWithTimeout(
    `${normalized}/webhook/snapledger-scan`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        imageBase64: payload.imageBase64,
        mimeType: payload.mimeType,
        employeeName: payload.employeeName,
        employeeEmail: payload.employeeEmail,
        currency: payload.currency,
        autoApproveLimit: payload.autoApproveLimit,
        expoPushToken: payload.expoPushToken,
      }),
    },
    35000
  );

  const latencyMs = Date.now() - startedAt;

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`n8n OCR failed (HTTP ${res.status}): ${errText.slice(0, 140)}`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  const data = (json.expense ?? json.data ?? json) as Record<string, unknown>;

  const total = Number(data.total ?? 0) || 0;
  const vat = Number(data.vat ?? 0) || 0;
  const subtotal = Number(data.subtotal ?? Math.max(0, total - vat)) || 0;
  const statusRaw = String(data.status ?? data.recommendedStatus ?? '').toLowerCase();
  const recommendedStatus: ExpenseStatus =
    statusRaw === 'approved'
      ? 'approved'
      : statusRaw === 'rejected'
        ? 'rejected'
        : total > payload.autoApproveLimit || Boolean(data.policyFlag ?? data.policy_flag)
          ? 'pending_approval'
          : 'approved';

  return {
    merchant: String(data.merchant ?? 'Unknown Merchant'),
    category: coerceCategory(data.category),
    expenseDate: String(
      data.expenseDate ?? data.expense_date ?? new Date().toISOString().slice(0, 10)
    ).slice(0, 10),
    currency: (String(data.currency ?? payload.currency).toUpperCase() === 'USD'
      ? 'USD'
      : 'PHP') as CurrencyCode,
    subtotal,
    vat,
    total,
    aiConfidence: Number(data.aiConfidence ?? data.ai_confidence ?? 0.92) || 0.92,
    policyFlag: (data.policyFlag ?? data.policy_flag ?? null) as string | null,
    aiNotes: String(data.aiNotes ?? data.ai_notes ?? 'Extracted via n8n + Gemini Vision.'),
    lineItems: coerceLineItems(data.lineItems ?? data.line_items),
    receiptHash: String(data.receiptHash ?? data.receipt_hash ?? `n8n_${Date.now()}`),
    recommendedStatus,
    source: 'n8n_live',
    n8nLatencyMs: latencyMs,
    persistedExpenseCode:
      typeof (data.expenseCode ?? data.expense_code) === 'string'
        ? String(data.expenseCode ?? data.expense_code)
        : undefined,
  };
}

export interface ApprovalDecisionPayload {
  baseUrl: string;
  expenseCode: string;
  merchant: string;
  total: number;
  currency: CurrencyCode;
  decision: 'approved' | 'rejected';
  reviewerNote: string;
  employeeName: string;
  employeeEmail: string;
  expoPushToken: string | null;
}

export async function sendApprovalDecisionToN8n(
  payload: ApprovalDecisionPayload
): Promise<{ synced: boolean; latencyMs: number; message: string }> {
  const normalized = normalizeBaseUrl(payload.baseUrl);
  if (!normalized) {
    return { synced: false, latencyMs: 0, message: 'Updated locally (demo mode).' };
  }

  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${normalized}/webhook/snapledger-decision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          expenseCode: payload.expenseCode,
          merchant: payload.merchant,
          total: payload.total,
          currency: payload.currency,
          decision: payload.decision,
          reviewerNote: payload.reviewerNote,
          employeeName: payload.employeeName,
          employeeEmail: payload.employeeEmail,
          expoPushToken: payload.expoPushToken,
        }),
      },
      15000
    );
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return {
        synced: false,
        latencyMs,
        message: `Updated locally; n8n returned HTTP ${res.status}.`,
      };
    }
    return {
      synced: true,
      latencyMs,
      message: `Synced to n8n + Postgres + Push (${latencyMs}ms).`,
    };
  } catch {
    return {
      synced: false,
      latencyMs: Date.now() - startedAt,
      message: 'Updated locally (n8n unreachable).',
    };
  }
}

export async function fetchExpensesFromN8n(baseUrl: string): Promise<Expense[] | null> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) return null;

  try {
    const res = await fetchWithTimeout(
      `${normalized}/webhook/snapledger-expenses`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      10000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    const list = Array.isArray(json)
      ? json
      : Array.isArray((json as Record<string, unknown>)?.expenses)
        ? ((json as Record<string, unknown>).expenses as unknown[])
        : null;
    if (!list) return null;

    return list
      .filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const r = item as Record<string, unknown>;
        return Boolean(r.expense_code || r.expenseCode || r.merchant);
      })
      .map((item, idx) => {
      const r = item as Record<string, unknown>;
      const rawStatus = String(r.status ?? 'pending_approval').toLowerCase();
      const status: ExpenseStatus =
        rawStatus === 'approved'
          ? 'approved'
          : rawStatus === 'rejected'
            ? 'rejected'
            : 'pending_approval';

      return {
        id: String(r.id ?? r.expense_code ?? `n8n-${idx}`),
        expenseCode: String(r.expense_code ?? r.expenseCode ?? `EXP-${idx + 1000}`),
        merchant: String(r.merchant ?? 'Merchant'),
        category: coerceCategory(r.category),
        expenseDate: String(r.expense_date ?? r.expenseDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
        currency: (String(r.currency ?? 'PHP').toUpperCase() === 'USD' ? 'USD' : 'PHP') as CurrencyCode,
        subtotal: Number(r.subtotal ?? 0) || 0,
        vat: Number(r.vat ?? 0) || 0,
        total: Number(r.total ?? 0) || 0,
        status,
        employeeName: String(r.employee_name ?? r.employeeName ?? 'Team Member'),
        employeeEmail: String(r.employee_email ?? r.employeeEmail ?? ''),
        receiptHash: r.receipt_hash ? String(r.receipt_hash) : undefined,
        aiConfidence: Number(r.ai_confidence ?? r.aiConfidence ?? 0.95) || 0.95,
        policyFlag: (r.policy_flag ?? r.policyFlag ?? null) as string | null,
        aiNotes: (r.ai_notes ?? r.aiNotes ?? null) as string | null,
        reviewerNote: (r.reviewer_note ?? r.reviewerNote ?? null) as string | null,
        source: 'n8n_live',
        lineItems: coerceLineItems(r.line_items ?? r.lineItems),
        createdAt: String(r.created_at ?? r.createdAt ?? new Date().toISOString()),
        updatedAt: String(r.updated_at ?? r.updatedAt ?? new Date().toISOString()),
      };
    });
  } catch {
    return null;
  }
}
