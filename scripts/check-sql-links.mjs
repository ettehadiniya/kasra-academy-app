import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

// خواندن خودکار متغیرها از .env.local بدون نیاز به پکیج اضافه
function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawVal = trimmed.slice(eqIndex + 1).trim();
    const val = rawVal.replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !anonKey) {
  console.error("❌ متغیرهای NEXT_PUBLIC_SUPABASE_URL یا NEXT_PUBLIC_SUPABASE_ANON_KEY یافت نشدند.");
  process.exit(1);
}

const anonClient = createClient(supabaseUrl, anonKey);
const adminClient = serviceKey ? createClient(supabaseUrl, serviceKey) : null;

// پیمایش کل پوشه src برای یافتن جداول، RPCها و APIها
function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const tables = new Map();
const rpcs = new Set();
const apis = new Set();

for (const file of walk(path.resolve(process.cwd(), "src"))) {
  const content = fs.readFileSync(file, "utf8");
  const rel = path.relative(process.cwd(), file);

  for (const m of content.matchAll(/\.from\(\s*["'`]([a-zA-Z0-9_]+)["'`]\s*\)/g)) {
    const name = m[1];
    if (!tables.has(name)) tables.set(name, new Set());
    tables.get(name).add(rel);
  }
  for (const m of content.matchAll(/\.rpc\(\s*["'`]([a-zA-Z0-9_]+)["'`]/g)) {
    rpcs.add(m[1]);
  }
  for (const m of content.matchAll(/fetch\(\s*["'`](\/api\/[^"'`?$]+)/g)) {
    apis.add(m[1]);
  }
}

console.log(`\n🔎 ${tables.size} جدول/ویو، ${rpcs.size} تابع RPC و ${apis.size} مسیر API در کد پیدا شد.\n`);

const results = [];
for (const [table, usedIn] of [...tables.entries()].sort()) {
  const anonRes = await anonClient.from(table).select("*", { count: "exact", head: true });
  const adminRes = adminClient
    ? await adminClient.from(table).select("*", { count: "exact", head: true })
    : null;

  let status = "✅ سالم";
  let detail = "";

  if (adminRes?.error && /does not exist|Could not find the table/i.test(adminRes.error.message)) {
    status = "❌ وجود ندارد";
    detail = adminRes.error.message;
  } else if (anonRes.error && (!adminRes || !adminRes.error)) {
    status = "⚠️ بسته با RLS";
    detail = anonRes.error.message;
  } else if (anonRes.error) {
    status = "❌ خطا";
    detail = anonRes.error.message;
  }

  results.push({
    جدول_یا_ویو: table,
    وضعیت: status,
    تعداد_رکورد_Admin: adminRes?.count ?? "-",
    تعداد_فایل_مصرف‌کننده: usedIn.size,
    جزئیات_خطا: detail.slice(0, 60),
  });
}

console.table(results);

if (rpcs.size > 0) {
  console.log("📌 توابع RPC استفاده‌شده در کد:", [...rpcs].join(", "));
}
if (apis.size > 0) {
  console.log("📌 مسیرهای API داخلی استفاده‌شده در کد:\n - " + [...apis].join("\n - "));
}
