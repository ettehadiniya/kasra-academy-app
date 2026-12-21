const SUPABASE_ORIGIN = "https://pcoaeqfvjahuaunoqkky.supabase.co";

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(SUPABASE_ORIGIN + "/")) {
    return "/supabase-api" + trimmed.slice(SUPABASE_ORIGIN.length);
  }
  return trimmed;
}

export function normalizeIranPhoneForSms(raw?: string | null): string {
  if (!raw) return "";
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();

  if (ascii.startsWith("pending-")) return "";

  let digits = ascii.replace(/\D/g, "");
  // رفع پیشوند اضافه «2» روی شماره‌های والدین (مثل 209153520134 -> 09153520134)
  if (/^209\d{9}$/.test(digits)) {
    digits = digits.slice(1);
  } else if (digits.startsWith("0098")) {
    digits = "0" + digits.slice(4);
  } else if (digits.startsWith("98") && digits.length >= 12) {
    digits = "0" + digits.slice(2);
  } else if (digits.startsWith("009") && digits.length === 12) {
    digits = digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith("9")) {
    digits = "0" + digits;
  }

  return digits;
}

export function formatPhoneDisplay(raw?: string | null): string {
  const normalized = normalizeIranPhoneForSms(raw);
  return normalized || (raw ?? "").trim();
}
