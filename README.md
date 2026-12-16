# SnapLedger — AI Mobile Receipt Scanner & Expense Approval App

**Live Web Demo:** [https://snapledger-mobile.vercel.app](https://snapledger-mobile.vercel.app) · **Android APK:** [Download Latest Build (Expo EAS)](https://expo.dev/accounts/st0icc/projects/snapledger-mobile/builds/9d56ffe9-b6c1-4745-b69f-c21d507fd939)

A mobile-first **React Native (Expo SDK 58 + TypeScript)** expense management app powered by **n8n**, **Google Gemini Vision**, **PostgreSQL**, and **Gmail / Expo Push Notifications**.

Employees snap a paper receipt or upload an e-receipt screenshot (Grab, GCash, restaurant BIR receipts); **n8n + Gemini Vision** extracts line items, 12% VAT breakdown, and company policy violations in ~3–7 seconds, persists the ledger in **PostgreSQL**, auto-approves compliant receipts under the spend cap, and routes flagged claims (e.g., over-limit or alcohol items) to a **Manager Approval Queue** with one-tap decisions and automated email/push alerts.

---

## Live UI & Workflow Screenshots

| Ledger Overview (Live Sync) | Precision Receipt Viewfinder | Manager Approvals Queue |
| :---: | :---: | :---: |
| ![Ledger Home](screenshots/01-ledger-home.png) | ![Scan Viewfinder](screenshots/02-scan-viewfinder.png) | ![Manager Approvals](screenshots/03-manager-approvals.png) |

### Live n8n + Gemini Vision OCR Execution (`05a`)
![n8n Receipt OCR Workflow Execution](screenshots/04-n8n-receipt-ocr-workflow.jpg)

---

## System Architecture

```mermaid
flowchart LR
    A["SnapLedger Mobile App\n(React Native · Expo · TS)"] -->|"1. Compressed JPEG (1024px) + Metadata"| B["n8n 05a Webhook\nPOST /snapledger-scan"]
    B -->|"2. Base64 -> Binary"| C["Google Gemini Vision\n(Structured JSON OCR)"]
    C -->|"3. Policy Engine\n(Spend Cap + Alcohol/Flag Check)"| D["PostgreSQL\n(n8n_expenses)"]
    D -->|"4. Parsed Receipt JSON"| A
    D -->|"5. Async Post-Webhook\nIf status == approved"| E["Gmail Auto-Approval\nConfirmation"]
    A -->|"6. Manager Approve / Decline"| F["n8n 05b Webhook\nPOST /snapledger-decision"]
    F -->|"7. Update Status & Note"| D
    F -->|"8. Decision Notification"| G["Gmail + Expo Push API"]
```

---

## Key Engineering Highlights

- **Zero Hardcoded Secrets in Mobile Bundle:** Gemini API keys, Postgres credentials, and Gmail OAuth stay strictly inside self-hosted **n8n** — never shipped inside the mobile app binary.
- **Fast Mobile Image Pipeline:** Automatically resizes and compresses captured photos (`expo-image-manipulator` → `1024px` JPEG @ `0.72` quality) before uploading over HTTPS webhooks.
- **Deterministic Policy Engine + AI Auditing:** Combines multimodal vision extraction (`98%` OCR accuracy on BIR thermal receipts with 12% VAT calculation) with deterministic JS spend-cap checks and duplicate receipt hashing.
- **Non-Blocking Post-Webhook Emailing:** Returns the parsed receipt JSON to the mobile UI immediately via `Respond to Webhook`, then asynchronously evaluates `If (status == approved) → Gmail` in the background.
- **Editorial Fintech UX (Mercury / Ramp Inspired):** Open-canvas monthly spend hierarchy, date-grouped ledger with merchant monograms, dark matte camera viewfinder, Staff/Manager role toggle for single-device demos, and offline `AsyncStorage` caching.

---

## Tech Stack

- **Mobile:** React Native `0.88`, Expo SDK `58`, TypeScript `6`, `expo-image-picker`, `expo-image-manipulator`, `expo-notifications`, `expo-haptics`, `@react-native-async-storage/async-storage`
- **Automation & AI:** Self-hosted **n8n** (`05a` & `05b` — exported in [`n8n-ai-automations`](https://github.com/dev-St0ic/n8n-ai-automations)) + **Google Gemini Vision**
- **Database & Alerts:** **PostgreSQL 16** (`sql/01_create_expenses_table.sql`), **Gmail API**, **Expo Push API**

---

## Getting Started

### 1. Database Setup
Run [`sql/01_create_expenses_table.sql`](sql/01_create_expenses_table.sql) against your PostgreSQL database to create `n8n_expenses` and its indexes.

### 2. Import n8n Workflows
Import both sanitized workflows from [`dev-St0ic/n8n-ai-automations`](https://github.com/dev-St0ic/n8n-ai-automations):
- `workflows/05a-snapledger-receipt-ocr.json` (`POST /webhook/snapledger-scan`)
- `workflows/05b-snapledger-approvals-sync.json` (`GET /webhook/snapledger-expenses` & `POST /webhook/snapledger-decision`)

### 3. Configure Environment & Run Expo
```bash
cp .env.example .env
# Set EXPO_PUBLIC_N8N_BASE_URL to your HTTPS n8n URL

npm install
npx expo start --tunnel ngrok
```
Scan the QR code in **Expo Go** on Android/iOS, or press **`w`** to open the centered mobile web preview (`http://localhost:8081`).

---

## Built By
**Jerald Reyes (`@dev-St0ic`)** — AI Automation & Full-Stack Engineer  
Other flagship projects: [FrontDesk AI (Live Voice SaaS)](https://frontdesk-ai-woad.vercel.app/) · [n8n AI Automations](https://github.com/dev-St0ic/n8n-ai-automations) · [ResolveOps (Hybrid RAG + MCP)](https://github.com/dev-St0ic/ResolveOps)
