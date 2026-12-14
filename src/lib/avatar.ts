import { supabase } from "@/lib/supabase";

async function resizeImageToJpeg(file: File, maxSize = 400): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement("canvas");
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;

      canvas.width = maxSize;
      canvas.height = maxSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("خطا در پردازش تصویر"));
        return;
      }

      ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("خطا در فشرده‌سازی تصویر"));
        },
        "image/jpeg",
        0.82
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("فایل انتخاب‌شده تصویر معتبر نیست."));
    };

    img.src = objectUrl;
  });
}

export async function uploadProfileAvatar(
  profileId: string,
  file: File
): Promise<{ url?: string; error?: string }> {
  try {
    if (!file.type.startsWith("image/")) {
      return { error: "لطفاً فقط فایل تصویری (JPG یا PNG) انتخاب کنید." };
    }

    const compressedBlob = await resizeImageToJpeg(file, 400);
    const filePath = profileId + ".jpg";

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, compressedBlob, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      return { error: "خطا در آپلود عکس: " + uploadError.message };
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const publicUrl = data.publicUrl + "?t=" + Date.now();

    const { error: dbError } = await supabase
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", profileId);

    if (dbError) {
      return { error: "عکس بارگذاری شد اما ثبت در پروفایل خطا داد: " + dbError.message };
    }

    return { url: publicUrl };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطای نامشخص در آپلود عکس";
    return { error: msg };
  }
}

export async function removeProfileAvatar(
  profileId: string
): Promise<{ error?: string }> {
  const filePath = profileId + ".jpg";
  await supabase.storage.from("avatars").remove([filePath]);

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", profileId);

  if (error) {
    return { error: "خطا در حذف عکس پروفایل: " + error.message };
  }
  return {};
}
