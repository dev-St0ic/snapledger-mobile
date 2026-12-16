export type UserRole = 'employee' | 'manager';

export type CurrencyCode = 'PHP' | 'USD';

export type ExpenseStatus = 'approved' | 'pending_approval' | 'rejected';

export type ExpenseCategory =
  | 'Meals & Client Dining'
  | 'Transport & Grab'
  | 'Office & Supplies'
  | 'Software & Cloud'
  | 'Travel & Lodging'
  | 'Hardware & Field';

export interface LineItem {
  description: string;
  quantity: number;
  amount: number;
}

export interface Expense {
  id: string;
  expenseCode: string;
  merchant: string;
  category: ExpenseCategory;
  expenseDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  subtotal: number;
  vat: number;
  total: number;
  status: ExpenseStatus;
  employeeName: string;
  employeeEmail: string;
  receiptUri?: string;
  receiptHash?: string;
  aiConfidence: number; // 0..1
  policyFlag?: string | null;
  aiNotes?: string | null;
  reviewerNote?: string | null;
  source: 'n8n_live' | 'demo_local';
  lineItems: LineItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedReceiptDraft {
  merchant: string;
  category: ExpenseCategory;
  expenseDate: string;
  currency: CurrencyCode;
  subtotal: number;
  vat: number;
  total: number;
  aiConfidence: number;
  policyFlag: string | null;
  aiNotes: string;
  lineItems: LineItem[];
  receiptHash: string;
  recommendedStatus: ExpenseStatus;
  source: 'n8n_live' | 'demo_local';
  n8nLatencyMs?: number;
  persistedExpenseCode?: string;
}

export interface AppSettings {
  n8nBaseUrl: string;
  employeeName: string;
  employeeEmail: string;
  currency: CurrencyCode;
  autoApproveLimit: number;
  expoPushToken: string | null;
}

export interface SampleReceiptPreset {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  badgeTone: 'emerald' | 'amber' | 'crimson';
  draft: Omit<ExtractedReceiptDraft, 'source' | 'n8nLatencyMs' | 'persistedExpenseCode'>;
}
