"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Upload,
  RotateCcw,
  Download,
  Check,
  Video,
  Camera,
  Image as ImageIcon,
} from "lucide-react";

interface Point {
  x: number;
  y: number;
}

interface MotionAngleCanvasProps {
  label?: string;
  onAngleCalculated?: (angle: number, snapshotDataUrl: string) => void;
}

function calculateAngleDegrees(a: Point, b: Point, c: Point): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;

  const dot = abx * cbx + aby * cby;
  const magAB = Math.hypot(abx, aby);
  const magCB = Math.hypot(cbx, cby);

  if (magAB === 0 || magCB === 0) return 0;

  const cosTheta = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  const rad = Math.acos(cosTheta);
  return Number(((rad * 180) / Math.PI).toFixed(1));
}

export default function MotionAngleCanvas({
  label = "اندازه‌گیری زاویه مفصل با ۳ نقطه",
  onAngleCalculated,
}: MotionAngleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [mediaType, setMediaType] = useState<"none" | "image" | "video">("none");
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const [points, setPoints] = useState<Point[]>([]);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [angleDeg, setAngleDeg] = useState<number | null>(null);

  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 360 });

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (imageObj) {
      ctx.drawImage(imageObj, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        "با دوربین فیلم بگیرید یا یک عکس/ویدیو از گالری انتخاب کنید",
        canvas.width / 2,
        canvas.height / 2
      );
    }

    if (points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      ctx.lineTo(points[1].x, points[1].y);
      if (points.length === 3) {
        ctx.lineTo(points[2].x, points[2].y);
      }
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    if (points.length === 3) {
      const [a, b, c] = points;
      const deg = calculateAngleDegrees(a, b, c);
      setAngleDeg(deg);

      const startAngle = Math.atan2(a.y - b.y, a.x - b.x);
      const endAngle = Math.atan2(c.y - b.y, c.x - b.x);

      let diff = endAngle - startAngle;
      while (diff <= -Math.PI) diff += 2 * Math.PI;
      while (diff > Math.PI) diff -= 2 * Math.PI;

      ctx.beginPath();
      ctx.arc(b.x, b.y, 28, startAngle, endAngle, diff < 0);
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 3;
      ctx.stroke();

      const badgeText = `${deg}°`;
      ctx.font = "bold 15px sans-serif";
      const textWidth = ctx.measureText(badgeText).width;
      const bx = b.x + 14;
      const by = b.y - 18;

      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(bx - 6, by - 16, textWidth + 12, 24, 6);
      ctx.fill();

      ctx.fillStyle = "#fde68a";
      ctx.textAlign = "left";
      ctx.fillText(badgeText, bx, by + 1);
    } else {
      setAngleDeg(null);
    }

    const labels = ["A", "B (مفصل)", "C"];
    points.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = idx === 1 ? "#ef4444" : "#f59e0b";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(labels[idx] || "", p.x, p.y - 12);
    });
  }, [imageObj, points]);

  useEffect(() => {
    redraw();
  }, [redraw, canvasSize]);

  // آزادسازی حافظه آدرس ویدیو هنگام تغییر یا بسته شدن کامپوننت
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  function fitDimensions(naturalW: number, naturalH: number) {
    const maxW = 720;
    const ratio = naturalW > maxW ? maxW / naturalW : 1;
    return {
      width: Math.round(naturalW * ratio),
      height: Math.round(naturalH * ratio),
    };
  }

  function processSelectedFile(file: File) {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }

    const url = URL.createObjectURL(file);
    setPoints([]);
    setAngleDeg(null);

    if (file.type.startsWith("video/")) {
      setMediaType("video");
      setImageObj(null);
      setVideoUrl(url);
    } else {
      setMediaType("image");
      setVideoUrl(null);
      const img = new Image();
      img.onload = () => {
        setCanvasSize(fitDimensions(img.naturalWidth, img.naturalHeight));
        setImageObj(img);
      };
      img.src = url;
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
    e.target.value = "";
  }

  function captureVideoFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const tCtx = tempCanvas.getContext("2d");
    if (!tCtx) return;
    tCtx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);

    const img = new Image();
    img.onload = () => {
      setCanvasSize(fitDimensions(img.naturalWidth, img.naturalHeight));
      setImageObj(img);
      setPoints([]);
    };
    img.src = tempCanvas.toDataURL("image/png");
  }

  function getCanvasCoords(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ): Point | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();

    let clientX = 0;
    let clientY = 0;
    if ("touches" in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ("clientX" in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    } else {
      return null;
    }

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (!imageObj) return;
    const pos = getCanvasCoords(e);
    if (!pos) return;

    const hitIdx = points.findIndex(
      (p) => Math.hypot(p.x - pos.x, p.y - pos.y) <= 18
    );
    if (hitIdx !== -1) {
      setDraggingIdx(hitIdx);
      return;
    }

    if (points.length < 3) {
      setPoints((prev) => [...prev, pos]);
    }
  }

  function handlePointerMove(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (draggingIdx === null) return;
    const pos = getCanvasCoords(e);
    if (!pos) return;

    setPoints((prev) =>
      prev.map((p, idx) => (idx === draggingIdx ? pos : p))
    );
  }

  function handlePointerUp() {
    setDraggingIdx(null);
  }

  function handleDownloadSnapshot() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `kasra-angle-${angleDeg ?? "frame"}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function handleApplyAngle() {
    if (angleDeg === null || !canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    onAngleCalculated?.(angleDeg, dataUrl);
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-slate-900 text-white border border-slate-700 p-4 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-black text-amber-300">
          <Crosshair className="h-4 w-4" />
          <span>{label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* دکمه فیلم‌برداری مستقیم با دوربین گوشی */}
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white px-3 py-1.5 font-black transition"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>فیلم‌برداری مستقیم</span>
          </button>
          <input
            ref={cameraInputRef}
            type="file"
            accept="video/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* دکمه بارگذاری از گالری موبایل یا سیستم */}
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 font-bold transition"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>آپلود عکس/ویدیو</span>
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {points.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPoints([]);
                setAngleDeg(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-700 hover:bg-slate-600 px-3 py-1.5 font-bold transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>پاک کردن نقاط</span>
            </button>
          )}
        </div>
      </div>

      {mediaType === "video" && videoUrl && (
        <div className="rounded-xl bg-slate-950 p-2.5 space-y-2 border border-slate-800">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            playsInline
            muted
            className="w-full max-h-64 rounded-lg bg-black"
          />
          <button
            type="button"
            onClick={captureVideoFrame}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-1.5 font-black transition"
          >
            <Video className="h-3.5 w-3.5" />
            <span>ثبت این فریم برای رسم زاویه</span>
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950 flex justify-center">
        <canvas
          ref={canvasRef}
          width={canvasSize.width}
          height={canvasSize.height}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          className="max-w-full h-auto cursor-crosshair touch-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="text-[11px] text-slate-300 inline-flex items-center gap-1.5">
          <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
          <span>
            {points.length === 0 &&
              "نقطه اول (A) را روی یکی از استخوان‌ها کلیک کنید."}
            {points.length === 1 &&
              "نقطه دوم (B — مرکز مفصل/رأس زاویه) را کلیک کنید."}
            {points.length === 2 &&
              "نقطه سوم (C) را کلیک کنید تا زاویه محاسبه شود."}
            {points.length === 3 &&
              `زاویه محاسبه‌شده: ${angleDeg}° (می‌توانید نقاط را بکشید و دقیق‌تر کنید)`}
          </span>
        </div>

        {angleDeg !== null && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadSnapshot}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>دانلود عکس</span>
            </button>
            {onAngleCalculated && (
              <button
                type="button"
                onClick={handleApplyAngle}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 font-black"
              >
                <Check className="h-3.5 w-3.5" />
                <span>ثبت زاویه {angleDeg}° در گزارش</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
