# اپلیکیشن PWA آکادمی بسکتبال کسری (Next.js + Supabase + Vercel)

## مراحل استقرار رایگان روی Vercel (بدون نیاز به نصب نرم‌افزار پیچیده)
1. یک مخزن (Repository) جدید در GitHub بسازید (مثلاً `kasra-academy-app`) و تمام فایل‌های داخل این پوشه را در آن آپلود کنید.
2. وارد پنل Vercel شوید، روی **Add New Project** بزنید و مخزن `kasra-academy-app` را انتخاب کنید.
3. در بخش **Environment Variables** این مقادیر را وارد کنید:
   - `NEXT_PUBLIC_SUPABASE_URL` (از Supabase -> Connect -> Next.js)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (از Supabase -> Connect -> Next.js)
   - `SUPABASE_SERVICE_ROLE_KEY` (از Supabase -> Project Settings -> API Keys)
   - `TELEGRAM_SYNC_SECRET` (یک رمز دلخواه برای امنیت وب‌هوک ربات تلگرام)
4. روی **Deploy** کلیک کنید تا اپلیکیشن در کمتر از ۲ دقیقه آنلاین شود.

