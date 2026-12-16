-- SnapLedger PostgreSQL Schema (for n8n workflows 05a & 05b)
CREATE TABLE IF NOT EXISTS n8n_expenses (
  id SERIAL PRIMARY KEY,
  expense_code VARCHAR(20) UNIQUE NOT NULL,
  merchant VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL,
  expense_date DATE NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'PHP',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  vat NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending_approval',
  employee_name VARCHAR(150) NOT NULL,
  employee_email VARCHAR(255) NOT NULL,
  expo_push_token VARCHAR(255),
  receipt_hash VARCHAR(128),
  ai_confidence NUMERIC(4, 2) DEFAULT 0.95,
  policy_flag TEXT,
  ai_notes TEXT,
  reviewer_note TEXT,
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_n8n_expenses_status ON n8n_expenses (status);
CREATE INDEX IF NOT EXISTS idx_n8n_expenses_hash ON n8n_expenses (receipt_hash);
