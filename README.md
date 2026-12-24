# NasirFin — Personal Loan & EMI Manager

Clean, light-mode Liquid Glass PWA to manage monthly EMIs, active loans, closed loans, and Excel import/export — powered by **Next.js 15**, **Supabase**, **Tailwind CSS**, and **ExcelJS**.

## Features
- **4-Digit PIN Lock**: Server-side HMAC-SHA256 `HttpOnly` cookie auth (keeps `SUPABASE_SERVICE_ROLE_KEY` strictly server-side).
- **Monthly Dashboard**: Current month Payable, Paid, and Pending KPIs + Overdue / Due in 7 days alerts.
- **1-Tap Mark Paid + Auto-Close**: Marks EMI paid with today's date and automatically moves the loan to **Closed** once all installments are paid.
- **Group Filtering**: Separate **Personal**, **Sayar H.**, or custom group tags in one tap.
- **Excel Import & Export**: Upload `.xlsx` sheets to load loans or download a formatted multi-sheet Excel backup (`Summary`, `Monthly Schedule`, `Closed EMIs`).
- **EN / Hinglish Toggle**: Instant language switching saved in browser storage.
- **PWA Ready**: Add to Home Screen on Android / tablet / iOS.

## Setup (Supabase -> GitHub -> Vercel)

### 1. Supabase Database
Your SQL schema is also included in `supabase/schema.sql`. Make sure it has been executed in your Supabase **SQL Editor**.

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
