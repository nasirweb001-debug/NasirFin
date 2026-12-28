# NasirFin — Personal EMI, Udhar & Salary Ledger

Warm Ivory & Champagne luxury PWA to manage monthly EMIs, Udhar entries, and **Personal Attendance & Automatic Salary** — powered by **Next.js 15**, **Supabase**, **Tailwind CSS**, and **ExcelJS**.

## Features
- **4-Digit PIN Lock**: Server-side HMAC-SHA256 `HttpOnly` cookie auth with brute-force rate limiting across Home, Loans, Udhar, Salary, and all API routes.
- **Personal Attendance & Auto-Salary (`/attendance`)**: 1-tap Punch In/Out, interactive monthly calendar, automatic overtime/late-mark/PF/ESI calculations, advances/bonuses, payout verification, and printable monthly statement.
- **Monthly EMI Dashboard**: Current month Payable, Paid, and Pending KPIs + Overdue alerts + 6-Month Cashflow forecast.
- **Udhar Ledger (`/udhar`)**: Grouped person cards, Lena/Dena filters, part-payments with Undo, WhatsApp reminders, and PIN protection.
- **Excel Import & Export**: Upload `.xlsx` sheets to load loans or download a formatted multi-sheet Excel backup (`Summary`, `Monthly Schedule`, `Closed EMIs`).
- **EN / Hinglish Toggle**: Instant language switching saved in browser storage.
- **PWA Ready**: Add to Home Screen on Android / tablet / iOS.

## Setup (Supabase -> GitHub -> Vercel)

### 1. Supabase Database
Run your core `supabase/schema.sql` AND run [`supabase/attendance_schema.sql`](supabase/attendance_schema.sql) in your Supabase **SQL Editor** to enable permanent cloud sync for Personal Attendance & Salary.

### 2. GitHub Upload
1. Create a new private repository named `nasirfin` on GitHub.
2. Unzip this archive and upload all files (or push from Termux with `git`).

### 3. Deploy on Vercel
Import the `nasirfin` repository in Vercel and add these **Environment Variables**:

| Name | Value |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` secret key |
| `APP_PIN` | Your 4-digit PIN (e.g. `7860`) |
| `SESSION_SECRET` | Any random 32+ character string |

Click **Deploy**.

### 4. Local Run in Termux (Optional)
```bash
cp .env.example .env.local
# Edit .env.local with your Supabase keys and PIN
npm install
npm run build
npm run start
```
Note: `npm run start` uses port `3001` by default to avoid `EADDRINUSE` conflicts with port `3000`.
