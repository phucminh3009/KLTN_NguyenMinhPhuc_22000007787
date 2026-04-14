import { http } from "../api/http";

const apiBase = (import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:5000/api").replace(/\/$/, "");
const backendOrigin = apiBase.replace(/\/api$/, "");

export const DEFAULT_IMAGE_PLACEHOLDER = "/illustrations/upload-placeholder.svg";

const IMAGE_UPLOAD_PRESETS = {
  services: { minWidth: 1600, minHeight: 1000, maxWidth: 2400, maxHeight: 1800, quality: 0.96, sharpen: true },
  resources: { minWidth: 1400, minHeight: 1000, maxWidth: 2200, maxHeight: 1600, quality: 0.96, sharpen: true },
  content: { minWidth: 1600, minHeight: 900, maxWidth: 2400, maxHeight: 1600, quality: 0.96, sharpen: true },
  "business-covers": { minWidth: 1800, minHeight: 1000, maxWidth: 2600, maxHeight: 1800, quality: 0.97, sharpen: true },
  "business-logos": { minWidth: 900, minHeight: 900, maxWidth: 1600, maxHeight: 1600, quality: 0.98, sharpen: false },
  staff: { minWidth: 1000, minHeight: 1000, maxWidth: 1800, maxHeight: 1800, quality: 0.97, sharpen: false },
  customers: { minWidth: 1000, minHeight: 1000, maxWidth: 1800, maxHeight: 1800, quality: 0.97, sharpen: false },
  users: { minWidth: 1000, minHeight: 1000, maxWidth: 1800, maxHeight: 1800, quality: 0.97, sharpen: false },
  general: { minWidth: 1400, minHeight: 1000, maxWidth: 2200, maxHeight: 1600, quality: 0.96, sharpen: true },
};

export function resolveAssetUrl(value, fallback = DEFAULT_IMAGE_PLACEHOLDER) {
  const raw = String(value || "").trim();
  if (!raw) return fallback;
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  if (raw.startsWith("/uploads/")) return `${backendOrigin}${raw}`;
  return raw;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Không thể đọc nội dung ảnh."));
    };
    image.src = objectUrl;
  });
}

function getUploadPreset(folder = "general") {
  return IMAGE_UPLOAD_PRESETS[String(folder || "").trim().toLowerCase()] || IMAGE_UPLOAD_PRESETS.general;
}

function calculateTargetSize(width, height, preset) {
  const safeWidth = Math.max(1, Number(width || 1));
  const safeHeight = Math.max(1, Number(height || 1));
  const minScale = Math.max(preset.minWidth / safeWidth, preset.minHeight / safeHeight, 1);
  let targetWidth = Math.round(safeWidth * minScale);
  let targetHeight = Math.round(safeHeight * minScale);

  const maxScale = Math.min(preset.maxWidth / targetWidth, preset.maxHeight / targetHeight, 1);
  targetWidth = Math.round(targetWidth * maxScale);
  targetHeight = Math.round(targetHeight * maxScale);

  return {
    width: Math.max(1, targetWidth),
    height: Math.max(1, targetHeight),
    wasUpscaled: targetWidth > safeWidth || targetHeight > safeHeight,
  };
}

function drawHighQualityImage(ctx, image, targetWidth, targetHeight) {
  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
}

function clampChannel(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function applySoftSharpen(canvas, amount = 0.16) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const { width, height } = canvas;
  if (width < 3 || height < 3 || width * height > 3_600_000) return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const source = new Uint8ClampedArray(imageData.data);
  const data = imageData.data;
  const weights = [0, -1, 0, -1, 5, -1, 0, -1, 0];

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        let total = 0;
        let weightIndex = 0;
        for (let ky = -1; ky <= 1; ky += 1) {
          for (let kx = -1; kx <= 1; kx += 1) {
            const index = ((y + ky) * width + (x + kx)) * 4 + channel;
            total += source[index] * weights[weightIndex];
            weightIndex += 1;
          }
        }
        data[offset + channel] = clampChannel(source[offset + channel] * (1 - amount) + total * amount);
      }
      data[offset + 3] = source[offset + 3];
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

async function prepareImageUpload(file, folder = "general") {
  if (String(file.type || "").toLowerCase() === "image/gif") {
    return {
      dataUrl: await readFileAsDataUrl(file),
      width: 0,
      height: 0,
      optimized: false,
    };
  }

  const preset = getUploadPreset(folder);
  const image = await loadImageElement(file);
  const target = calculateTargetSize(image.naturalWidth || image.width, image.naturalHeight || image.height, preset);

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return {
      dataUrl: await readFileAsDataUrl(file),
      width: image.naturalWidth || 0,
      height: image.naturalHeight || 0,
      optimized: false,
    };
  }

  drawHighQualityImage(ctx, image, target.width, target.height);
  if (preset.sharpen) applySoftSharpen(canvas);

  const dataUrl = canvas.toDataURL("image/webp", preset.quality);
  return {
    dataUrl,
    width: target.width,
    height: target.height,
    optimized: true,
    wasUpscaled: target.wasUpscaled,
  };
}

export async function uploadImageFile(file, folder = "general") {
  if (!file) throw new Error("Bạn chưa chọn ảnh.");
  if (!String(file.type || "").startsWith("image/")) {
    throw new Error("Chỉ chấp nhận tệp hình ảnh.");
  }
  const prepared = await prepareImageUpload(file, folder);
  const response = await http.post("/uploads/image", {
    folder,
    file_name: file.name,
    data_url: prepared.dataUrl,
    width: prepared.width,
    height: prepared.height,
  });
  return response.data || {};
}
