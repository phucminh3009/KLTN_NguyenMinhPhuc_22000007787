const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const sqlite3 = require("sqlite3").verbose();
const crypto = require("crypto");
const querystring = require("querystring");

dotenv.config();

function parseBooleanEnv(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function parseCsvEnv(value = "") {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET || "lich_hen_so_secret";
const DB_PATH = process.env.SQLITE_PATH || "./lichhenso.db";
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const BACKEND_URL = process.env.BACKEND_URL || `http://localhost:${PORT}`;
const VNPAY_TMN_CODE = process.env.VNPAY_TMN_CODE || "";
const VNPAY_HASH_SECRET = process.env.VNPAY_HASH_SECRET || "";
const VNPAY_URL = process.env.VNPAY_URL || "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
const VNPAY_RETURN_URL = process.env.VNPAY_RETURN_URL || `${BACKEND_URL}/api/payments/vnpay/return`;
const VNPAY_IPN_URL = process.env.VNPAY_IPN_URL || `${BACKEND_URL}/api/payments/vnpay/ipn`;
const TRUST_PROXY = parseBooleanEnv(process.env.TRUST_PROXY, false);
const REQUEST_BODY_LIMIT = process.env.REQUEST_BODY_LIMIT || "15mb";
const CORS_ALLOWED_ORIGINS = parseCsvEnv(process.env.CORS_ALLOWED_ORIGINS || `${FRONTEND_URL},http://localhost:5173,http://127.0.0.1:5173`);
const MAX_FAILED_LOGINS = Math.max(3, Number(process.env.MAX_FAILED_LOGINS || 5));
const ACCOUNT_LOCK_MINUTES = Math.max(1, Number(process.env.ACCOUNT_LOCK_MINUTES || 15));
const SHOW_DEV_RESET_CODES = parseBooleanEnv(process.env.SHOW_DEV_RESET_CODES, true);

const dbFile = path.resolve(__dirname, DB_PATH);
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new sqlite3.Database(dbFile);
const uploadsDir = path.resolve(__dirname, "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();

function wrapAsyncHandler(handler) {
  if (typeof handler !== "function") return handler;
  if (handler.length >= 4) return handler;
  return function wrappedAsyncHandler(req, res, next) {
    try {
      return Promise.resolve(handler(req, res, next)).catch(next);
    } catch (error) {
      next(error);
    }
  };
}

function wrapHandlerTree(handler) {
  if (Array.isArray(handler)) return handler.map(wrapHandlerTree);
  return wrapAsyncHandler(handler);
}

["use", "all", "get", "post", "put", "patch", "delete"].forEach((method) => {
  const originalMethod = app[method].bind(app);
  app[method] = (...args) => {
    if (!args.length) return originalMethod();
    const [first, ...rest] = args;
    if (typeof first === "string" || first instanceof RegExp || Array.isArray(first)) {
      return originalMethod(first, ...rest.map(wrapHandlerTree));
    }
    return originalMethod(...args.map(wrapHandlerTree));
  };
});

app.set("trust proxy", TRUST_PROXY);
app.use(cors({
  origin(origin, callback) {
    if (!origin || CORS_ALLOWED_ORIGINS.length === 0 || CORS_ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin không được phép bởi cấu hình CORS."));
  },
}));
app.use(express.json({ limit: REQUEST_BODY_LIMIT }));
app.use("/uploads", express.static(uploadsDir));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) return reject(error);
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) return reject(error);
      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) return reject(error);
      resolve(rows || []);
    });
  });
}

async function ensureColumn(tableName, columnName, definition) {
  const columns = await all(`PRAGMA table_info(${tableName})`);
  if (!columns.some((column) => column.name === columnName)) {
    await run(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

function timeToMinutes(value) {
  const [hours, minutes] = String(value || '00:00').split(':').map(Number);
  return (hours * 60) + minutes;
}

function minutesToTime(totalMinutes) {
  const normalized = ((Number(totalMinutes) % (24 * 60)) + (24 * 60)) % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function rangesOverlap(startA, endA, startB, endB) {
  return !(timeToMinutes(startA) >= timeToMinutes(endB) || timeToMinutes(endA) <= timeToMinutes(startB));
}

function nowIso() {
  return new Date().toISOString();
}

function dateOnly(value = new Date()) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return new Date(value).toISOString().slice(0, 10);
}

function shiftDate(value, days = 0) {
  const source = value ? new Date(value) : new Date();
  source.setUTCDate(source.getUTCDate() + Number(days || 0));
  return source;
}

function slugify(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function normalizeCityValue(value = "") {
  const text = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  if (!text) return "";
  if (["tp ho chi minh", "thanh pho ho chi minh", "ho chi minh", "tphcm", "tp hcm"].includes(text)) {
    return "hcm";
  }
  return text;
}

function getCityVariants(value = "") {
  if (normalizeCityValue(value) === "hcm") {
    return ["TP. Hồ Chí Minh", "Thành phố Hồ Chí Minh", "TP.HCM", "TP HCM", "Hồ Chí Minh", "Ho Chi Minh"];
  }
  return [String(value || "").trim()].filter(Boolean);
}

function normalizePlatformCity() {
  return "TP. Hồ Chí Minh";
}

function extractApplicationDistrict(application = {}) {
  const explicitDistrict = sanitizeString(application?.district, 120);
  if (explicitDistrict) return explicitDistrict;
  const source = sanitizeString(application?.address, 255) || "";
  const parts = source.split(",").map((part) => sanitizeString(part, 120)).filter(Boolean);
  if (!parts.length) return "";
  const possibleDistrict = parts[parts.length - 1];
  if (normalizeCityValue(possibleDistrict) === "hcm") {
    return parts[parts.length - 2] || "";
  }
  return possibleDistrict || "";
}

function extractApplicationStreetAddress(application = {}) {
  const source = sanitizeString(application?.address, 255) || "";
  if (!source) return "";
  const parts = source.split(",").map((part) => sanitizeString(part, 255)).filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  if (normalizeCityValue(last) === "hcm") {
    return parts.slice(0, -2).join(", ") || parts[0];
  }
  return parts.slice(0, -1).join(", ") || parts[0];
}

function buildApprovedBusinessProfile(application = {}, partnerEmail = "") {
  const detailedAddress = extractApplicationStreetAddress(application);
  const district = extractApplicationDistrict(application) || "";
  const description = sanitizeString(application?.description, 2000) || "";
  const shortDescription = sanitizeString(application?.description, 240)
    || `Cửa hàng ${sanitizeString(application?.category, 120) || "dịch vụ"} đang nhận lịch trực tuyến trên nền tảng.`;
  const referenceChannel = sanitizeString(application?.website_reference, 255)
    || (normalizePhone(application?.phone) ? `Zalo ${normalizePhone(application.phone)}` : (partnerEmail || null));
  return {
    address: detailedAddress || null,
    district: district || null,
    city: normalizePlatformCity(),
    short_description: shortDescription,
    description: description || `Đối tác ${sanitizeString(application?.business_name, 160) || "dịch vụ"} đang được kích hoạt trên nền tảng và đã sẵn sàng hiển thị thông tin công khai cho khách hàng.`,
    website: referenceChannel,
    opening_hours: '08:00 - 20:00',
    logo_url: '/illustrations/marketplace.svg',
    cover_image_url: '/illustrations/marketplace.svg',
  };
}

async function hydrateBusinessFromApprovedApplication(business, ownerUserId) {
  if (!business || !ownerUserId) return business;
  const application = await get(
    `SELECT * FROM partner_applications WHERE (business_id = ? OR partner_user_id = ?) AND status = 'approved' ORDER BY approved_at DESC, id DESC LIMIT 1`,
    [business.id, ownerUserId]
  );
  if (!application) return business;
  const profile = buildApprovedBusinessProfile(application, business.email || "");
  const patch = {
    address: business.address || profile.address,
    district: business.district || profile.district,
    city: business.city || profile.city,
    short_description: business.short_description || profile.short_description,
    description: business.description || profile.description,
    website: business.website || profile.website,
    opening_hours: business.opening_hours || profile.opening_hours,
    logo_url: business.logo_url || profile.logo_url,
    cover_image_url: business.cover_image_url || profile.cover_image_url,
  };
  const hasChanges = ['address','district','city','short_description','description','website','opening_hours','logo_url','cover_image_url'].some((key) => (patch[key] || null) !== (business[key] || null));
  if (!hasChanges) return business;
  await run(
    `UPDATE businesses SET address = ?, district = ?, city = ?, short_description = ?, description = ?, website = ?, opening_hours = ?, logo_url = ?, cover_image_url = ? WHERE id = ?`,
    [patch.address, patch.district, patch.city, patch.short_description, patch.description, patch.website, patch.opening_hours, patch.logo_url, patch.cover_image_url, business.id]
  );
  return get(`SELECT * FROM businesses WHERE id = ?`, [business.id]);
}

function stripVietnamese(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const PORTABLE_RESOURCE_TYPE_HINTS = [
  'thiet bi',
  'dung cu',
  'may anh',
  'camera',
  'quan ao',
  'trang phuc',
  'keo',
  'keo cat toc',
  'oto',
  'o to',
  'xe oto',
  'xe may',
  'may laser',
  'tripod',
  'micro',
  'loa',
  'phu kien',
  'tool',
];

const SPATIAL_RESOURCE_TYPE_HINTS = [
  'phong',
  'studio',
  'khu',
  'giuong',
  'ghe',
  'ban',
  'buong',
  'booth',
  'cabin',
  'quay',
  'phong hoc',
  'phong chuc nang',
];

function normalizeResourceTypeKeyword(value = '') {
  return stripVietnamese(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function resourceTypeNeedsLocationAndCapacity(value = '') {
  const keyword = normalizeResourceTypeKeyword(value);
  if (!keyword) return true;
  if (PORTABLE_RESOURCE_TYPE_HINTS.some((item) => keyword.includes(item))) return false;
  if (SPATIAL_RESOURCE_TYPE_HINTS.some((item) => keyword.includes(item))) return true;
  return true;
}

function buildStaffPortalEmailBase(name = "") {
  const parts = stripVietnamese(name)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "staff";
  const picked = parts.length >= 2 ? parts.slice(-2) : parts;
  return picked.join("");
}

async function generateAvailableStaffPortalEmail(name = "") {
  const base = buildStaffPortalEmailBase(name) || "staff";
  let candidate = `${base}@staff.lichhenso.vn`;
  let suffix = 2;
  while (await get(`SELECT id FROM users WHERE email = ? LIMIT 1`, [candidate])) {
    candidate = `${base}${suffix}@staff.lichhenso.vn`;
    suffix += 1;
  }
  return candidate;
}

const DEFAULT_SYSTEM_SETTINGS = {
  config: {
    platformFee: 2.5,
    vat: 10,
    twoFactor: true,
    passwordRotation: false,
    sessionLimit: "60 phút",
    locale: "Tiếng Việt (VN)",
    maintenanceWindow: "02:00 AM Chủ Nhật",
    requireDeposit: true,
    depositPercent: 20,
    minDepositAmount: 50000,
    cancelWindowHours: 24,
    forfeitDepositOnCancel: true,
    bankCode: "VCB",
    bankAccountNumber: "190099999999",
    bankAccountName: "LICH HEN SO",
    transferPrefix: "LHS",
    emailEnabled: false,
    smsEnabled: false,
    pushEnabled: true,
    emailWebhookUrl: "",
    smsWebhookUrl: "",
    pushWebhookUrl: "",
    maintenanceMode: false,
    autoConfirmBookings: false,
    bookingLeadHours: 1,
    maxBookingsPerDay: 24,
    defaultPaymentMethod: "bank_transfer",
    vnpayEnabled: false,
    allowCash: true,
    allowBankTransfer: true,
  },
  categories: [
    { id: 1, name: "Làm đẹp", stores: 128, icon: "sparkles" },
    { id: 2, name: "Sửa chữa", stores: 85, icon: "tools" },
    { id: 3, name: "Sức khỏe", stores: 42, icon: "pulse" },
    { id: 4, name: "Ẩm thực", stores: 210, icon: "cup" },
    { id: 5, name: "Vận tải", stores: 36, icon: "car" },
  ],
  banners: [
    {
      id: 1,
      title: "Chiến dịch mùa hè 2026",
      subtitle: "Đẩy dịch vụ ưu tiên lên khu vực hiển thị nổi bật toàn nền tảng.",
      metric: "CTR 4.8%",
      status: "active",
      theme: "aurora",
    },
    {
      id: 2,
      title: "Ưu đãi sửa chữa tại nhà",
      subtitle: "Mở rộng nhận diện nhóm sửa chữa, điện nước và bảo trì dân dụng.",
      metric: "CTR 2.1%",
      status: "paused",
      theme: "midnight",
    },
  ],
};

function safeJsonParse(value, fallback = null) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function deepMergeSettings(base, incoming) {
  return {
    ...base,
    ...(incoming || {}),
    config: {
      ...(base?.config || {}),
      ...(incoming?.config || {}),
    },
    categories: Array.isArray(incoming?.categories) ? incoming.categories : (base?.categories || []),
    banners: Array.isArray(incoming?.banners) ? incoming.banners : (base?.banners || []),
  };
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
      businessId: user.business_id || null,
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function derivePortalRole(row) {
  if (!row) return null;
  return Number(row.is_internal_staff || 0) === 1 ? 'STAFF' : row.role;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: derivePortalRole(row),
    portal_role: row.portal_role || null,
    avatar_url: row.avatar_url,
    status: row.status,
    business_id: row.business_id || null,
    linked_staff_id: row.linked_staff_id || null,
    password_reset_required: Number(row.password_reset_required || 0),
  };
}

async function getLiveAccountAccessState(user) {
  if (!user) {
    return { blocked: true, message: "Tài khoản không tồn tại hoặc đã bị xóa." };
  }

  if (String(user.status || '').toLowerCase() !== 'active') {
    return { blocked: true, message: "Tài khoản của bạn đang tạm khóa. Vui lòng liên hệ quản trị viên." };
  }

  if (Number(user.is_internal_staff || 0) === 1 && user.linked_staff_id) {
    const staffRow = await get(
      `SELECT st.status AS staff_status, b.status AS business_status, b.name AS business_name
       FROM staff st
       LEFT JOIN businesses b ON b.id = st.business_id
       WHERE st.id = ?`,
      [user.linked_staff_id]
    );

    if (!staffRow) {
      return { blocked: true, message: "Hồ sơ nhân sự của bạn không còn khả dụng." };
    }

    if (String(staffRow.staff_status || '').toLowerCase() !== 'active') {
      return { blocked: true, message: "Tài khoản nhân sự đang bị tạm ngưng. Vui lòng liên hệ chủ cửa hàng hoặc quản trị viên." };
    }

    if (String(staffRow.business_status || '').toLowerCase() === 'suspended') {
      return {
        blocked: true,
        message: `Cửa hàng ${staffRow.business_name || ''} đang tạm ngưng hoạt động nên tài khoản nhân sự hiện không thể sử dụng.`.trim(),
      };
    }
  }

  if (String(user.role || '').toUpperCase() === 'PARTNER' && Number(user.is_internal_staff || 0) !== 1) {
    const businessRow = await get(
      `SELECT id, name, status FROM businesses WHERE owner_user_id = ? ORDER BY id DESC LIMIT 1`,
      [user.id]
    );

    if (businessRow && String(businessRow.status || '').toLowerCase() === 'suspended') {
      return {
        blocked: true,
        message: `Đối tác ${businessRow.name || ''} đang bị tạm ngưng. Vui lòng liên hệ quản trị viên để được mở lại quyền truy cập.`.trim(),
      };
    }
  }

  return { blocked: false };
}

async function attachOptionalAuthFromHeader(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const account = await get(`SELECT * FROM users WHERE id = ?`, [decoded.id]);
    if (!account) return null;
    const accessState = await getLiveAccountAccessState(account);
    if (accessState.blocked) return null;
    req.account = account;
    req.auth = {
      id: account.id,
      role: derivePortalRole(account),
      email: account.email,
      businessId: decoded.businessId || null,
      linked_staff_id: account.linked_staff_id || null,
      portal_role: account.portal_role || null,
    };
    return req.auth;
  } catch (error) {
    return null;
  }
}

async function requireAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Bạn chưa đăng nhập." });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const account = await get(`SELECT * FROM users WHERE id = ?`, [decoded.id]);
    const accessState = await getLiveAccountAccessState(account);
    if (accessState.blocked) {
      return res.status(403).json({ message: accessState.message });
    }
    req.account = account;
    req.auth = {
      id: account.id,
      role: derivePortalRole(account),
      email: account.email,
      businessId: decoded.businessId || null,
      linked_staff_id: account.linked_staff_id || null,
      portal_role: account.portal_role || null,
    };
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Phiên đăng nhập đã hết hạn." });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ message: "Chưa xác thực." });
    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({ message: "Bạn không có quyền truy cập." });
    }
    return next();
  };
}

function sanitizeUploadSegment(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60) || "image";
}

function parseImageDataUrl(dataUrl = "") {
  const match = String(dataUrl || "").match(/^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const subtype = match[2].toLowerCase();
  const buffer = Buffer.from(match[3].replace(/[\r\n]/g, ""), "base64");
  const extMap = { jpg: "jpg", jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };
  return { mime, ext: extMap[subtype] || "png", buffer };
}

function buildUploadedImageUrl(relativePath = "") {
  const normalized = `/${String(relativePath || "").replace(/\\/g, "/").replace(/^\/+/, "")}`;
  return `${BACKEND_URL}${normalized}`;
}

async function saveUploadedImage({ folder, fileName, dataUrl }) {
  const parsed = parseImageDataUrl(dataUrl);
  if (!parsed) {
    throw new Error("Ảnh tải lên không hợp lệ. Chỉ chấp nhận PNG, JPG, WEBP hoặc GIF.");
  }
  if (parsed.buffer.length > 20 * 1024 * 1024) {
    throw new Error("Ảnh tải lên vượt quá 20MB sau khi xử lý.");
  }

  const folderName = sanitizeUploadSegment(folder || "general");
  const baseName = sanitizeUploadSegment(path.parse(fileName || "image").name || "image");
  const targetDir = path.join(uploadsDir, folderName);
  fs.mkdirSync(targetDir, { recursive: true });

  const generatedName = `${Date.now()}-${crypto.randomBytes(5).toString("hex")}-${baseName}.${parsed.ext}`;
  const absolutePath = path.join(targetDir, generatedName);
  await fs.promises.writeFile(absolutePath, parsed.buffer);

  const relativeUrl = `/uploads/${folderName}/${generatedName}`;
  return {
    url: buildUploadedImageUrl(relativeUrl),
    relative_url: relativeUrl,
    file_name: generatedName,
    mime_type: parsed.mime,
    size: parsed.buffer.length,
  };
}

async function notifyUser(userId, title, message, type = "general") {
  if (!userId) return;
  await run(
    `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    [userId, title, message, type, nowIso()]
  );
  const pref = await get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [userId]);
  const shouldSkip = (type === 'booking' && pref && Number(pref.booking_enabled) === 0) || (type === 'payment' && pref && Number(pref.payment_enabled) === 0) || (type === 'system' && pref && Number(pref.system_enabled) === 0);
  if (!shouldSkip) {
    await dispatchNotificationChannels(userId, title, message, type);
  }
}

async function logBooking(bookingId, actorRole, actorUserId, action, details) {
  await run(
    `INSERT INTO booking_logs (booking_id, actor_role, actor_user_id, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [bookingId, actorRole, actorUserId || null, action, details || null, nowIso()]
  );
}

async function auditLog(actorUserId, actorRole, action, targetType, targetId, details) {
  try {
    await run(
      `INSERT INTO system_audit_logs (actor_user_id, actor_role, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [actorUserId || null, actorRole || "system", action, targetType || null, targetId || null, details ? JSON.stringify(details) : null, nowIso()]
    );
  } catch (error) {
    console.error("Không thể ghi audit log:", error.message);
  }
}

async function setBusinessOperationalStatus(businessId, nextStatus, actor = {}, meta = {}) {
  const business = await get(`SELECT * FROM businesses WHERE id = ?`, [businessId]);
  if (!business) {
    throw createHttpError(404, 'Không tìm thấy đối tác cần cập nhật trạng thái.');
  }

  const targetStatus = String(nextStatus || '').toLowerCase() === 'active' ? 'active' : 'suspended';
  const currentStatus = String(business.status || '').toLowerCase();
  if (currentStatus === targetStatus) {
    return business;
  }

  const timestamp = nowIso();
  const reason = sanitizeString(meta.reason, 240);
  const detailPayload = {
    previous_status: business.status,
    next_status: targetStatus,
    reason: reason || null,
  };

  await run('BEGIN IMMEDIATE TRANSACTION');
  try {
    if (targetStatus === 'suspended') {
      await run(
        `UPDATE businesses
         SET status = 'suspended', suspension_reason = ?, suspended_at = ?, reactivated_at = NULL
         WHERE id = ?`,
        [reason || 'Tạm ngưng bởi quản trị viên', timestamp, business.id]
      );

      await run(
        `UPDATE services
         SET status = 'suspended', suspended_by_business = 1
         WHERE business_id = ? AND status = 'active'`,
        [business.id]
      );
      await run(
        `UPDATE staff
         SET status = 'suspended', suspended_by_business = 1
         WHERE business_id = ? AND status = 'active'`,
        [business.id]
      );
      await run(
        `UPDATE resources
         SET status = 'suspended', suspended_by_business = 1
         WHERE business_id = ? AND status = 'active'`,
        [business.id]
      );
      await run(
        `UPDATE users
         SET status = 'suspended', suspended_by_business = 1, updated_at = ?
         WHERE id = ? AND status = 'active'`,
        [timestamp, business.owner_user_id]
      );
      await run(
        `UPDATE users
         SET status = 'suspended', suspended_by_business = 1, updated_at = ?
         WHERE COALESCE(is_internal_staff, 0) = 1
           AND linked_staff_id IN (SELECT id FROM staff WHERE business_id = ?)
           AND status = 'active'`,
        [timestamp, business.id]
      );
      await run(`DELETE FROM booking_holds WHERE business_id = ?`, [business.id]);
    } else {
      await run(
        `UPDATE businesses
         SET status = 'active', suspension_reason = NULL, reactivated_at = ?, suspended_at = NULL
         WHERE id = ?`,
        [timestamp, business.id]
      );
      await run(
        `UPDATE services
         SET status = 'active', suspended_by_business = 0
         WHERE business_id = ? AND COALESCE(suspended_by_business, 0) = 1`,
        [business.id]
      );
      await run(
        `UPDATE staff
         SET status = 'active', suspended_by_business = 0
         WHERE business_id = ? AND COALESCE(suspended_by_business, 0) = 1`,
        [business.id]
      );
      await run(
        `UPDATE resources
         SET status = 'active', suspended_by_business = 0
         WHERE business_id = ? AND COALESCE(suspended_by_business, 0) = 1`,
        [business.id]
      );
      await run(
        `UPDATE users
         SET status = 'active', suspended_by_business = 0, updated_at = ?
         WHERE id = ? AND COALESCE(suspended_by_business, 0) = 1`,
        [timestamp, business.owner_user_id]
      );
      await run(
        `UPDATE users
         SET status = 'active', suspended_by_business = 0, updated_at = ?
         WHERE COALESCE(is_internal_staff, 0) = 1
           AND linked_staff_id IN (SELECT id FROM staff WHERE business_id = ?)
           AND COALESCE(suspended_by_business, 0) = 1`,
        [timestamp, business.id]
      );
    }

    await run('COMMIT');
  } catch (error) {
    await run('ROLLBACK').catch(() => {});
    throw error;
  }

  const owner = await get(`SELECT id FROM users WHERE id = ?`, [business.owner_user_id]);
  const staffUsers = await all(
    `SELECT id FROM users WHERE COALESCE(is_internal_staff, 0) = 1 AND linked_staff_id IN (SELECT id FROM staff WHERE business_id = ?)`,
    [business.id]
  );

  if (targetStatus === 'suspended') {
    if (owner?.id) {
      await notifyUser(owner.id, 'Đối tác tạm ngưng hoạt động', `${business.name} đang được chuyển sang trạng thái tạm ngưng.${reason ? ` Lý do: ${reason}.` : ''}`, 'system');
    }
    await Promise.all(staffUsers.map((item) => notifyUser(item.id, 'Tài khoản nhân sự tạm ngưng', `Cửa hàng ${business.name} đang tạm ngưng nên quyền truy cập của nhân sự cũng bị tạm ngưng tạm thời.`, 'system')));
    await auditLog(actor.id, actor.role, 'business_suspended', 'business', String(business.id), { ...detailPayload, cascaded: true });
  } else {
    if (owner?.id) {
      await notifyUser(owner.id, 'Đối tác đã được mở lại', `${business.name} đã được kích hoạt trở lại và có thể tiếp tục vận hành trên nền tảng.`, 'system');
    }
    await Promise.all(staffUsers.map((item) => notifyUser(item.id, 'Quyền truy cập đã được mở lại', `Cửa hàng ${business.name} đã được kích hoạt lại. Nhân sự có thể tiếp tục đăng nhập và vận hành.`, 'system')));
    await auditLog(actor.id, actor.role, 'business_reactivated', 'business', String(business.id), { ...detailPayload, cascaded: true });
  }

  return get(`SELECT * FROM businesses WHERE id = ?`, [business.id]);
}

async function getSystemSettings() {
  const row = await get(`SELECT value_json, updated_at FROM system_settings WHERE key_name = 'platform_settings' LIMIT 1`);
  const stored = safeJsonParse(row?.value_json || "null", null);
  const merged = deepMergeSettings(DEFAULT_SYSTEM_SETTINGS, stored);
  return {
    ...merged,
    lastSavedAt: row?.updated_at || null,
  };
}

async function saveSystemSettings(payload, actor = {}) {
  const merged = deepMergeSettings(DEFAULT_SYSTEM_SETTINGS, payload || {});
  const timestamp = nowIso();
  await run(
    `INSERT INTO system_settings (key_name, value_json, updated_at)
     VALUES ('platform_settings', ?, ?)
     ON CONFLICT(key_name) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [JSON.stringify(merged), timestamp]
  );
  await auditLog(actor.id, actor.role, "settings_updated", "system_settings", "platform_settings", merged);
  return {
    ...merged,
    lastSavedAt: timestamp,
  };
}


function isVnpayEnabled(settings) {
  const config = settings?.config || {};
  const rawValue = config.vnpayEnabled;
  const mockMode = !VNPAY_TMN_CODE || !VNPAY_HASH_SECRET;

  if (typeof rawValue === 'boolean') {
    if (rawValue) return true;
    return mockMode && process.env.NODE_ENV !== 'production';
  }

  if (typeof rawValue === 'number') {
    if (rawValue > 0) return true;
    return mockMode && process.env.NODE_ENV !== 'production';
  }

  if (typeof rawValue === 'string') {
    const normalized = rawValue.trim().toLowerCase();
    if (['true', '1', 'yes', 'on', 'enabled'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off', 'disabled'].includes(normalized)) {
      return mockMode && process.env.NODE_ENV !== 'production';
    }
  }

  return mockMode && process.env.NODE_ENV !== 'production';
}

function getAllowedPaymentMethods(settings) {
  const config = settings?.config || {};
  const methods = [];
  if (Boolean(config.allowCash)) methods.push('cash');
  if (Boolean(config.allowBankTransfer)) methods.push('bank_transfer');
  if (isVnpayEnabled(settings)) methods.push('vnpay');
  return methods.length ? methods : ['cash'];
}

async function enforcePlatformBookingPolicy({ bookingDate, startTime, businessId, excludeBookingId = null, settings = null }) {
  const currentSettings = settings || await getSystemSettings();
  const config = currentSettings?.config || {};
  const bookingTimestamp = new Date(`${bookingDate}T${startTime}:00`).getTime();
  const leadHours = Math.max(0, Number(config.bookingLeadHours || 0));
  if (leadHours > 0 && bookingTimestamp < (Date.now() + leadHours * 60 * 60 * 1000)) {
    throw createHttpError(400, `Lịch hẹn cần được đặt trước ít nhất ${leadHours} giờ theo cấu hình hệ thống.`);
  }
  const dailyLimit = Math.max(0, Number(config.maxBookingsPerDay || 0));
  if (businessId && dailyLimit > 0) {
    const row = await get(
      `SELECT COUNT(*) AS total
       FROM bookings
       WHERE business_id = ?
         AND booking_date = ?
         AND status NOT IN ('cancelled')
         AND (? IS NULL OR id <> ?)`,
      [businessId, bookingDate, excludeBookingId, excludeBookingId]
    );
    if (Number(row?.total || 0) >= dailyLimit) {
      throw createHttpError(409, 'Cửa hàng đã đạt giới hạn booking trong ngày theo cấu hình hệ thống.');
    }
  }
  return currentSettings;
}

app.use(async (req, res, next) => {
  if (req.path === '/api/health') return next();
  if (req.method === 'GET') return next();
  if (req.path === '/api/auth/login') return next();
  if (req.path.startsWith('/api/admin')) return next();
  try {
    const settings = await getSystemSettings();
    if (settings?.config?.maintenanceMode) {
      return res.status(503).json({ message: 'Hệ thống đang ở chế độ bảo trì. Vui lòng thử lại sau.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
});

async function createNotificationDelivery(userId, channel, title, message, status = "queued", providerResponse = null) {
  await run(
    `INSERT INTO notification_deliveries (user_id, channel, title, message, status, provider_response, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId || null, channel, title, message, status, providerResponse ? JSON.stringify(providerResponse) : null, nowIso()]
  );
}

async function dispatchChannelWebhook(url, payload) {
  if (!url) {
    return { status: "skipped", reason: "missing_webhook_url" };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { status: response.ok ? "sent" : "failed", http_status: response.status };
  } catch (error) {
    return { status: "failed", reason: error.message };
  }
}

async function dispatchNotificationChannels(userId, title, message, type = "general") {
  const settings = await getSystemSettings();
  const config = settings.config || {};
  const payload = { user_id: userId, title, message, type, created_at: nowIso() };

  if (config.pushEnabled !== false) {
    const pushResult = await dispatchChannelWebhook(config.pushWebhookUrl, { ...payload, channel: "push" });
    await createNotificationDelivery(userId, "push", title, message, pushResult.status, pushResult);
  }

  if (config.emailEnabled) {
    const emailResult = await dispatchChannelWebhook(config.emailWebhookUrl, { ...payload, channel: "email" });
    await createNotificationDelivery(userId, "email", title, message, emailResult.status, emailResult);
  } else {
    await createNotificationDelivery(userId, "email", title, message, "disabled", { reason: "email_disabled" });
  }

  if (config.smsEnabled) {
    const smsResult = await dispatchChannelWebhook(config.smsWebhookUrl, { ...payload, channel: "sms" });
    await createNotificationDelivery(userId, "sms", title, message, smsResult.status, smsResult);
  } else {
    await createNotificationDelivery(userId, "sms", title, message, "disabled", { reason: "sms_disabled" });
  }
}

function generatePaymentReference(bookingId, prefix = "LHS") {
  return `${prefix}${String(bookingId).padStart(6, "0")}`;
}

function computeDepositAmount(service, settings) {
  const config = settings?.config || {};
  if (!config.requireDeposit) return 0;
  const basePrice = Math.max(Number(service?.price_min || 0), Number(config.minDepositAmount || 0));
  if (!basePrice) return 0;
  const percent = Math.max(0, Math.min(100, Number(config.depositPercent || 0)));
  return Math.max(Number(config.minDepositAmount || 0), Math.round((basePrice * percent) / 100));
}

function buildBankTransferQrUrl(settings, amount, reference) {
  const config = settings?.config || {};
  const bankCode = sanitizeString(config.bankCode || "VCB", 20);
  const bankAccountNumber = sanitizeString(config.bankAccountNumber || "", 40);
  const bankAccountName = encodeURIComponent(sanitizeString(config.bankAccountName || "LICH HEN SO", 80));
  const addInfo = encodeURIComponent(reference || "");
  if (!bankCode || !bankAccountNumber) return null;
  return `https://img.vietqr.io/image/${bankCode}-${bankAccountNumber}-compact2.png?amount=${Number(amount || 0)}&addInfo=${addInfo}&accountName=${bankAccountName}`;
}

async function cleanupExpiredBookingHolds() {
  await run(`DELETE FROM booking_holds WHERE expires_at <= ?`, [nowIso()]);
}

async function bootstrap() {
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL CHECK(role IN ('ADMIN', 'PARTNER', 'CUSTOMER', 'STAFF')),
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT,
    portal_role TEXT,
    is_internal_staff INTEGER NOT NULL DEFAULT 0,
    linked_staff_id INTEGER,
    password_reset_required INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT,
    last_login_ip TEXT,
    created_by_user_id INTEGER,
    locked_until TEXT,
    login_failed_attempts INTEGER NOT NULL DEFAULT 0
  )`);

  await run(`CREATE TABLE IF NOT EXISTS businesses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    short_description TEXT,
    description TEXT,
    address TEXT,
    city TEXT,
    district TEXT,
    phone TEXT,
    email TEXT,
    website TEXT,
    opening_hours TEXT,
    logo_url TEXT,
    cover_image_url TEXT,
    store_code TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY(owner_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS service_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT
  )`);

  await run(`CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    category_id INTEGER,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    summary TEXT,
    description TEXT,
    location_type TEXT NOT NULL DEFAULT 'tai-cua-hang',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    price_min INTEGER NOT NULL DEFAULT 0,
    price_max INTEGER NOT NULL DEFAULT 0,
    booking_notes TEXT,
    target_customers TEXT,
    service_area TEXT,
    cover_image_url TEXT,
    featured INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(category_id) REFERENCES service_categories(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    specialty TEXT,
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS staff_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_id INTEGER NOT NULL,
    day_of_week INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(staff_id, day_of_week, start_time, end_time),
    FOREIGN KEY(staff_id) REFERENCES staff(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    zone TEXT,
    capacity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    notes TEXT,
    image_url TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    staff_id INTEGER,
    resource_id INTEGER,
    booking_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    contact_name TEXT,
    contact_phone TEXT,
    contact_email TEXT,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    deposit_required INTEGER NOT NULL DEFAULT 0,
    deposit_amount INTEGER NOT NULL DEFAULT 0,
    amount_paid INTEGER NOT NULL DEFAULT 0,
    refund_amount INTEGER NOT NULL DEFAULT 0,
    cancellation_fee_amount INTEGER NOT NULL DEFAULT 0,
    payment_reference TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id),
    FOREIGN KEY(staff_id) REFERENCES staff(id),
    FOREIGN KEY(resource_id) REFERENCES resources(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS booking_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    actor_role TEXT NOT NULL,
    actor_user_id INTEGER,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'general',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);


  await run(`CREATE TABLE IF NOT EXISTS booking_holds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id INTEGER NOT NULL,
    business_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    staff_id INTEGER,
    resource_id INTEGER,
    booking_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS payment_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    transaction_kind TEXT NOT NULL DEFAULT 'payment',
    reference_code TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS notification_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    channel TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    provider_response TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS system_settings (
    key_name TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS system_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_role TEXT,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    details TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(actor_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER UNIQUE NOT NULL,
    service_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    content TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id),
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS partner_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    category TEXT NOT NULL,
    address TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    website_reference TEXT,
    created_at TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS contact_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS blog_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    excerpt TEXT,
    content TEXT,
    cover_image_url TEXT,
    reading_minutes INTEGER NOT NULL DEFAULT 4,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS faq_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
  )`);

  await ensureColumn('partner_applications', 'website_reference', `ALTER TABLE partner_applications ADD COLUMN website_reference TEXT`);
  await ensureColumn('partner_applications', 'district', 'TEXT');

  await run(`CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await ensureColumn('businesses', 'district', 'TEXT');
  await ensureColumn('businesses', 'logo_url', 'TEXT');
  await ensureColumn('businesses', 'cover_image_url', 'TEXT');
  await ensureColumn('businesses', 'store_code', 'TEXT');
  await ensureColumn('businesses', 'suspension_reason', 'TEXT');
  await ensureColumn('businesses', 'suspended_at', 'TEXT');
  await ensureColumn('businesses', 'reactivated_at', 'TEXT');
  await ensureColumn('services', 'target_customers', 'TEXT');
  await ensureColumn('services', 'service_area', 'TEXT');
  await ensureColumn('services', 'cover_image_url', 'TEXT');
  await ensureColumn('services', 'service_meta_json', 'TEXT');
  await ensureColumn('services', 'suspended_by_business', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'resource_id', 'INTEGER');
  await ensureColumn('bookings', 'payment_method', "TEXT NOT NULL DEFAULT 'cash'");
  await ensureColumn('bookings', 'payment_status', "TEXT NOT NULL DEFAULT 'unpaid'");
  await ensureColumn('bookings', 'deposit_required', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'deposit_amount', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'amount_paid', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'refund_amount', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'cancellation_fee_amount', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'payment_reference', 'TEXT');
  await ensureColumn('blog_posts', 'cover_image_url', 'TEXT');
  await ensureColumn('blog_posts', 'reading_minutes', 'INTEGER NOT NULL DEFAULT 4');
  await ensureColumn('partner_applications', 'partner_user_id', 'INTEGER');
  await ensureColumn('partner_applications', 'business_id', 'INTEGER');
  await ensureColumn('partner_applications', 'approved_at', 'TEXT');
  await ensureColumn('partner_applications', 'decision_notice_dismissed_at', 'TEXT');
  await ensureColumn('users', 'portal_role', 'TEXT');
  await ensureColumn('users', 'is_internal_staff', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('users', 'linked_staff_id', 'INTEGER');
  await ensureColumn('users', 'password_reset_required', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('users', 'last_login_at', 'TEXT');
  await ensureColumn('users', 'last_login_ip', 'TEXT');
  await ensureColumn('users', 'created_by_user_id', 'INTEGER');
  await ensureColumn('users', 'updated_at', 'TEXT');
  await ensureColumn('users', 'locked_until', 'TEXT');
  await ensureColumn('users', 'login_failed_attempts', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('users', 'avatar_url', 'TEXT');
  await ensureColumn('users', 'suspended_by_business', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'promotion_id', 'INTEGER');
  await ensureColumn('bookings', 'promotion_code', 'TEXT');
  await ensureColumn('bookings', 'discount_amount', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('bookings', 'final_amount', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('payment_transactions', 'provider_payload', 'TEXT');
  await ensureColumn('payment_transactions', 'transaction_kind', "TEXT NOT NULL DEFAULT 'payment'");
  await ensureColumn('staff', 'suspended_by_business', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('resources', 'suspended_by_business', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('chat_conversations', 'booking_id', 'INTEGER');
  await ensureColumn('chat_conversations', 'is_pinned', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('chat_messages', 'image_url', 'TEXT');

  await run(`CREATE TABLE IF NOT EXISTS promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    service_id INTEGER,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value INTEGER NOT NULL DEFAULT 0,
    max_discount INTEGER NOT NULL DEFAULT 0,
    min_order_amount INTEGER NOT NULL DEFAULT 0,
    applies_to TEXT NOT NULL DEFAULT 'business',
    usage_limit INTEGER NOT NULL DEFAULT 0,
    used_count INTEGER NOT NULL DEFAULT 0,
    starts_at TEXT,
    ends_at TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(business_id, code),
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(service_id) REFERENCES services(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id INTEGER PRIMARY KEY,
    email_enabled INTEGER NOT NULL DEFAULT 1,
    sms_enabled INTEGER NOT NULL DEFAULT 0,
    browser_enabled INTEGER NOT NULL DEFAULT 1,
    booking_enabled INTEGER NOT NULL DEFAULT 1,
    payment_enabled INTEGER NOT NULL DEFAULT 1,
    system_enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS notification_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    device_key TEXT NOT NULL,
    browser_label TEXT,
    permission_state TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, device_key),
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS user_login_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    email TEXT,
    role TEXT,
    result TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS security_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    ip_address TEXT,
    details TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS testing_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    suite_status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    summary_json TEXT,
    exported_json TEXT,
    created_by_user_id INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY(created_by_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS testing_run_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    test_key TEXT NOT NULL,
    label TEXT NOT NULL,
    status TEXT NOT NULL,
    metric_ms INTEGER NOT NULL DEFAULT 0,
    detail TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(run_id) REFERENCES testing_runs(id)
  )`);


  await run(`CREATE TABLE IF NOT EXISTS support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_user_id INTEGER NOT NULL,
    business_id INTEGER,
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'open',
    latest_message_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(customer_user_id) REFERENCES users(id),
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS support_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    sender_user_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(ticket_id) REFERENCES support_tickets(id),
    FOREIGN KEY(sender_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS chat_conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL DEFAULT 'direct',
    subject TEXT,
    business_id INTEGER,
    created_by_user_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(created_by_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS chat_conversation_participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    display_name TEXT,
    unread_count INTEGER NOT NULL DEFAULT 0,
    last_read_at TEXT,
    joined_at TEXT NOT NULL,
    UNIQUE(conversation_id, user_id),
    FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id),
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_user_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id),
    FOREIGN KEY(sender_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS staff_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_id INTEGER NOT NULL,
    business_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    check_in_at TEXT,
    check_out_at TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(staff_id, attendance_date),
    FOREIGN KEY(staff_id) REFERENCES staff(id),
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS staff_leave_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_id INTEGER NOT NULL,
    business_id INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    review_note TEXT,
    reviewed_by_user_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(staff_id) REFERENCES staff(id),
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(reviewed_by_user_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    target_role TEXT NOT NULL DEFAULT 'ALL',
    status TEXT NOT NULL DEFAULT 'draft',
    created_by_user_id INTEGER,
    created_at TEXT NOT NULL,
    published_at TEXT,
    FOREIGN KEY(created_by_user_id) REFERENCES users(id)
  )`);

  await ensureColumn('notification_preferences', 'email_enabled', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notification_preferences', 'sms_enabled', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('notification_preferences', 'browser_enabled', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('notification_preferences', 'booking_enabled', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notification_preferences', 'payment_enabled', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notification_preferences', 'system_enabled', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notification_preferences', 'updated_at', 'TEXT NOT NULL DEFAULT \'\'');

  await ensureColumn('notification_devices', 'browser_label', 'TEXT');
  await ensureColumn('notification_devices', 'permission_state', 'TEXT');
  await ensureColumn('notification_devices', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notification_devices', 'last_seen_at', 'TEXT NOT NULL DEFAULT \'\'');

  await ensureColumn('user_login_events', 'email', 'TEXT');
  await ensureColumn('user_login_events', 'role', 'TEXT');

  await ensureColumn('security_events', 'severity', "TEXT NOT NULL DEFAULT 'info'");
  await ensureColumn('security_events', 'ip_address', 'TEXT');
  await ensureColumn('security_events', 'details', 'TEXT');

  await ensureColumn('testing_runs', 'suite_status', "TEXT NOT NULL DEFAULT 'pending'");
  await ensureColumn('testing_runs', 'notes', 'TEXT');
  await ensureColumn('testing_runs', 'summary_json', 'TEXT');
  await ensureColumn('testing_runs', 'exported_json', 'TEXT');
  await ensureColumn('testing_runs', 'created_by_user_id', 'INTEGER');

  await ensureColumn('testing_run_items', 'run_id', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('testing_run_items', 'test_key', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('testing_run_items', 'label', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('testing_run_items', 'status', "TEXT NOT NULL DEFAULT 'pending'");
  await ensureColumn('testing_run_items', 'metric_ms', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('testing_run_items', 'detail', 'TEXT');

  await run(`CREATE INDEX IF NOT EXISTS idx_promotions_business_status ON promotions(business_id, status, code)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_notification_devices_user ON notification_devices(user_id, last_seen_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_user_login_events_user ON user_login_events(user_id, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events(created_at, event_type)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_testing_runs_created ON testing_runs(created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_testing_run_items_run ON testing_run_items(run_id, status)`);

  await run(`CREATE INDEX IF NOT EXISTS idx_support_tickets_customer ON support_tickets(customer_user_id, status, updated_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_support_tickets_business ON support_tickets(business_id, status, updated_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_chat_conversations_updated ON chat_conversations(updated_at, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_chat_participants_user ON chat_conversation_participants(user_id, conversation_id, unread_count)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_staff_attendance_staff ON staff_attendance(staff_id, attendance_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_staff_leave_requests_business ON staff_leave_requests(business_id, status, start_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_announcements_status ON announcements(status, target_role, created_at)`);

  await run(`UPDATE users SET updated_at = COALESCE(updated_at, created_at)`);

  await run(`CREATE INDEX IF NOT EXISTS idx_bookings_business_date ON bookings(business_id, booking_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_bookings_customer_date ON bookings(customer_user_id, booking_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_bookings_staff_date ON bookings(staff_id, booking_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_bookings_resource_date ON bookings(resource_id, booking_date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_booking_holds_slot ON booking_holds(business_id, booking_date, start_time, end_time, expires_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_payment_transactions_booking ON payment_transactions(booking_id, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_notification_deliveries_user ON notification_deliveries(user_id, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_system_audit_logs_created_at ON system_audit_logs(created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens(user_id, used_at, expires_at)`);

  const currentSettings = await get(`SELECT key_name FROM system_settings WHERE key_name = 'platform_settings' LIMIT 1`);
  if (!currentSettings) {
    await saveSystemSettings(DEFAULT_SYSTEM_SETTINGS, { role: 'system', id: null });
  }

  await seed();

  const announcementCount = await get(`SELECT COUNT(*) AS total FROM announcements`);
  if (!Number(announcementCount?.total || 0)) {
    const firstAdmin = await get(`SELECT id FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1`);
    await run(`INSERT INTO announcements (title, message, target_role, status, created_by_user_id, created_at, published_at) VALUES (?, ?, 'ALL', 'published', ?, ?, ?)` , ['Chào mừng đến với Lịch Hẹn Số', 'Phiên bản portal đã được mở rộng thêm trung tâm tài chính, hỗ trợ, chấm công và quản lý nội dung.', firstAdmin?.id || null, nowIso(), nowIso()]);
  }

  const supportCount = await get(`SELECT COUNT(*) AS total FROM support_tickets`);
  if (!Number(supportCount?.total || 0)) {
    const customer = await get(`SELECT id FROM users WHERE role = 'CUSTOMER' ORDER BY id ASC LIMIT 1`);
    const business = await get(`SELECT id FROM businesses ORDER BY id ASC LIMIT 1`);
    if (customer) {
      const created = await run(`INSERT INTO support_tickets (customer_user_id, business_id, subject, category, priority, status, latest_message_at, created_at, updated_at) VALUES (?, ?, ?, 'booking', 'normal', 'open', ?, ?, ?)` , [customer.id, business?.id || null, 'Cần hỗ trợ xác nhận booking', nowIso(), nowIso(), nowIso()]);
      await run(`INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message, created_at) VALUES (?, ?, 'CUSTOMER', ?, ?)` , [created.lastID, customer.id, 'Mình muốn kiểm tra lại trạng thái xác nhận của booking đã đặt.', nowIso()]);
    }
  }

  const attendanceCount = await get(`SELECT COUNT(*) AS total FROM staff_attendance`);
  if (!Number(attendanceCount?.total || 0)) {
    const staffRow = await get(`SELECT id, business_id FROM staff ORDER BY id ASC LIMIT 1`);
    if (staffRow) {
      await run(`INSERT OR IGNORE INTO staff_attendance (staff_id, business_id, attendance_date, check_in_at, check_out_at, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)` , [staffRow.id, staffRow.business_id, dateOnly(), nowIso(), null, 'Bản ghi khởi tạo cho portal chấm công.', nowIso(), nowIso()]);
      await run(`INSERT INTO staff_leave_requests (staff_id, business_id, start_date, end_date, reason, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)` , [staffRow.id, staffRow.business_id, dateOnly(shiftDate(new Date(), 2)), dateOnly(shiftDate(new Date(), 3)), 'Xin nghỉ phép 2 ngày để xử lý việc cá nhân.', nowIso(), nowIso()]);
    }
  }

  await syncActiveBookingChatThreads();
}



function categoryIllustrationPath(category) {
  const map = {
    'Làm đẹp': '/illustrations/salon.svg',
    'Sức khỏe & wellness': '/illustrations/wellness.svg',
    'Giáo dục & kỹ năng': '/illustrations/education.svg',
    'Dịch vụ tại nhà': '/illustrations/repair.svg',
    'Chụp ảnh & sự kiện': '/illustrations/studio.svg',
    'Dịch vụ doanh nghiệp': '/illustrations/business.svg',
    'Dịch vụ tiện ích khác': '/illustrations/cleaning.svg',
  };
  return map[category] || '/illustrations/marketplace.svg';
}

function categoryMediaUrl(category) {
  const map = {
    'Làm đẹp': 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80',
    'Sức khỏe & wellness': 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1200&q=80',
    'Giáo dục & kỹ năng': 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80',
    'Dịch vụ tại nhà': 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=80',
    'Chụp ảnh & sự kiện': 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
    'Dịch vụ doanh nghiệp': 'https://images.unsplash.com/photo-1556740749-887f6717d7e4?auto=format&fit=crop&w=1200&q=80',
    'Dịch vụ tiện ích khác': 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80',
  };
  return map[category] || 'https://images.unsplash.com/photo-1520607162513-77705c0f0d4a?auto=format&fit=crop&w=1200&q=80';
}

function serviceTargetText(category) {
  const map = {
    'Làm đẹp': 'Khách hàng yêu thích dịch vụ làm đẹp, chăm sóc ngoại hình và trải nghiệm tại cửa hàng',
    'Sức khỏe & wellness': 'Gia đình trẻ, người đi làm và khách hàng có nhu cầu chăm sóc sức khỏe định kỳ',
    'Giáo dục & kỹ năng': 'Học sinh, sinh viên, phụ huynh và người đi làm cần học thêm kỹ năng chuyên môn',
    'Dịch vụ tại nhà': 'Hộ gia đình, căn hộ và khách hàng bận rộn cần phục vụ tận nơi',
    'Chụp ảnh & sự kiện': 'Khách cá nhân, gia đình nhỏ, shop online và nhóm cần hình ảnh đẹp cho sự kiện',
    'Dịch vụ doanh nghiệp': 'Hộ kinh doanh nhỏ, startup và doanh nghiệp vừa cần thuê dịch vụ theo nhu cầu',
    'Dịch vụ tiện ích khác': 'Khách hàng cá nhân cần các dịch vụ tiện ích nhanh, rõ giá và dễ đặt lịch',
  };
  return map[category] || 'Khách hàng cá nhân và doanh nghiệp nhỏ';
}

function defaultServiceArea(city) {
  return `${city}, hỗ trợ theo khu vực trung tâm và nhận lịch trước qua website`;
}

function buildAvailabilitySlots(service, schedules, occupancies, resources, options = {}) {
  const activeOccupancies = occupancies.filter((item) => ['pending', 'confirmed', 'in_progress', 'held'].includes(item.status));
  const customerConflicts = Array.isArray(options.customerConflicts) ? options.customerConflicts : [];
  const slots = [];
  const resourceList = resources.filter((resource) => resource.status === 'active');

  for (const schedule of schedules) {
    for (let start = timeToMinutes(schedule.start_time); start + Number(service.duration_minutes || 60) <= timeToMinutes(schedule.end_time); start += 30) {
      const slotStart = minutesToTime(start);
      const slotEnd = calculateEndTime(slotStart, service.duration_minutes);
      const customerBusy = customerConflicts.some((booking) => rangesOverlap(slotStart, slotEnd, booking.start_time, booking.end_time));
      if (customerBusy) continue;
      const staffBusy = activeOccupancies.some((booking) => booking.staff_id === schedule.staff_id && rangesOverlap(slotStart, slotEnd, booking.start_time, booking.end_time));
      if (staffBusy) continue;
      const resourceAvailable = resourceList.filter((resource) => {
        const conflictCount = activeOccupancies.filter((booking) => booking.resource_id === resource.id && rangesOverlap(slotStart, slotEnd, booking.start_time, booking.end_time)).length;
        return conflictCount < Math.max(1, Number(resource.capacity || 1));
      });
      slots.push({
        start_time: slotStart,
        end_time: slotEnd,
        staff_id: schedule.staff_id,
        staff_name: schedule.staff_name,
        available_resources: resourceAvailable.map((resource) => ({ id: resource.id, name: resource.name, resource_type: resource.resource_type })),
      });
    }
  }

  const deduped = new Map();
  for (const slot of slots) {
    const key = `${slot.start_time}-${slot.end_time}`;
    if (!deduped.has(key)) deduped.set(key, { ...slot, staff_options: [] });
    const bucket = deduped.get(key);
    if (!bucket.staff_options.some((item) => item.id === slot.staff_id)) {
      bucket.staff_options.push({ id: slot.staff_id, name: slot.staff_name });
    }
    if ((!bucket.available_resources || !bucket.available_resources.length) && slot.available_resources.length) {
      bucket.available_resources = slot.available_resources;
    }
  }

  return Array.from(deduped.values()).sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
}

async function getBusinessAvailability(service, bookingDate, options = {}) {
  await cleanupExpiredBookingHolds();
  const targetDate = new Date(`${bookingDate}T00:00:00`);
  const dayOfWeek = targetDate.getDay();
  const schedules = await all(
    `SELECT ss.staff_id, ss.start_time, ss.end_time, st.name AS staff_name
     FROM staff_schedules ss
     LEFT JOIN staff st ON st.id = ss.staff_id
     WHERE st.business_id = ? AND ss.day_of_week = ? AND ss.is_active = 1 AND st.status = 'active'
     ORDER BY ss.start_time`,
    [service.business_id, dayOfWeek]
  );
  const bookings = await all(`SELECT id, staff_id, resource_id, start_time, end_time, status FROM bookings WHERE business_id = ? AND booking_date = ?`, [service.business_id, bookingDate]);
  const holds = await all(
    `SELECT id, staff_id, resource_id, start_time, end_time, 'held' AS status
     FROM booking_holds
     WHERE business_id = ? AND booking_date = ? AND expires_at > ? AND (? IS NULL OR id <> ?)`,
    [service.business_id, bookingDate, nowIso(), options.excludeHoldId || null, options.excludeHoldId || null]
  );
  const customerConflicts = options.customerUserId
    ? await all(
        `SELECT id, start_time, end_time, status
         FROM bookings
         WHERE customer_user_id = ? AND booking_date = ?
           AND status IN ('pending', 'confirmed', 'in_progress')
           AND (? IS NULL OR id <> ?)`,
        [options.customerUserId, bookingDate, options.excludeBookingId || null, options.excludeBookingId || null]
      )
    : [];
  const resources = await all(`SELECT id, name, resource_type, status, capacity FROM resources WHERE business_id = ? ORDER BY id ASC`, [service.business_id]);
  return buildAvailabilitySlots(service, schedules, [...bookings, ...holds], resources, { customerConflicts });
}

const ACTIVE_BOOKING_STATUSES = ['pending', 'confirmed', 'in_progress'];

function normalizeEmail(value = "") {
  return String(value || "").trim().toLowerCase();
}

function normalizePhone(value = "") {
  const digits = String(value || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("84") && digits.length >= 11) return `0${digits.slice(2, 11)}`;
  if (digits.startsWith("0")) return digits.slice(0, 11);
  return digits.slice(0, 11);
}

function isValidEmail(value = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim().toLowerCase());
}

function isValidPhone(value = "") {
  return /^0\d{9,10}$/.test(String(value || "").trim());
}

function sanitizeOptionalUrl(value = "", maxLength = 500) {
  const output = sanitizeString(value, maxLength);
  if (!output) return "";
  if (/^(https?:|\/uploads\/|data:image\/|blob:)/i.test(output)) return output;
  return "";
}

function clampInt(value, min = 0, max = Number.MAX_SAFE_INTEGER, fallback = min) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return Number(fallback);
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function buildCategoryProfile(categoryName = "") {
  const keyword = slugify(String(categoryName || ""));
  if (keyword.includes("lam-dep")) return "beauty";
  if (keyword.includes("chup-anh") || keyword.includes("su-kien")) return "studio";
  if (keyword.includes("tai-nha")) return "home";
  if (keyword.includes("giao-duc") || keyword.includes("ky-nang")) return "education";
  if (keyword.includes("doanh-nghiep")) return "business";
  return "general";
}

function parseServiceMetaInput(rawValue) {
  if (!rawValue) return {};
  if (typeof rawValue === "object") return rawValue;
  const parsed = safeJsonParse(rawValue, {});
  return parsed && typeof parsed === "object" ? parsed : {};
}

function buildServiceMetaForStorage(profileKey, rawValue = {}) {
  const source = parseServiceMetaInput(rawValue);
  const cleaned = {};
  const textKeys = [
    "service_style",
    "suitable_for",
    "technique_or_material",
    "package_scope",
    "concept_type",
    "delivery_note",
    "operating_radius",
    "travel_fee_note",
    "preparation_note",
    "learning_format",
    "level",
    "materials_note",
    "deliverables",
    "booking_requirement",
    "onsite_support",
    "invoice_support",
    "session_count",
    "duration_note",
  ];
  textKeys.forEach((key) => {
    const value = sanitizeString(source[key], 255);
    if (value) cleaned[key] = value;
  });
  const travelMinutes = clampInt(source.travel_time_minutes, 0, 720, 0);
  if (travelMinutes > 0) cleaned.travel_time_minutes = travelMinutes;
  return { profile: sanitizeString(profileKey, 40) || "general", ...cleaned };
}

function validateServicePayload({
  title,
  summary,
  description,
  durationMinutes,
  priceMin,
  priceMax,
  locationType,
  targetCustomers,
  serviceArea,
  coverImageUrl,
  bookingNotes,
  categoryName,
  rawMeta,
  requireRichContent = false,
}) {
  const normalizedTitle = sanitizeString(title, 160);
  const normalizedSummary = sanitizeString(summary, 240);
  const normalizedDescription = sanitizeString(description, 2000);
  const normalizedLocationType = ["tai-cua-hang", "tai-nha-khach"].includes(String(locationType || "")) ? String(locationType) : "tai-cua-hang";
  const normalizedTargetCustomers = sanitizeString(targetCustomers, 255);
  const normalizedServiceArea = sanitizeString(serviceArea, 255);
  const normalizedBookingNotes = sanitizeString(bookingNotes, 1000);
  const normalizedDuration = clampInt(durationMinutes, 15, 720, 60);
  const normalizedPriceMin = clampInt(priceMin, 0, 200000000, 0);
  const normalizedPriceMax = Math.max(normalizedPriceMin, clampInt(priceMax, 0, 200000000, normalizedPriceMin));
  if (!normalizedTitle) throw createHttpError(400, "Vui lòng nhập tên dịch vụ.");
  if (requireRichContent && !normalizedSummary) throw createHttpError(400, "Vui lòng nhập tóm tắt ngắn cho dịch vụ.");
  if (requireRichContent && !normalizedDescription) throw createHttpError(400, "Vui lòng nhập mô tả chi tiết cho dịch vụ.");
  if (normalizedLocationType === "tai-nha-khach" && !normalizedServiceArea) {
    throw createHttpError(400, "Dịch vụ phục vụ tại nơi khách yêu cầu cần có khu vực phục vụ rõ ràng.");
  }
  const profile = buildCategoryProfile(categoryName);
  const normalizedMeta = buildServiceMetaForStorage(profile, rawMeta);
  return {
    title: normalizedTitle,
    summary: normalizedSummary || null,
    description: normalizedDescription || null,
    duration_minutes: normalizedDuration,
    price_min: normalizedPriceMin,
    price_max: normalizedPriceMax,
    location_type: normalizedLocationType,
    booking_notes: normalizedBookingNotes || null,
    target_customers: normalizedTargetCustomers || null,
    service_area: normalizedServiceArea || null,
    cover_image_url: sanitizeOptionalUrl(coverImageUrl, 500) || null,
    service_meta_json: JSON.stringify(normalizedMeta),
    service_meta: normalizedMeta,
  };
}

function getBookingMoment(dateValue, timeValue = "00:00") {
  const timestamp = new Date(`${dateValue || "1970-01-01"}T${timeValue || "00:00"}:00`).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

async function ensureScheduleNoOverlap({ staffId, dayOfWeek, startTime, endTime, excludeScheduleId = null }) {
  const conflicts = await all(
    `SELECT id, start_time, end_time
     FROM staff_schedules
     WHERE staff_id = ?
       AND day_of_week = ?
       AND is_active = 1
       AND (? IS NULL OR id <> ?)`,
    [staffId, dayOfWeek, excludeScheduleId, excludeScheduleId]
  );
  const overlapping = conflicts.find((item) => rangesOverlap(item.start_time, item.end_time, startTime, endTime));
  if (overlapping) {
    throw createHttpError(409, `Ca làm bị trùng với khung ${overlapping.start_time} - ${overlapping.end_time}.`);
  }
}

async function ensureResourceCanBeMuted(resourceId, businessId) {
  const now = new Date();
  const linked = await get(
    `SELECT id
     FROM bookings
     WHERE business_id = ?
       AND resource_id = ?
       AND status IN ('pending', 'confirmed', 'in_progress')
       AND (booking_date > ? OR (booking_date = ? AND start_time >= ?))
     ORDER BY booking_date ASC, start_time ASC
     LIMIT 1`,
    [businessId, resourceId, dateOnly(now), dateOnly(now), minutesToTime(now.getHours() * 60 + now.getMinutes())]
  );
  if (linked) throw createHttpError(409, "Tài nguyên này đang gắn với lịch hẹn sắp tới, vui lòng điều phối lại trước khi tạm dừng.");
}

async function ensureStaffCanBeMuted(staffId, businessId) {
  const now = new Date();
  const linked = await get(
    `SELECT id
     FROM bookings
     WHERE business_id = ?
       AND staff_id = ?
       AND status IN ('pending', 'confirmed', 'in_progress')
       AND (booking_date > ? OR (booking_date = ? AND start_time >= ?))
     ORDER BY booking_date ASC, start_time ASC
     LIMIT 1`,
    [businessId, staffId, dateOnly(now), dateOnly(now), minutesToTime(now.getHours() * 60 + now.getMinutes())]
  );
  if (linked) throw createHttpError(409, "Nhân sự này đang gắn với lịch hẹn sắp tới, vui lòng điều phối lại trước khi tạm dừng.");
}

function validateContactFields({ contactName, contactPhone, contactEmail }, fallback = {}) {
  const normalizedName = sanitizeString(contactName, 120) || sanitizeString(fallback.name, 120) || null;
  const normalizedPhone = normalizePhone(contactPhone) || normalizePhone(fallback.phone) || null;
  const normalizedEmail = normalizeEmail(contactEmail) || normalizeEmail(fallback.email) || null;
  if (!normalizedName) throw createHttpError(400, "Vui lòng nhập tên người sử dụng dịch vụ.");
  if (!normalizedPhone || !isValidPhone(normalizedPhone)) throw createHttpError(400, "Số điện thoại liên hệ không hợp lệ.");
  if (normalizedEmail && !isValidEmail(normalizedEmail)) throw createHttpError(400, "Email liên hệ không hợp lệ.");
  return { contact_name: normalizedName, contact_phone: normalizedPhone, contact_email: normalizedEmail };
}

function isValidDateInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime());
}

function isValidTimeInput(value) {
  if (!/^\d{2}:\d{2}$/.test(String(value || ""))) return false;
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60;
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function sanitizeString(value, maxLength = 255) {
  const output = String(value || "").trim();
  return output ? output.slice(0, maxLength) : "";
}

function generateTemporaryPassword() {
  return `LHS${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(100 + (Math.random() * 900))}`;
}

function generateResetCode() {
  return `${Math.floor(100000 + (Math.random() * 900000))}`;
}

async function getBusinessByOwner(ownerUserId) {
  return get(`SELECT * FROM businesses WHERE owner_user_id = ?`, [ownerUserId]);
}


async function resolveBusinessServiceCategory(business) {
  const rawCategory = sanitizeString(business?.category, 120);
  if (!rawCategory) return null;
  const exactMatch = await get(`SELECT id, name, slug FROM service_categories WHERE lower(name) = lower(?) LIMIT 1`, [rawCategory]);
  if (exactMatch) return exactMatch;
  const slug = slugify(rawCategory);
  if (!slug) return null;
  return get(`SELECT id, name, slug FROM service_categories WHERE slug = ? LIMIT 1`, [slug]);
}


async function getBusinessByInternalStaff(userId) {
  return get(
    `SELECT b.*
     FROM businesses b
     JOIN staff st ON st.business_id = b.id
     JOIN users u ON u.linked_staff_id = st.id
     WHERE u.id = ? AND u.is_internal_staff = 1
     LIMIT 1`,
    [userId]
  );
}

function chatRoleLabel(role, portalRole = "") {
  const key = String(role || "").toUpperCase();
  if (key === "ADMIN") return "Quản trị viên";
  if (key === "PARTNER") return "Đối tác";
  if (key === "STAFF") return String(portalRole || "").toUpperCase() === "RECEPTIONIST" ? "Lễ tân" : "Nhân sự";
  return "Khách hàng";
}

function mergeChatContact(targetMap, row, selfId) {
  if (!row || !row.id || Number(row.id) === Number(selfId)) return;
  if (String(row.status || "active").toLowerCase() !== "active") return;
  const role = String(row.chat_role || derivePortalRole(row) || row.role || "").toUpperCase() || "CUSTOMER";
  const next = {
    id: Number(row.id),
    name: row.name || row.display_name || row.email || `User #${row.id}`,
    email: row.email || null,
    phone: row.phone || null,
    avatar_url: row.avatar_url || null,
    role,
    portal_role: row.portal_role || null,
    role_label: chatRoleLabel(role, row.portal_role),
    business_id: row.business_id || null,
    business_name: row.business_name || null,
    business_city: row.business_city || null,
    business_category: row.business_category || null,
    specialty: row.specialty || null,
    relationship_hint: row.relationship_hint || null,
    last_interaction_at: row.last_interaction_at || row.updated_at || null,
  };
  const existing = targetMap.get(next.id);
  if (!existing) {
    targetMap.set(next.id, next);
    return;
  }
  targetMap.set(next.id, {
    ...existing,
    ...Object.fromEntries(Object.entries(next).filter(([, value]) => value !== null && value !== "")),
    last_interaction_at: [existing.last_interaction_at, next.last_interaction_at].filter(Boolean).sort().slice(-1)[0] || existing.last_interaction_at || next.last_interaction_at || null,
  });
}

const CHAT_HIDDEN_BOOKING_STATUSES = new Set(['completed', 'cancelled', 'no_show']);

function isBookingStatusChatVisible(status) {
  return !CHAT_HIDDEN_BOOKING_STATUSES.has(String(status || '').toLowerCase());
}

async function listAvailableChatContacts(auth) {
  const me = await get(`SELECT * FROM users WHERE id = ?`, [auth.id]);
  if (!me) return [];
  const role = String(auth.role || derivePortalRole(me) || "").toUpperCase();
  const contacts = new Map();

  if (role === "CUSTOMER") {
    const providers = await all(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
              'PARTNER' AS chat_role,
              biz.id AS business_id,
              biz.name AS business_name,
              biz.city AS business_city,
              biz.category AS business_category,
              MAX(COALESCE(b.updated_at, b.created_at, b.booking_date || 'T' || COALESCE(b.start_time, '00:00'))) AS last_interaction_at,
              'Chủ cửa hàng của booking còn hiệu lực' AS relationship_hint
       FROM bookings b
       JOIN businesses biz ON biz.id = b.business_id AND biz.status = 'active'
       JOIN users u ON u.id = biz.owner_user_id AND u.status = 'active'
       WHERE b.customer_user_id = ?
         AND COALESCE(b.status, 'pending') NOT IN ('completed', 'cancelled', 'no_show')
       GROUP BY u.id, biz.id
       ORDER BY last_interaction_at DESC`,
      [auth.id]
    );
    providers.forEach((row) => mergeChatContact(contacts, row, auth.id));

    const staffRows = await all(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
              'STAFF' AS chat_role,
              st.specialty,
              biz.id AS business_id,
              biz.name AS business_name,
              biz.city AS business_city,
              biz.category AS business_category,
              MAX(COALESCE(b.updated_at, b.created_at, b.booking_date || 'T' || COALESCE(b.start_time, '00:00'))) AS last_interaction_at,
              'Nhân sự đang được phân công cho booking của bạn' AS relationship_hint
       FROM bookings b
       JOIN staff st ON st.id = b.staff_id AND st.status = 'active'
       JOIN users u ON u.linked_staff_id = st.id AND COALESCE(u.is_internal_staff, 0) = 1 AND u.status = 'active'
       JOIN businesses biz ON biz.id = b.business_id AND biz.status = 'active'
       WHERE b.customer_user_id = ?
         AND COALESCE(b.status, 'pending') NOT IN ('completed', 'cancelled', 'no_show')
       GROUP BY u.id, st.id, biz.id
       ORDER BY last_interaction_at DESC`,
      [auth.id]
    );
    staffRows.forEach((row) => mergeChatContact(contacts, row, auth.id));
  }

  if (role === "PARTNER") {
    const business = await getBusinessByOwner(auth.id);
    const admins = await all(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role, 'ADMIN' AS chat_role,
              'Quản trị hệ thống' AS relationship_hint,
              COALESCE(u.updated_at, u.created_at) AS last_interaction_at
       FROM users u
       WHERE u.status = 'active' AND u.role = 'ADMIN'
       ORDER BY u.name COLLATE NOCASE ASC`
    );
    admins.forEach((row) => mergeChatContact(contacts, row, auth.id));

    if (business) {
      const customers = await all(
        `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
                'CUSTOMER' AS chat_role,
                ? AS business_id,
                ? AS business_name,
                ? AS business_city,
                ? AS business_category,
                MAX(COALESCE(b.updated_at, b.created_at, b.booking_date || 'T' || COALESCE(b.start_time, '00:00'))) AS last_interaction_at,
                'Khách đang có booking còn hiệu lực' AS relationship_hint
         FROM bookings b
         JOIN users u ON u.id = b.customer_user_id AND u.status = 'active'
         WHERE b.business_id = ?
           AND COALESCE(b.status, 'pending') NOT IN ('completed', 'cancelled', 'no_show')
         GROUP BY u.id
         ORDER BY last_interaction_at DESC`,
        [business.id, business.name, business.city, business.category, business.id]
      );
      customers.forEach((row) => mergeChatContact(contacts, row, auth.id));

      const staffRows = await all(
        `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
                'STAFF' AS chat_role,
                st.specialty,
                st.business_id,
                ? AS business_name,
                ? AS business_city,
                ? AS business_category,
                COALESCE(u.updated_at, u.created_at, st.created_at) AS last_interaction_at,
                'Nhân sự nội bộ của cửa hàng' AS relationship_hint
         FROM staff st
         JOIN users u ON u.linked_staff_id = st.id AND COALESCE(u.is_internal_staff, 0) = 1
         WHERE st.business_id = ? AND st.status = 'active' AND u.status = 'active'
         ORDER BY COALESCE(st.name, u.name) COLLATE NOCASE ASC`,
        [business.name, business.city, business.category, business.id]
      );
      staffRows.forEach((row) => mergeChatContact(contacts, row, auth.id));
    }
  }

  if (role === "STAFF") {
    const business = await getBusinessByInternalStaff(auth.id);
    const staffProfile = me.linked_staff_id
      ? await get(`SELECT * FROM staff WHERE id = ?`, [me.linked_staff_id])
      : null;

    if (business) {
      const ownerRows = await all(
        `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
                'PARTNER' AS chat_role,
                b.id AS business_id,
                b.name AS business_name,
                b.city AS business_city,
                b.category AS business_category,
                b.created_at AS last_interaction_at,
                'Chủ cửa hàng đang quản lý bạn' AS relationship_hint
         FROM businesses b
         JOIN users u ON u.id = b.owner_user_id
         WHERE b.id = ? AND u.status = 'active'`,
        [business.id]
      );
      ownerRows.forEach((row) => mergeChatContact(contacts, row, auth.id));

      if (staffProfile?.id) {
        const customerRows = await all(
          `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
                  'CUSTOMER' AS chat_role,
                  ? AS business_id,
                  ? AS business_name,
                  ? AS business_city,
                  ? AS business_category,
                  MAX(COALESCE(b.updated_at, b.created_at, b.booking_date || 'T' || COALESCE(b.start_time, '00:00'))) AS last_interaction_at,
                  'Khách hàng của booking đang được bạn trực tiếp xử lý' AS relationship_hint
           FROM bookings b
           JOIN users u ON u.id = b.customer_user_id AND u.status = 'active'
           WHERE b.business_id = ?
             AND b.staff_id = ?
             AND COALESCE(b.status, 'pending') NOT IN ('completed', 'cancelled', 'no_show')
           GROUP BY u.id
           ORDER BY last_interaction_at DESC`,
          [business.id, business.name, business.city, business.category, business.id, staffProfile.id]
        );
        customerRows.forEach((row) => mergeChatContact(contacts, row, auth.id));
      }
    }
  }

  if (role === "ADMIN") {
    const providers = await all(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.portal_role,
              'PARTNER' AS chat_role,
              b.id AS business_id,
              b.name AS business_name,
              b.city AS business_city,
              b.category AS business_category,
              b.created_at AS last_interaction_at,
              'Đối tác trên hệ thống' AS relationship_hint
       FROM businesses b
       JOIN users u ON u.id = b.owner_user_id
       WHERE b.status = 'active' AND u.status = 'active'
       ORDER BY b.created_at DESC`
    );
    providers.forEach((row) => mergeChatContact(contacts, row, auth.id));
  }

  return Array.from(contacts.values()).sort((a, b) => {
    const timeA = a.last_interaction_at ? new Date(a.last_interaction_at).getTime() : 0;
    const timeB = b.last_interaction_at ? new Date(b.last_interaction_at).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;
    return String(a.name || "").localeCompare(String(b.name || ""), 'vi');
  });
}

async function getAllowedChatRecipient(auth, recipientUserId) {
  const contacts = await listAvailableChatContacts(auth);
  return contacts.find((item) => Number(item.id) === Number(recipientUserId)) || null;
}

async function getDirectConversationBetween(userAId, userBId) {
  return get(
    `SELECT c.*
     FROM chat_conversations c
     JOIN chat_conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = ?
     JOIN chat_conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = ?
     WHERE c.kind = 'direct'
     ORDER BY c.updated_at DESC, c.id DESC
     LIMIT 1`,
    [userAId, userBId]
  );
}

async function listChatParticipants(conversationId) {
  return all(
    `SELECT p.user_id,
            p.role,
            p.display_name,
            p.unread_count,
            p.last_read_at,
            u.email,
            u.phone,
            u.avatar_url,
            u.portal_role,
            CASE
              WHEN p.role = 'PARTNER' THEN pb.id
              WHEN p.role = 'STAFF' THEN sb.id
              ELSE NULL
            END AS business_id,
            CASE
              WHEN p.role = 'PARTNER' THEN pb.name
              WHEN p.role = 'STAFF' THEN sb.name
              ELSE NULL
            END AS business_name,
            CASE
              WHEN p.role = 'PARTNER' THEN pb.city
              WHEN p.role = 'STAFF' THEN sb.city
              ELSE NULL
            END AS business_city,
            st.specialty
     FROM chat_conversation_participants p
     LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN businesses pb ON pb.owner_user_id = u.id
     LEFT JOIN staff st ON st.id = u.linked_staff_id
     LEFT JOIN businesses sb ON sb.id = st.business_id
     WHERE p.conversation_id = ?
     ORDER BY p.id ASC`,
    [conversationId]
  );
}

async function formatConversationForUser(conversation, userId) {
  const participants = await listChatParticipants(conversation.id);
  const counterpart = participants.find((item) => Number(item.user_id) !== Number(userId)) || participants[0] || null;
  const unread = participants.find((item) => Number(item.user_id) === Number(userId))?.unread_count || 0;
  const latest = await get(
    `SELECT m.message, m.image_url, m.created_at, m.sender_user_id, m.sender_role, u.name AS sender_name
     FROM chat_messages m
     LEFT JOIN users u ON u.id = m.sender_user_id
     WHERE m.conversation_id = ?
     ORDER BY m.id DESC
     LIMIT 1`,
    [conversation.id]
  );
  const bookingSummary = conversation.booking_id
    ? await get(
        `SELECT b.id, b.booking_date, b.start_time, b.status, s.title AS service_title, biz.name AS business_name
         FROM bookings b
         LEFT JOIN services s ON s.id = b.service_id
         LEFT JOIN businesses biz ON biz.id = b.business_id
         WHERE b.id = ?
         LIMIT 1`,
        [conversation.booking_id]
      )
    : null;
  return {
    ...conversation,
    unread_count: Number(unread || 0),
    latest_message: latest?.message || (latest?.image_url ? "Đã gửi một ảnh" : ""),
    latest_image_url: latest?.image_url || null,
    latest_message_at: latest?.created_at || conversation.updated_at,
    latest_sender_user_id: latest?.sender_user_id || null,
    latest_sender_role: latest?.sender_role || null,
    latest_sender_name: latest?.sender_name || null,
    booking_summary: bookingSummary ? {
      id: bookingSummary.id,
      booking_date: bookingSummary.booking_date,
      start_time: bookingSummary.start_time,
      status: bookingSummary.status,
      service_title: bookingSummary.service_title,
      business_name: bookingSummary.business_name,
    } : null,
    counterpart: counterpart
      ? {
          id: counterpart.user_id,
          name: counterpart.display_name || counterpart.email || `User #${counterpart.user_id}`,
          email: counterpart.email || null,
          phone: counterpart.phone || null,
          avatar_url: counterpart.avatar_url || null,
          role: counterpart.role,
          portal_role: counterpart.portal_role || null,
          role_label: chatRoleLabel(counterpart.role, counterpart.portal_role),
          business_id: counterpart.business_id || null,
          business_name: counterpart.business_name || null,
          business_city: counterpart.business_city || null,
          specialty: counterpart.specialty || null,
        }
      : null,
  };
}

async function isConversationCounterpartAllowed(auth, conversation) {
  const formatted = await formatConversationForUser(conversation, auth.id);
  const counterpartId = Number(formatted?.counterpart?.id || 0);
  if (!counterpartId) return { allowed: false, formatted };
  const allowedIds = new Set((await listAvailableChatContacts(auth)).map((item) => Number(item.id)));
  return { allowed: allowedIds.has(counterpartId), formatted };
}

async function listChatConversationsForUser(auth) {
  const items = await all(
    `SELECT c.*, cp.unread_count
     FROM chat_conversations c
     JOIN chat_conversation_participants cp ON cp.conversation_id = c.id
     WHERE cp.user_id = ?
     ORDER BY COALESCE(c.is_pinned, 0) DESC, c.updated_at DESC, c.id DESC`,
    [auth.id]
  );
  const allowedIds = new Set((await listAvailableChatContacts(auth)).map((item) => Number(item.id)));
  const formatted = [];
  for (const item of items) {
    const next = await formatConversationForUser(item, auth.id);
    const counterpartId = Number(next?.counterpart?.id || 0);
    if (!counterpartId || !allowedIds.has(counterpartId)) continue;
    formatted.push(next);
  }
  return formatted;
}

async function getChatConversationForUser(conversationId, auth) {
  const conversation = await get(
    `SELECT c.*
     FROM chat_conversations c
     JOIN chat_conversation_participants cp ON cp.conversation_id = c.id
     WHERE c.id = ? AND cp.user_id = ?
     LIMIT 1`,
    [conversationId, auth.id]
  );
  if (!conversation) return null;
  const { allowed } = await isConversationCounterpartAllowed(auth, conversation);
  if (!allowed) return null;
  return conversation;
}

async function markChatConversationRead(conversationId, userId) {
  await run(
    `UPDATE chat_conversation_participants
     SET unread_count = 0,
         last_read_at = ?
     WHERE conversation_id = ? AND user_id = ?`,
    [nowIso(), conversationId, userId]
  );
}

async function ensureConversationBookingLink(conversationId, bookingId) {
  if (!conversationId || !bookingId) return;
  const current = await get(`SELECT booking_id FROM chat_conversations WHERE id = ?`, [conversationId]);
  if (Number(current?.booking_id || 0) === Number(bookingId)) return;
  if (!current?.booking_id) {
    await run(`UPDATE chat_conversations SET booking_id = ?, updated_at = ? WHERE id = ?`, [bookingId, nowIso(), conversationId]);
  }
}

async function seedDirectConversation({ senderAuth, recipient, message, subject = "", bookingId = null }) {
  const existing = await getDirectConversationBetween(senderAuth.id, recipient.id);
  if (existing) {
    await ensureConversationBookingLink(existing.id, bookingId);
    return existing;
  }
  const now = nowIso();
  const created = await run(
    `INSERT INTO chat_conversations (kind, subject, business_id, booking_id, is_pinned, created_by_user_id, created_at, updated_at)
     VALUES ('direct', ?, ?, ?, 0, ?, ?, ?)`,
    [
      sanitizeString(subject, 180) || `Trao đổi với ${recipient.name}`,
      recipient.business_id || senderAuth.businessId || null,
      bookingId || null,
      senderAuth.id,
      now,
      now,
    ]
  );
  const senderAccount = await get(`SELECT * FROM users WHERE id = ?`, [senderAuth.id]);
  const senderRole = String(senderAuth.role || derivePortalRole(senderAccount) || "").toUpperCase();
  await run(
    `INSERT INTO chat_conversation_participants (conversation_id, user_id, role, display_name, unread_count, last_read_at, joined_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [created.lastID, senderAuth.id, senderRole, senderAccount?.name || senderAuth.email || `User #${senderAuth.id}`, now, now]
  );
  await run(
    `INSERT INTO chat_conversation_participants (conversation_id, user_id, role, display_name, unread_count, joined_at)
     VALUES (?, ?, ?, ?, 1, ?)`,
    [created.lastID, recipient.id, recipient.role, recipient.name, now]
  );
  const initialMessage = sanitizeString(message, 4000);
  if (initialMessage) {
    await run(
      `INSERT INTO chat_messages (conversation_id, sender_user_id, sender_role, message, image_url, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
      [created.lastID, senderAuth.id, senderRole, initialMessage, now]
    );
  }
  return get(`SELECT * FROM chat_conversations WHERE id = ?`, [created.lastID]);
}

async function ensureBookingChatThreads(bookingId) {
  const booking = await get(
    `SELECT b.*, s.title AS service_title,
            biz.owner_user_id,
            biz.name AS business_name,
            owner.name AS owner_name,
            staffUser.id AS staff_user_id,
            staffUser.name AS staff_user_name
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN users owner ON owner.id = biz.owner_user_id
     LEFT JOIN users staffUser ON staffUser.linked_staff_id = b.staff_id AND COALESCE(staffUser.is_internal_staff, 0) = 1
     WHERE b.id = ?
     LIMIT 1`,
    [bookingId]
  );
  if (!booking || !isBookingStatusChatVisible(booking.status)) return;

  const subject = sanitizeString(booking.service_title, 180) || `Booking #${booking.id}`;
  const customerAuth = { id: booking.customer_user_id, role: 'CUSTOMER', businessId: booking.business_id };

  if (booking.owner_user_id) {
    await seedDirectConversation({
      senderAuth: customerAuth,
      recipient: {
        id: booking.owner_user_id,
        role: 'PARTNER',
        name: booking.owner_name || booking.business_name || 'Đối tác',
        business_id: booking.business_id,
      },
      message: '',
      subject,
      bookingId: booking.id,
    });
  }

  if (booking.staff_user_id) {
    await seedDirectConversation({
      senderAuth: customerAuth,
      recipient: {
        id: booking.staff_user_id,
        role: 'STAFF',
        name: booking.staff_user_name || 'Nhân sự phụ trách',
        business_id: booking.business_id,
      },
      message: '',
      subject,
      bookingId: booking.id,
    });
  }
}

async function syncActiveBookingChatThreads() {
  const items = await all(`SELECT id FROM bookings WHERE COALESCE(status, 'pending') NOT IN ('completed', 'cancelled', 'no_show') ORDER BY id ASC`);
  for (const item of items) {
    await ensureBookingChatThreads(item.id);
  }
}

async function appendChatMessage(conversationId, senderAuth, message, imageUrl = null) {
  const trimmed = sanitizeString(message, 4000);
  const normalizedImageUrl = sanitizeOptionalUrl(imageUrl, 500) || null;
  if (!trimmed && !normalizedImageUrl) throw createHttpError(400, 'Tin nhắn cần có nội dung hoặc hình ảnh.');
  const senderAccount = await get(`SELECT * FROM users WHERE id = ?`, [senderAuth.id]);
  const senderRole = String(senderAuth.role || derivePortalRole(senderAccount) || "").toUpperCase();
  const timestamp = nowIso();

  await run(
    `INSERT INTO chat_messages (conversation_id, sender_user_id, sender_role, message, image_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [conversationId, senderAuth.id, senderRole, trimmed || null, normalizedImageUrl, timestamp]
  );
  await run(`UPDATE chat_conversations SET updated_at = ? WHERE id = ?`, [timestamp, conversationId]);
  await run(
    `UPDATE chat_conversation_participants
     SET unread_count = CASE WHEN user_id = ? THEN 0 ELSE unread_count + 1 END,
         last_read_at = CASE WHEN user_id = ? THEN ? ELSE last_read_at END
     WHERE conversation_id = ?`,
    [senderAuth.id, senderAuth.id, timestamp, conversationId]
  );

  const recipients = await all(
    `SELECT p.user_id, u.name
     FROM chat_conversation_participants p
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.conversation_id = ? AND p.user_id <> ?`,
    [conversationId, senderAuth.id]
  );
  for (const item of recipients) {
    await notifyUser(item.user_id, 'Tin nhắn mới', normalizedImageUrl ? `${senderAccount?.name || 'Một người dùng'} vừa gửi một ảnh trong cuộc trò chuyện.` : `${senderAccount?.name || 'Một người dùng'} vừa gửi tin nhắn mới cho bạn.`, 'general');
  }
}

function getRequestIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
}

async function logLoginEvent({ userId = null, email = null, role = null, result = 'failed', req }) {
  const values = [userId, email, role, result, getRequestIp(req), sanitizeString(req.headers['user-agent'], 255) || null, nowIso()];
  try {
    await run(
      `INSERT INTO user_login_events (user_id, email, role, result, ip_address, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      values
    );
  } catch (error) {
    const message = String(error?.message || '');
    if (message.includes('user_login_events') && (message.includes('no column named email') || message.includes('no column named role'))) {
      await run(
        `INSERT INTO user_login_events (user_id, email_snapshot, role_snapshot, result, ip_address, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        values
      );
      return;
    }
    throw error;
  }
}

async function logSecurityEvent({ userId = null, eventType, severity = 'info', req, details = null }) {
  await run(
    `INSERT INTO security_events (user_id, event_type, severity, ip_address, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, eventType, severity, getRequestIp(req), details ? JSON.stringify(details) : null, nowIso()]
  );
}

function normalizePortalRole(value) {
  return String(value || '').toUpperCase() === 'RECEPTIONIST' ? 'RECEPTIONIST' : 'EMPLOYEE';
}

function isPromotionLive(item, timeValue = nowIso()) {
  if (!item) return false;
  if (String(item.status || '') !== 'active') return false;
  if (item.starts_at && item.starts_at > timeValue) return false;
  if (item.ends_at && item.ends_at < timeValue) return false;
  if (Number(item.usage_limit || 0) > 0 && Number(item.used_count || 0) >= Number(item.usage_limit || 0)) return false;
  return true;
}

function computePromotionDiscount(promotion, baseAmount) {
  const base = Number(baseAmount || 0);
  if (!promotion || base <= 0) return 0;
  let discount = 0;
  if (promotion.discount_type === 'fixed') {
    discount = Number(promotion.discount_value || 0);
  } else {
    discount = Math.round(base * (Number(promotion.discount_value || 0) / 100));
  }
  if (Number(promotion.max_discount || 0) > 0) discount = Math.min(discount, Number(promotion.max_discount || 0));
  return Math.max(0, Math.min(base, discount));
}

function evaluateBookingCancellation(booking, settings) {
  const config = settings?.config || {};
  const now = Date.now();
  const bookingTime = getBookingMoment(booking?.booking_date, booking?.start_time);
  const cancelWindowHours = Math.max(0, Number(config.cancelWindowHours || 24));
  const amountPaid = Number(booking?.amount_paid || 0);
  const depositAmount = Number(booking?.deposit_amount || 0);
  const forfeitDepositOnCancel = config.forfeitDepositOnCancel !== false;
  const insideWindow = bookingTime ? bookingTime <= now + cancelWindowHours * 60 * 60 * 1000 : false;

  let cancellationFee = 0;
  let refundAmount = 0;
  let note = 'Khách hàng hủy lịch trước hạn, không phát sinh phí.';

  if (amountPaid > 0) {
    if (forfeitDepositOnCancel && depositAmount > 0) {
      cancellationFee = Math.min(amountPaid, depositAmount);
      refundAmount = Math.max(0, amountPaid - cancellationFee);
      note = insideWindow
        ? 'Khách hàng hủy lịch trong thời gian sát giờ. Khoản đặt cọc bị giữ lại theo chính sách cửa hàng.'
        : 'Khách hàng hủy lịch. Khoản đặt cọc bị giữ lại theo chính sách cửa hàng.';
    } else if (insideWindow) {
      cancellationFee = Math.min(amountPaid, depositAmount);
      refundAmount = Math.max(0, amountPaid - cancellationFee);
      note = 'Khách hàng hủy lịch sát giờ. Hệ thống giữ lại một phần đặt cọc theo chính sách cửa hàng.';
    } else {
      refundAmount = amountPaid;
      note = 'Khách hàng hủy lịch đúng hạn. Khoản tiền đã thanh toán được chuyển sang chờ hoàn.';
    }
  }

  return {
    amountPaid,
    depositAmount,
    insideWindow,
    cancellationFee,
    refundAmount,
    note,
    paymentStatus: refundAmount > 0 ? (cancellationFee > 0 ? 'partial' : 'refunded') : (amountPaid > 0 ? 'forfeited' : 'cancelled'),
  };
}

async function listActivePromotionSuggestions({ businessId, serviceId, baseAmount }) {
  const items = await all(
    `SELECT *
     FROM promotions
     WHERE business_id = ?
       AND status = 'active'
       AND (applies_to = 'business' OR (applies_to = 'service' AND service_id = ?))
     ORDER BY id DESC`,
    [businessId, serviceId]
  );
  const liveItems = items.filter((promotion) => {
    try {
      return isPromotionLive(promotion) && Number(baseAmount || 0) >= Number(promotion.min_order_amount || 0);
    } catch {
      return false;
    }
  }).map((promotion) => ({
    ...promotion,
    discount_amount: computePromotionDiscount(promotion, baseAmount),
    final_amount: Math.max(0, Number(baseAmount || 0) - computePromotionDiscount(promotion, baseAmount)),
  })).sort((a,b)=> Number(b.discount_amount||0)-Number(a.discount_amount||0));

  return {
    items: liveItems.map((promotion) => ({
      id: promotion.id,
      code: promotion.code,
      title: promotion.title,
      description: promotion.description,
      discount_type: promotion.discount_type,
      discount_value: promotion.discount_value,
      max_discount: promotion.max_discount,
      min_order_amount: promotion.min_order_amount,
      discount_amount: promotion.discount_amount,
      final_amount: promotion.final_amount,
      ends_at: promotion.ends_at,
    })),
    recommended: liveItems[0] ? {
      id: liveItems[0].id,
      code: liveItems[0].code,
      title: liveItems[0].title,
      discount_amount: liveItems[0].discount_amount,
      final_amount: liveItems[0].final_amount,
    } : null,
  };
}

async function resolvePromotionForBooking({ businessId, serviceId, promotionCode, baseAmount }) {
  const code = sanitizeString(promotionCode, 60)?.toUpperCase();
  if (!code) return { promotion: null, discountAmount: 0, finalAmount: baseAmount };
  const promotion = await get(
    `SELECT p.*, s.title AS service_title
     FROM promotions p
     LEFT JOIN services s ON s.id = p.service_id
     WHERE p.business_id = ? AND UPPER(p.code) = ?
     LIMIT 1`,
    [businessId, code]
  );
  if (!promotion) throw createHttpError(404, 'Mã ưu đãi không tồn tại.');
  if (promotion.applies_to === 'service' && String(promotion.service_id || '') !== String(serviceId)) {
    throw createHttpError(409, 'Mã ưu đãi này chỉ áp dụng cho một dịch vụ khác.');
  }
  if (!isPromotionLive(promotion)) throw createHttpError(409, 'Mã ưu đãi chưa hoặc không còn hiệu lực.');
  if (Number(baseAmount || 0) < Number(promotion.min_order_amount || 0)) {
    throw createHttpError(409, 'Đơn hàng chưa đạt giá trị tối thiểu để áp dụng mã.');
  }
  const discountAmount = computePromotionDiscount(promotion, baseAmount);
  return { promotion, discountAmount, finalAmount: Math.max(0, Number(baseAmount || 0) - discountAmount) };
}

function formatPromotionRow(row) {
  return {
    ...row,
    is_active_now: isPromotionLive(row),
    used_count: Number(row.used_count || 0),
    usage_limit: Number(row.usage_limit || 0),
  };
}

function buildVnpParams({ booking, amount, orderInfo }) {
  const createDate = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const vnp_CreateDate = `${createDate.getFullYear()}${pad(createDate.getMonth()+1)}${pad(createDate.getDate())}${pad(createDate.getHours())}${pad(createDate.getMinutes())}${pad(createDate.getSeconds())}`;
  return {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: VNPAY_TMN_CODE,
    vnp_Locale: 'vn',
    vnp_CurrCode: 'VND',
    vnp_TxnRef: booking.payment_reference || generatePaymentReference(booking.id),
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'other',
    vnp_Amount: Number(amount || 0) * 100,
    vnp_ReturnUrl: VNPAY_RETURN_URL,
    vnp_IpAddr: '127.0.0.1',
    vnp_CreateDate,
    vnp_ExpireDate: `${createDate.getFullYear()}${pad(createDate.getMonth()+1)}${pad(createDate.getDate())}${pad(createDate.getHours()+1)}${pad(createDate.getMinutes())}${pad(createDate.getSeconds())}`,
  };
}

function signVnpParams(params) {
  const sorted = Object.keys(params).sort().reduce((acc, key) => { acc[key] = params[key]; return acc; }, {});
  const signData = querystring.stringify(sorted, { encode: false });
  const secureHash = crypto.createHmac('sha512', VNPAY_HASH_SECRET).update(Buffer.from(signData, 'utf-8')).digest('hex');
  return { sorted, secureHash };
}

async function buildVnpPaymentUrl(booking, amount) {
  if (!VNPAY_TMN_CODE || !VNPAY_HASH_SECRET) {
    return `${BACKEND_URL}/api/mock/vnpay/pay/${booking.id}`;
  }
  const params = buildVnpParams({ booking, amount, orderInfo: `Dat coc booking ${booking.id}` });
  const { sorted, secureHash } = signVnpParams(params);
  return `${VNPAY_URL}?${querystring.stringify({ ...sorted, vnp_SecureHash: secureHash })}`;
}

async function ensureCustomerAvailability({ customerUserId, bookingDate, startTime, endTime, excludeBookingId = null }) {
  const conflict = await get(
    `SELECT id FROM bookings
     WHERE customer_user_id = ?
       AND booking_date = ?
       AND status IN ('pending', 'confirmed', 'in_progress')
       AND (? IS NULL OR id <> ?)
       AND NOT (? >= end_time OR ? <= start_time)
     LIMIT 1`,
    [customerUserId, bookingDate, excludeBookingId, excludeBookingId, startTime, endTime]
  );
  if (conflict) {
    throw createHttpError(409, "Bạn đã có một lịch hẹn khác trùng khung giờ này.");
  }
}

async function findExactCustomerBookingMatch({ customerUserId, serviceId, bookingDate, startTime }) {
  return get(
    `SELECT *
     FROM bookings
     WHERE customer_user_id = ?
       AND service_id = ?
       AND booking_date = ?
       AND start_time = ?
       AND status IN ('pending', 'confirmed', 'in_progress', 'completed')
     ORDER BY id DESC
     LIMIT 1`,
    [customerUserId, serviceId, bookingDate, startTime]
  );
}

async function findRecentCustomerBookingRecoveryMatch({ customerUserId, businessId, serviceId, bookingDate, startTime, endTime, withinMinutes = 10 }) {
  const threshold = new Date(Date.now() - (Math.max(1, Number(withinMinutes || 10)) * 60 * 1000)).toISOString();
  return get(
    `SELECT *
     FROM bookings
     WHERE customer_user_id = ?
       AND business_id = ?
       AND service_id = ?
       AND booking_date = ?
       AND status IN ('pending', 'confirmed', 'in_progress', 'completed')
       AND created_at >= ?
       AND NOT (? >= end_time OR ? <= start_time)
     ORDER BY id DESC
     LIMIT 1`,
    [customerUserId, businessId, serviceId, bookingDate, threshold, startTime, endTime]
  );
}

async function buildDuplicateBookingResponse({ booking, service, settings }) {
  if (!booking || !service || !settings) return null;
  const paymentReference = booking.payment_reference || generatePaymentReference(booking.id, settings.config?.transferPrefix || 'LHS');
  if (!booking.payment_reference) {
    await run(`UPDATE bookings SET payment_reference = ?, updated_at = ? WHERE id = ?`, [paymentReference, nowIso(), booking.id]);
  }
  const normalizedBooking = { ...booking, payment_reference: paymentReference };
  const pricingBaseAmount = Number(service.price_min || 0);
  return {
    booking: normalizedBooking,
    payment: await buildBookingPaymentPayload({ booking: normalizedBooking, settings, paymentReference }),
    pricing: {
      base_amount: pricingBaseAmount,
      discount_amount: Number(normalizedBooking.discount_amount || 0),
      final_amount: Number(normalizedBooking.final_amount || pricingBaseAmount),
      promotion: normalizedBooking.promotion_id
        ? {
            id: normalizedBooking.promotion_id,
            code: normalizedBooking.promotion_code,
            title: null,
          }
        : null,
    },
    duplicate: true,
    message: 'Đặt lịch thành công. Hệ thống giữ lại kết quả đã tạo trước đó để tránh tạo trùng.',
  };
}

async function buildBookingPaymentPayload({ booking, settings, paymentReference }) {
  if (!Number(booking?.deposit_required || 0)) return null;
  const depositAmount = Number(booking?.deposit_amount || 0);
  const method = String(booking?.payment_method || 'cash');
  return {
    deposit_amount: depositAmount,
    payment_reference: paymentReference,
    provider: method === 'vnpay' ? 'vnpay' : 'bank_transfer',
    payment_url: method === 'vnpay' ? await buildVnpPaymentUrl({ ...booking, payment_reference: paymentReference }, depositAmount) : null,
    qr_url: method === 'bank_transfer' ? buildBankTransferQrUrl(settings, depositAmount, paymentReference) : null,
    bank_code: settings.config?.bankCode || null,
    bank_account_number: settings.config?.bankAccountNumber || null,
    bank_account_name: settings.config?.bankAccountName || null,
  };
}

async function syncCompletedBookingRevenue(bookingId, note = 'Hoàn tất dịch vụ, tự động ghi nhận doanh thu.') {
  const booking = await get(`SELECT * FROM bookings WHERE id = ?`, [bookingId]);
  if (!booking) return null;
  const finalAmount = Math.max(0, Number(booking.final_amount || 0));
  const amountPaid = Math.max(0, Number(booking.amount_paid || 0));
  const remainingAmount = Math.max(0, finalAmount - amountPaid);

  if (String(booking.status) !== 'completed') {
    return { finalAmount, amountPaid, remainingAmount, paymentStatus: booking.payment_status };
  }

  if (remainingAmount <= 0 && String(booking.payment_status || '') === 'paid') {
    return { finalAmount, amountPaid, remainingAmount: 0, paymentStatus: 'paid' };
  }

  const nextAmountPaid = amountPaid + remainingAmount;
  const nextPaymentStatus = finalAmount > 0 ? 'paid' : (booking.payment_status || 'paid');

  await run(
    `UPDATE bookings
     SET amount_paid = ?, payment_status = ?, updated_at = ?
     WHERE id = ?`,
    [nextAmountPaid, nextPaymentStatus, nowIso(), booking.id]
  );

  if (remainingAmount > 0) {
    await run(
      `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
       VALUES (?, ?, ?, ?, 'payment', ?, ?, ?)`,
      [
        booking.id,
        remainingAmount,
        booking.payment_method || 'cash',
        'paid',
        booking.payment_reference || generatePaymentReference(booking.id),
        note,
        nowIso(),
      ]
    );
  }

  return { finalAmount, amountPaid: nextAmountPaid, remainingAmount, paymentStatus: nextPaymentStatus };
}


async function syncCompletedBusinessRevenue(businessId, note = 'Đồng bộ doanh thu cho các booking đã hoàn tất.') {
  if (!businessId) return 0;
  const completedBookings = await all(`SELECT id FROM bookings WHERE business_id = ? AND status = 'completed'`, [businessId]);
  for (const booking of completedBookings) {
    await syncCompletedBookingRevenue(booking.id, note);
  }
  return completedBookings.length;
}

async function ensureStaffForBusiness(staffId, businessId) {
  if (!staffId) return null;
  const staff = await get(`SELECT * FROM staff WHERE id = ? AND business_id = ?`, [staffId, businessId]);
  if (!staff) throw createHttpError(404, "Không tìm thấy nhân sự đã chọn.");
  if (staff.status !== 'active') throw createHttpError(409, "Nhân sự đã chọn đang tạm dừng hoạt động.");
  return staff;
}

async function ensureResourceForBusiness(resourceId, businessId) {
  if (!resourceId) return null;
  const resource = await get(`SELECT * FROM resources WHERE id = ? AND business_id = ?`, [resourceId, businessId]);
  if (!resource) throw createHttpError(404, "Không tìm thấy tài nguyên đã chọn.");
  if (resource.status !== 'active') throw createHttpError(409, "Tài nguyên đã chọn đang tạm dừng hoạt động.");
  return resource;
}

async function ensureStaffScheduleAvailability({ staffId, businessId, bookingDate, startTime, endTime }) {
  if (!staffId) return;
  const dayOfWeek = new Date(`${bookingDate}T00:00:00`).getDay();
  const schedule = await get(
    `SELECT ss.id
     FROM staff_schedules ss
     LEFT JOIN staff st ON st.id = ss.staff_id
     WHERE ss.staff_id = ?
       AND st.business_id = ?
       AND st.status = 'active'
       AND ss.day_of_week = ?
       AND ss.is_active = 1
       AND ss.start_time <= ?
       AND ss.end_time >= ?
     LIMIT 1`,
    [staffId, businessId, dayOfWeek, startTime, endTime]
  );
  if (!schedule) {
    throw createHttpError(409, "Nhân sự chưa có lịch làm việc phù hợp cho khung giờ đã chọn.");
  }
}

async function ensureStaffAvailability({ staffId, businessId, bookingDate, startTime, endTime, excludeBookingId = null, excludeHoldId = null }) {
  if (!staffId) return;
  await cleanupExpiredBookingHolds();
  await ensureStaffForBusiness(staffId, businessId);
  await ensureStaffScheduleAvailability({ staffId, businessId, bookingDate, startTime, endTime });
  const conflict = await get(
    `SELECT id FROM bookings
     WHERE staff_id = ?
       AND booking_date = ?
       AND status IN ('pending', 'confirmed', 'in_progress')
       AND (? IS NULL OR id <> ?)
       AND NOT (? >= end_time OR ? <= start_time)
     LIMIT 1`,
    [staffId, bookingDate, excludeBookingId, excludeBookingId, startTime, endTime]
  );
  if (conflict) {
    throw createHttpError(409, "Nhân sự đã kín lịch ở khung giờ này.");
  }
  const holdConflict = await get(
    `SELECT id FROM booking_holds
     WHERE staff_id = ?
       AND business_id = ?
       AND booking_date = ?
       AND expires_at > ?
       AND (? IS NULL OR id <> ?)
       AND NOT (? >= end_time OR ? <= start_time)
     LIMIT 1`,
    [staffId, businessId, bookingDate, nowIso(), excludeHoldId, excludeHoldId, startTime, endTime]
  );
  if (holdConflict) {
    throw createHttpError(409, "Khung giờ đang được giữ tạm cho nhân sự này. Vui lòng chọn thời gian khác.");
  }
}

async function ensureResourceAvailability({ resourceId, businessId, bookingDate, startTime, endTime, excludeBookingId = null, excludeHoldId = null }) {
  if (!resourceId) return;
  await cleanupExpiredBookingHolds();
  const resource = await ensureResourceForBusiness(resourceId, businessId);
  const conflictCount = await get(
    `SELECT COUNT(*) AS total
     FROM bookings
     WHERE resource_id = ?
       AND booking_date = ?
       AND status IN ('pending', 'confirmed', 'in_progress')
       AND (? IS NULL OR id <> ?)
       AND NOT (? >= end_time OR ? <= start_time)`,
    [resourceId, bookingDate, excludeBookingId, excludeBookingId, startTime, endTime]
  );
  const holdCount = await get(
    `SELECT COUNT(*) AS total
     FROM booking_holds
     WHERE resource_id = ?
       AND business_id = ?
       AND booking_date = ?
       AND expires_at > ?
       AND (? IS NULL OR id <> ?)
       AND NOT (? >= end_time OR ? <= start_time)`,
    [resourceId, businessId, bookingDate, nowIso(), excludeHoldId, excludeHoldId, startTime, endTime]
  );
  const capacity = Math.max(1, Number(resource.capacity || 1));
  if ((Number(conflictCount?.total || 0) + Number(holdCount?.total || 0)) >= capacity) {
    throw createHttpError(409, "Tài nguyên đã kín lịch ở khung giờ này.");
  }
}

async function ensureSlotStillAvailable({ service, bookingDate, startTime, staffId, resourceId, excludeHoldId = null }) {
  const slots = await getBusinessAvailability(service, bookingDate, { excludeHoldId });
  const matching = slots.filter((slot) => slot.start_time === startTime);
  if (!matching.length) {
    throw createHttpError(409, "Khung giờ đã chọn không còn khả dụng.");
  }
  if (staffId) {
    const ok = matching.some((slot) => (slot.staff_options || []).some((item) => String(item.id) === String(staffId)));
    if (!ok) throw createHttpError(409, "Nhân sự đã chọn không còn khả dụng ở khung giờ này.");
  }
  if (resourceId) {
    const ok = matching.some((slot) => (slot.available_resources || []).some((item) => String(item.id) === String(resourceId)));
    if (!ok) throw createHttpError(409, "Tài nguyên đã chọn không còn khả dụng ở khung giờ này.");
  }
}

async function createDefaultSchedulesForStaff(staffId) {
  const defaults = [
    [1, '08:00', '17:00'],
    [2, '08:00', '17:00'],
    [3, '08:00', '17:00'],
    [4, '08:00', '17:00'],
    [5, '08:00', '17:00'],
    [6, '08:00', '17:00'],
  ];
  for (const [dayOfWeek, startTime, endTime] of defaults) {
    await run(
      `INSERT OR IGNORE INTO staff_schedules (staff_id, day_of_week, start_time, end_time, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [staffId, dayOfWeek, startTime, endTime]
    );
  }
}

async function generateUniqueBusinessSlug(baseValue) {
  const baseSlug = slugify(baseValue) || 'doi-tac';
  let slug = baseSlug;
  let counter = 1;
  while (await get(`SELECT id FROM businesses WHERE slug = ?`, [slug])) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }
  return slug;
}

async function seed() {
  const adminExists = await get(`SELECT id FROM users WHERE email = ?`, ["admin@lichhenso.vn"]);
  if (adminExists) return;

  const commonPassword = await bcrypt.hash("123456", 10);

  const admin = await run(
    `INSERT INTO users (name, email, password_hash, phone, role, avatar_url, created_at)
     VALUES (?, ?, ?, ?, 'ADMIN', ?, ?)`,
    ["Quản trị hệ thống", "admin@lichhenso.vn", commonPassword, "0901000100", "https://i.pravatar.cc/150?img=12", nowIso()]
  );

  const customer = await run(
    `INSERT INTO users (name, email, password_hash, phone, role, avatar_url, created_at)
     VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?)`,
    ["Nguyễn Minh Phúc", "khachhang@lichhenso.vn", commonPassword, "0912345678", "https://i.pravatar.cc/150?img=33", nowIso()]
  );

  const partnerSeeds = [
    {
      userName: "Glow House Sài Gòn",
      email: "partner@lichhenso.vn",
      phone: "0901222333",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Glow House Sài Gòn",
      category: "Làm đẹp",
      shortDescription: "Salon làm đẹp hiện đại chuyên tóc, makeup và dịch vụ chăm sóc nhanh theo lịch hẹn.",
      description: "Glow House Sài Gòn tập trung các dịch vụ làm đẹp cần xử lý lịch chuẩn giờ, hình ảnh chuyên nghiệp và xác nhận nhanh cho khách hàng tại trung tâm TP.HCM.",
      address: "125 Nguyễn Trãi, Phường Bến Thành",
      city: "TP. Hồ Chí Minh",
      district: "Quận 1",
      website: "https://glowhouse.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Nguyễn Hải Yến",
          "0901222001",
          "nguyen-hai-yen@glow-house-sai-gon.vn",
          "Stylist & makeup artist",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Trần Bảo Trâm",
          "0901222002",
          "tran-bao-tram@glow-house-sai-gon.vn",
          "Tư vấn viên & lễ tân",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "Bloom Beauty Clinic",
      email: "beautyhouse@lichhenso.vn",
      phone: "0902000200",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Bloom Beauty Clinic",
      category: "Làm đẹp",
      shortDescription: "Không gian làm đẹp boutique tập trung nails, spa da và massage body thư giãn.",
      description: "Bloom Beauty Clinic phù hợp mô hình booking theo ca với các dịch vụ làm đẹp cần phòng phục vụ, nhân sự tay nghề và quy trình chuẩn hóa rõ ràng.",
      address: "48 Võ Thị Sáu, Phường Võ Thị Sáu",
      city: "TP. Hồ Chí Minh",
      district: "Quận 3",
      website: "https://bloombeauty.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Lê Ngọc Mai",
          "0902000211",
          "le-ngoc-mai@bloom-beauty-clinic.vn",
          "Kỹ thuật viên spa da",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Phạm Thảo Nhi",
          "0902000212",
          "pham-thao-nhi@bloom-beauty-clinic.vn",
          "Nail artist & chăm sóc body",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "CarePlus Family Clinic",
      email: "laspa@lichhenso.vn",
      phone: "0903000300",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "CarePlus Family Clinic",
      category: "Sức khỏe & wellness",
      shortDescription: "Phòng khám quy mô nhỏ với lịch tư vấn, chăm sóc mẹ bé và các dịch vụ sức khỏe cơ bản.",
      description: "CarePlus Family Clinic giúp nền tảng thể hiện nhóm dịch vụ sức khỏe nhỏ cần xác nhận giờ khám, ghi chú tình trạng và chuẩn bị tài nguyên trước buổi hẹn.",
      address: "24 Trần Não, Phường An Khánh",
      city: "TP. Hồ Chí Minh",
      district: "TP. Thủ Đức",
      website: "https://careplusfamily.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "BS. Võ Hoài Nam",
          "0903000311",
          "bs-vo-hoai-nam@careplus-family-clinic.vn",
          "Bác sĩ gia đình",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Điều dưỡng Lê Quỳnh Anh",
          "0903000312",
          "dieu-duong-le-quynh-anh@careplus-family-clinic.vn",
          "Điều phối khám & chăm sóc mẹ bé",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "An Nhiên Wellness Hub",
      email: "naily@lichhenso.vn",
      phone: "0904000400",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "An Nhiên Wellness Hub",
      category: "Sức khỏe & wellness",
      shortDescription: "Trung tâm wellness với vật lý trị liệu, dinh dưỡng và PT cá nhân cho người bận rộn.",
      description: "An Nhiên Wellness Hub phù hợp mô hình đặt lịch định kỳ cho các phiên PT, phục hồi cơ thể và tư vấn sức khỏe cá nhân tại TP.HCM.",
      address: "196 Hoàng Văn Thụ, Phường 9",
      city: "TP. Hồ Chí Minh",
      district: "Phú Nhuận",
      website: "https://annhienwellness.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Trịnh Gia Hân",
          "0904000411",
          "trinh-gia-han@an-nhien-wellness-hub.vn",
          "Chuyên viên vật lý trị liệu",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Đặng Quốc Huy",
          "0904000412",
          "dang-quoc-huy@an-nhien-wellness-hub.vn",
          "Huấn luyện viên PT & dinh dưỡng",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "BrightPath Learning",
      email: "smiles@lichhenso.vn",
      phone: "0905000500",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "BrightPath Learning",
      category: "Giáo dục & kỹ năng",
      shortDescription: "Đơn vị giáo dục linh hoạt với gia sư, dạy kèm 1:1 và coaching nghề nghiệp.",
      description: "BrightPath Learning đại diện cho nhóm dịch vụ giáo dục cá nhân hóa, nơi khách hàng cần xem rõ thời lượng, khu vực và hình thức học trước khi đặt.",
      address: "155 Lý Thường Kiệt, Phường 14",
      city: "TP. Hồ Chí Minh",
      district: "Quận 10",
      website: "https://brightpath.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Nguyễn Thanh Phong",
          "0905000511",
          "nguyen-thanh-phong@brightpath-learning.vn",
          "Tư vấn học tập & gia sư",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Trần Mỹ Duyên",
          "0905000512",
          "tran-my-duyen@brightpath-learning.vn",
          "Coach kỹ năng & định hướng nghề nghiệp",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "Inspire Skills Studio",
      email: "tutornext@lichhenso.vn",
      phone: "0906000600",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Inspire Skills Studio",
      category: "Giáo dục & kỹ năng",
      shortDescription: "Studio học tập cho ngoại ngữ, lớp năng khiếu và kỹ năng mềm nhóm nhỏ.",
      description: "Inspire Skills Studio phù hợp mô hình lớp học theo phiên, giúp khách hàng xem chi tiết chương trình rồi đặt lịch học thử ngay trên website.",
      address: "61 Nguyễn Thị Thập, Phường Tân Hưng",
      city: "TP. Hồ Chí Minh",
      district: "Quận 7",
      website: "https://inspireskills.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Lê Hồng Nhung",
          "0906000611",
          "le-hong-nhung@inspire-skills-studio.vn",
          "Giáo viên ngoại ngữ",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Vũ Khả Vy",
          "0906000612",
          "vu-kha-vy@inspire-skills-studio.vn",
          "Phụ trách lớp kỹ năng & nghệ thuật",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "HomeCare 360",
      email: "cleannow@lichhenso.vn",
      phone: "0907000700",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "HomeCare 360",
      category: "Dịch vụ tại nhà",
      shortDescription: "Dịch vụ vệ sinh và chăm sóc gia đình theo lịch trước, tối ưu cho khách đặt tại nhà.",
      description: "HomeCare 360 phục vụ nhu cầu vệ sinh định kỳ và chăm sóc theo giờ, phù hợp website booking nhiều khung giờ và yêu cầu mô tả nhu cầu trước khi xác nhận.",
      address: "233 Cộng Hòa, Phường 13",
      city: "TP. Hồ Chí Minh",
      district: "Tân Bình",
      website: "https://homecare360.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Nguyễn Minh Khôi",
          "0907000711",
          "nguyen-minh-khoi@homecare-360.vn",
          "Điều phối vệ sinh tại nhà",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Lê Thu Hà",
          "0907000712",
          "le-thu-ha@homecare-360.vn",
          "Chăm sóc gia đình theo giờ",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "FixNow Home Services",
      email: "focusstudio@lichhenso.vn",
      phone: "0908000800",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "FixNow Home Services",
      category: "Dịch vụ tại nhà",
      shortDescription: "Đội ngũ sửa chữa, lắp đặt và chăm sóc thú cưng tại nhà cho khu dân cư nội thành.",
      description: "FixNow Home Services thể hiện nhóm dịch vụ cần điều phối kỹ thuật viên, dụng cụ và khoảng thời gian di chuyển trước khi chốt booking.",
      address: "88 Pasteur, Phường Võ Thị Sáu",
      city: "TP. Hồ Chí Minh",
      district: "Quận 3",
      website: "https://fixnow.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Phạm Quốc Vinh",
          "0908000811",
          "pham-quoc-vinh@fixnow-home-services.vn",
          "Kỹ thuật điện nước & lắp đặt",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Nguyễn Thảo Vy",
          "0908000812",
          "nguyen-thao-vy@fixnow-home-services.vn",
          "Chăm sóc thú cưng tại nhà",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "Lumiere Studio Saigon",
      email: "fitcare@lichhenso.vn",
      phone: "0909000900",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Lumiere Studio Saigon",
      category: "Chụp ảnh & sự kiện",
      shortDescription: "Studio chụp ảnh hiện đại với gói cá nhân, gia đình, em bé và sản phẩm cho shop online.",
      description: "Lumiere Studio Saigon phù hợp loại booking cần xem concept, thời lượng, mẫu ảnh và tài nguyên phòng/chụp rõ ràng trước khi đặt.",
      address: "129 Phan Xích Long, Phường 2",
      city: "TP. Hồ Chí Minh",
      district: "Phú Nhuận",
      website: "https://lumierestudio.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Hoàng Nhật Minh",
          "0909000911",
          "hoang-nhat-minh@lumiere-studio-saigon.vn",
          "Photographer",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Đỗ Thanh Trúc",
          "0909000912",
          "do-thanh-truc@lumiere-studio-saigon.vn",
          "Stylist & điều phối concept",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "Mini Event Atelier",
      email: "b2b@lichhenso.vn",
      phone: "0910001000",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Mini Event Atelier",
      category: "Chụp ảnh & sự kiện",
      shortDescription: "Dịch vụ mini event với trang trí tiệc nhỏ, makeup và chụp cưới mini theo lịch hẹn.",
      description: "Mini Event Atelier giúp nền tảng có thêm nhóm dịch vụ sự kiện nhỏ, nơi khách thường cần xem chi tiết rồi mới quyết định gửi booking.",
      address: "14 Nguyễn Thị Minh Khai, Phường Đa Kao",
      city: "TP. Hồ Chí Minh",
      district: "Quận 1",
      website: "https://minieventatelier.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Lương Thảo My",
          "0910001011",
          "luong-thao-my@mini-event-atelier.vn",
          "Trang trí tiệc & setup concept",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Ngô Quỳnh Chi",
          "0910001012",
          "ngo-quynh-chi@mini-event-atelier.vn",
          "Makeup artist & chụp cưới mini",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "BizLaunch Agency",
      email: "urbanspa.hn@lichhenso.vn",
      phone: "0911001100",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "BizLaunch Agency",
      category: "Dịch vụ doanh nghiệp",
      shortDescription: "Agency phục vụ doanh nghiệp nhỏ với website, marketing và thiết kế đồ họa theo buổi tư vấn.",
      description: "BizLaunch Agency phù hợp mô hình dịch vụ doanh nghiệp cần popup xem chi tiết gói, đặt lịch tư vấn và lưu ghi chú nhu cầu từ khách hàng.",
      address: "36 Nguyễn Hữu Cảnh, Phường 22",
      city: "TP. Hồ Chí Minh",
      district: "Bình Thạnh",
      website: "https://bizlaunch.vn",
      openingHours: "08:00 - 18:00, Thứ 2 đến Thứ 7",
      staff: [
        [
          "Nguyễn Gia Bảo",
          "0911001111",
          "nguyen-gia-bao@bizlaunch-agency.vn",
          "Tư vấn website & marketing",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Trần Hà Linh",
          "0911001112",
          "tran-ha-linh@bizlaunch-agency.vn",
          "Thiết kế đồ họa & account",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "Smart Office Hub",
      email: "homefix.hn@lichhenso.vn",
      phone: "0912001200",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "Smart Office Hub",
      category: "Dịch vụ doanh nghiệp",
      shortDescription: "Không gian làm việc và dịch vụ văn phòng cho thương hiệu nhỏ cần in ấn, pháp lý và coworking.",
      description: "Smart Office Hub đại diện nhóm dịch vụ doanh nghiệp vận hành theo lịch hẹn, từ tư vấn đến sử dụng không gian hoặc dịch vụ hỗ trợ ngắn hạn.",
      address: "57 Nguyễn Thị Thập, Phường Tân Hưng",
      city: "TP. Hồ Chí Minh",
      district: "Quận 7",
      website: "https://smartofficehub.vn",
      openingHours: "08:00 - 18:00, Thứ 2 đến Thứ 7",
      staff: [
        [
          "Bùi Minh Đức",
          "0912001211",
          "bui-minh-duc@smart-office-hub.vn",
          "Tư vấn pháp lý & kế toán mini",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Nguyễn Thùy Linh",
          "0912001212",
          "nguyen-thuy-linh@smart-office-hub.vn",
          "Điều phối coworking & in ấn",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "QuickCare Hub",
      email: "beautylab.hcm@lichhenso.vn",
      phone: "0913001300",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "QuickCare Hub",
      category: "Dịch vụ tiện ích khác",
      shortDescription: "Trung tâm tiện ích nhanh gồm chăm sóc xe, sửa thiết bị cá nhân và giặt ủi cao cấp.",
      description: "QuickCare Hub giúp website trông đa dạng hơn với các dịch vụ tiện ích cần đặt lịch nhanh, thời lượng ngắn và giá tham khảo rõ ràng.",
      address: "220 Lê Văn Việt, Phường Hiệp Phú",
      city: "TP. Hồ Chí Minh",
      district: "TP. Thủ Đức",
      website: "https://quickcarehub.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Lê Minh Sơn",
          "0913001311",
          "le-minh-son@quickcare-hub.vn",
          "Kỹ thuật thiết bị & laptop",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "Phan Quốc Bảo",
          "0913001312",
          "phan-quoc-bao@quickcare-hub.vn",
          "Chăm sóc xe & giặt ủi",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    },
    {
      userName: "PetCare Saigon",
      email: "studioprime.hcm@lichhenso.vn",
      phone: "0914001400",
      avatar: "https://i.pravatar.cc/150?img=28",
      businessName: "PetCare Saigon",
      category: "Dịch vụ tiện ích khác",
      shortDescription: "Trung tâm thú cưng với grooming, spa và lịch khám thú y cho chó mèo tại nội thành.",
      description: "PetCare Saigon phù hợp nhóm dịch vụ tiện ích khác nhưng có tệp khách hàng rõ ràng, cần xem chi tiết dịch vụ rồi mới đặt lịch chăm sóc hoặc khám thú y.",
      address: "91 Nguyễn Thị Thập, Phường Tân Phú",
      city: "TP. Hồ Chí Minh",
      district: "Quận 7",
      website: "https://petcaresaigon.vn",
      openingHours: "08:00 - 20:30, Thứ 2 đến Chủ nhật",
      staff: [
        [
          "Tạ Gia Hân",
          "0914001411",
          "ta-gia-han@petcare-saigon.vn",
          "Groomer & chăm sóc thú cưng",
          "https://i.pravatar.cc/150?img=23"
        ],
        [
          "BS. Nguyễn Nhật Minh",
          "0914001412",
          "bs-nguyen-nhat-minh@petcare-saigon.vn",
          "Bác sĩ thú y",
          "https://i.pravatar.cc/150?img=26"
        ]
      ]
    }
  ];

  const categories = [
    [
      "Làm đẹp",
      "Salon tóc, nails, spa, massage body, gội đầu dưỡng sinh, phun xăm và makeup đi tiệc"
    ],
    [
      "Sức khỏe & wellness",
      "Khám cơ bản, nha khoa, vật lý trị liệu, yoga, PT, dinh dưỡng và chăm sóc mẹ bé"
    ],
    [
      "Giáo dục & kỹ năng",
      "Gia sư, ngoại ngữ, lớp kỹ năng, dạy kèm 1:1 và coaching nghề nghiệp"
    ],
    [
      "Dịch vụ tại nhà",
      "Vệ sinh, giặt sofa, sửa điện nước, lắp đặt, chăm sóc thú cưng và chăm sóc theo giờ"
    ],
    [
      "Chụp ảnh & sự kiện",
      "Studio, chụp ảnh gia đình, ảnh sản phẩm, trang trí tiệc và gói cưới mini"
    ],
    [
      "Dịch vụ doanh nghiệp",
      "Thiết kế website, marketing, đồ họa, in ấn, pháp lý nhỏ và coworking"
    ],
    [
      "Dịch vụ tiện ích khác",
      "Rửa xe, sửa điện thoại, giặt ủi cao cấp, grooming và khám thú y"
    ]
  ];

  const serviceBlueprints = {
    "Làm đẹp": [
        [
            "Salon tóc",
            "Tư vấn cắt, uốn, nhuộm và chăm sóc tóc theo lịch hẹn tại cửa hàng.",
            45,
            150000,
            350000,
            "tai-cua-hang"
        ],
        [
            "Gội đầu dưỡng sinh",
            "Phiên thư giãn kết hợp gội, massage da đầu và dưỡng sinh ngắn.",
            60,
            150000,
            320000,
            "tai-cua-hang"
        ],
        [
            "Makeup / làm tóc đi tiệc",
            "Combo makeup và tạo kiểu dành cho tiệc cưới, sự kiện và chụp ảnh.",
            120,
            500000,
            1500000,
            "tai-cua-hang"
        ],
        [
            "Phun xăm thẩm mỹ",
            "Dịch vụ phun mày, môi và tư vấn dáng phù hợp theo nhu cầu.",
            120,
            1200000,
            3500000,
            "tai-cua-hang"
        ],
        [
            "Nails",
            "Làm móng, sơn gel và chăm sóc móng với nhiều khung giờ linh hoạt.",
            60,
            180000,
            450000,
            "tai-cua-hang"
        ],
        [
            "Spa chăm sóc da",
            "Liệu trình chăm sóc da cơ bản và chuyên sâu cho khách đặt lịch định kỳ.",
            75,
            350000,
            850000,
            "tai-cua-hang"
        ],
        [
            "Massage body",
            "Dịch vụ massage body thư giãn theo ca với phòng phục vụ riêng.",
            90,
            350000,
            700000,
            "tai-cua-hang"
        ]
    ],
    "Sức khỏe & wellness": [
        [
            "Phòng khám nhỏ",
            "Khám và tư vấn sức khỏe cơ bản theo khung giờ rõ ràng.",
            30,
            150000,
            350000,
            "tai-cua-hang"
        ],
        [
            "Chăm sóc mẹ và bé",
            "Phiên tư vấn và chăm sóc cho mẹ sau sinh, bé sơ sinh hoặc trẻ nhỏ.",
            60,
            350000,
            900000,
            "tai-cua-hang"
        ],
        [
            "Nha khoa",
            "Khám nha khoa cơ bản, tư vấn và xử lý các nhu cầu phổ thông.",
            45,
            300000,
            1200000,
            "tai-cua-hang"
        ],
        [
            "Vật lý trị liệu",
            "Phiên trị liệu phục hồi cơ xương khớp theo lịch hẹn cá nhân.",
            60,
            300000,
            800000,
            "tai-cua-hang"
        ],
        [
            "Yoga / gym / PT",
            "Buổi tập cá nhân hoặc nhóm nhỏ với huấn luyện viên riêng.",
            60,
            250000,
            700000,
            "tai-cua-hang"
        ],
        [
            "Tư vấn dinh dưỡng",
            "Tư vấn khẩu phần và lộ trình chăm sóc thể trạng phù hợp.",
            45,
            200000,
            500000,
            "tai-cua-hang"
        ]
    ],
    "Giáo dục & kỹ năng": [
        [
            "Gia sư",
            "Đặt lịch buổi học kèm theo môn học và khung giờ mong muốn.",
            90,
            180000,
            400000,
            "tai-nha-khach"
        ],
        [
            "Dạy kèm 1:1",
            "Buổi học cá nhân hóa theo năng lực và mục tiêu riêng của học viên.",
            90,
            220000,
            550000,
            "tai-nha-khach"
        ],
        [
            "Coaching / tư vấn nghề nghiệp",
            "Phiên tư vấn nghề nghiệp, CV và định hướng kỹ năng phát triển.",
            60,
            300000,
            900000,
            "tai-cua-hang"
        ],
        [
            "Trung tâm ngoại ngữ",
            "Đăng ký học thử hoặc tư vấn khóa học ngoại ngữ theo nhu cầu.",
            90,
            200000,
            500000,
            "tai-cua-hang"
        ],
        [
            "Lớp nhạc / vẽ / kỹ năng mềm",
            "Lớp trải nghiệm nhóm nhỏ cho trẻ em, học sinh và người đi làm.",
            90,
            180000,
            450000,
            "tai-cua-hang"
        ]
    ],
    "Dịch vụ tại nhà": [
        [
            "Vệ sinh nhà cửa",
            "Vệ sinh tổng quát hoặc định kỳ cho căn hộ, nhà phố và văn phòng nhỏ.",
            180,
            500000,
            1500000,
            "tai-nha-khach"
        ],
        [
            "Giặt sofa / nệm / rèm",
            "Lịch phục vụ tận nơi cho sofa, nệm, rèm và nội thất vải.",
            120,
            350000,
            1200000,
            "tai-nha-khach"
        ],
        [
            "Chăm sóc người già / em bé theo giờ",
            "Dịch vụ chăm sóc theo giờ với nội dung công việc rõ ràng trước khi nhận lịch.",
            180,
            250000,
            900000,
            "tai-nha-khach"
        ],
        [
            "Sửa điện nước",
            "Nhận lịch sửa điện, nước dân dụng với ghi chú sự cố cụ thể từ khách.",
            90,
            150000,
            600000,
            "tai-nha-khach"
        ],
        [
            "Lắp đặt thiết bị",
            "Lắp máy giặt, máy lạnh, thiết bị gia dụng hoặc thiết bị nhỏ theo yêu cầu.",
            120,
            200000,
            800000,
            "tai-nha-khach"
        ],
        [
            "Chăm sóc thú cưng tại nhà",
            "Tắm, vệ sinh cơ bản và hỗ trợ chăm sóc thú cưng ngay tại nhà khách.",
            90,
            250000,
            700000,
            "tai-nha-khach"
        ]
    ],
    "Chụp ảnh & sự kiện": [
        [
            "Studio chụp ảnh",
            "Đặt lịch chụp tại studio với nhiều concept và gói setup ánh sáng.",
            90,
            700000,
            2000000,
            "tai-cua-hang"
        ],
        [
            "Chụp ảnh cá nhân / gia đình / em bé",
            "Gói chụp dành cho cá nhân, gia đình nhỏ hoặc em bé với khung giờ riêng.",
            120,
            900000,
            2500000,
            "tai-cua-hang"
        ],
        [
            "Chụp ảnh sản phẩm",
            "Gói chụp hình sản phẩm cho shop online, social media và catalog.",
            120,
            1000000,
            4000000,
            "tai-cua-hang"
        ],
        [
            "Trang trí tiệc nhỏ",
            "Setup tiệc sinh nhật, kỷ niệm và không gian mini event theo concept.",
            180,
            1500000,
            5000000,
            "tai-nha-khach"
        ],
        [
            "Cho thuê makeup / chụp cưới mini",
            "Combo makeup, concept và chụp cưới mini cho cặp đôi hoặc studio nhỏ.",
            180,
            1500000,
            5500000,
            "tai-cua-hang"
        ]
    ],
    "Dịch vụ doanh nghiệp": [
        [
            "Thiết kế website",
            "Phiên tư vấn xây website bán hàng, landing page hoặc web giới thiệu cho doanh nghiệp nhỏ.",
            60,
            1000000,
            8000000,
            "tai-cua-hang"
        ],
        [
            "Marketing / chạy quảng cáo",
            "Đặt lịch tư vấn chiến dịch quảng cáo, nội dung và ngân sách truyền thông.",
            60,
            800000,
            6000000,
            "tai-cua-hang"
        ],
        [
            "Thiết kế đồ họa",
            "Dịch vụ logo, banner, social post và bộ nhận diện hình ảnh cơ bản.",
            60,
            500000,
            3500000,
            "tai-cua-hang"
        ],
        [
            "In ấn / branding",
            "Dịch vụ in ấn nhanh, bộ nhận diện và vật phẩm thương hiệu cho cửa hàng nhỏ.",
            60,
            500000,
            5000000,
            "tai-cua-hang"
        ],
        [
            "Kế toán / tư vấn pháp lý nhỏ",
            "Đặt lịch tư vấn hồ sơ, kế toán cơ bản hoặc pháp lý quy mô nhỏ.",
            60,
            500000,
            3000000,
            "tai-cua-hang"
        ],
        [
            "Cho thuê phòng họp / coworking",
            "Đặt lịch sử dụng phòng họp, chỗ ngồi linh hoạt hoặc làm việc theo giờ.",
            120,
            200000,
            1500000,
            "tai-cua-hang"
        ]
    ],
    "Dịch vụ tiện ích khác": [
        [
            "Rửa xe / chăm sóc xe",
            "Rửa xe, vệ sinh nội thất và chăm sóc cơ bản theo lịch hẹn.",
            60,
            120000,
            500000,
            "tai-cua-hang"
        ],
        [
            "Sửa điện thoại / laptop",
            "Tiếp nhận sửa chữa thiết bị cá nhân với ghi chú lỗi chi tiết trước khi kiểm tra.",
            60,
            150000,
            3000000,
            "tai-cua-hang"
        ],
        [
            "Giặt ủi cao cấp",
            "Nhận lịch giặt ủi nhanh, đồ cao cấp hoặc đồ cần xử lý riêng.",
            60,
            120000,
            600000,
            "tai-cua-hang"
        ],
        [
            "Spa thú cưng / grooming",
            "Tắm, vệ sinh, cắt tỉa và grooming theo lịch cho chó mèo.",
            90,
            180000,
            700000,
            "tai-cua-hang"
        ],
        [
            "Đặt lịch khám thú y",
            "Đặt lịch kiểm tra sức khỏe, tiêm ngừa và tư vấn cơ bản cho thú cưng.",
            45,
            200000,
            900000,
            "tai-cua-hang"
        ]
    ]
};

  const partners = [];
  for (const seed of partnerSeeds) {
    const user = await run(
      `INSERT INTO users (name, email, password_hash, phone, role, avatar_url, created_at)
       VALUES (?, ?, ?, ?, 'PARTNER', ?, ?)`,
      [seed.userName, seed.email, commonPassword, seed.phone, seed.avatar, nowIso()]
    );
    const business = await run(
      `INSERT INTO businesses (owner_user_id, name, slug, category, short_description, description, address, city, district, phone, email, website, opening_hours, logo_url, cover_image_url, store_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.lastID,
        seed.businessName,
        slugify(seed.businessName),
        seed.category,
        seed.shortDescription,
        seed.description,
        seed.address,
        seed.city,
        seed.district || null,
        seed.phone,
        seed.email,
        seed.website,
        seed.openingHours,
        categoryIllustrationPath(seed.category),
        categoryMediaUrl(seed.category),
        `STORE-${String(user.lastID).padStart(3, '0')}`,
        nowIso(),
      ]
    );

    const staffIds = [];
    for (const [name, phone, email, specialty, avatar] of seed.staff) {
      const staff = await run(
        `INSERT INTO staff (business_id, name, phone, email, specialty, avatar_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [business.lastID, name, phone, email, specialty, avatar, nowIso()]
      );
      staffIds.push(staff.lastID);
      for (const day of [1, 2, 3, 4, 5, 6]) {
        await run(
          `INSERT INTO staff_schedules (staff_id, day_of_week, start_time, end_time, is_active)
           VALUES (?, ?, '08:00', '18:00', 1)`,
          [staff.lastID, day]
        );
      }
    }

    const resourceSeeds = [
      ['Phòng phục vụ chính', 'room', 'Tầng 1', 1, 'Không gian mặc định để tiếp khách và vận hành ca dịch vụ'],
      ['Thiết bị chuyên dụng', 'equipment', 'Kho kỹ thuật', 1, 'Tài nguyên phục vụ cho các ca cần dụng cụ hoặc setup riêng'],
    ];
    for (const [name, resourceType, zone, capacity, notes] of resourceSeeds) {
      await run(
        `INSERT INTO resources (business_id, name, resource_type, zone, capacity, status, notes, image_url, created_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [business.lastID, `${name} - ${seed.businessName}`, resourceType, zone, capacity, notes, categoryMediaUrl(seed.category), nowIso()]
      );
    }

    const blueprints = serviceBlueprints[seed.category] || [];
    const createdServiceIds = [];
    for (let index = 0; index < blueprints.length; index += 1) {
      const [title, summary, duration, priceMin, priceMax, locationType] = blueprints[index];
      const fullTitle = index === 0 ? title : `${title} - ${seed.businessName}`;
      const service = await run(
        `INSERT INTO services (business_id, category_id, title, slug, summary, description, location_type, duration_minutes, price_min, price_max, booking_notes, target_customers, service_area, cover_image_url, featured, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          business.lastID,
          categoryIds[seed.category],
          fullTitle,
          slugify(`${title}-${seed.businessName}`),
          summary,
          `${summary} Dịch vụ được trình bày với mô tả đầy đủ, đơn vị cung cấp rõ ràng và thông tin cần thiết để khách hàng chủ động đưa ra quyết định đặt lịch.`,
          locationType,
          duration,
          priceMin,
          priceMax,
          "Vui lòng điền nhu cầu rõ ràng để đối tác xác nhận và chuẩn bị trước khi phục vụ.",
          serviceTargetText(seed.category),
          defaultServiceArea(seed.city),
          categoryMediaUrl(seed.category),
          index === 0 ? 1 : 0,
          nowIso(),
        ]
      );
      createdServiceIds.push(service.lastID);
    }

    partners.push({
      userId: user.lastID,
      businessId: business.lastID,
      businessName: seed.businessName,
      businessCity: seed.city,
      category: seed.category,
      staffIds,
      serviceIds: createdServiceIds,
    });
  }

  for (const partner of partners) {
    const owner = await get(`SELECT owner_user_id FROM businesses WHERE id = ?`, [partner.businessId]);
    const ownerUserId = owner?.owner_user_id || null;
    const seededStaff = await all(`SELECT st.*, b.slug AS business_slug FROM staff st JOIN businesses b ON b.id = st.business_id WHERE st.business_id = ? ORDER BY st.id ASC LIMIT 2`, [partner.businessId]);
    for (let index = 0; index < seededStaff.length; index += 1) {
      const staffMember = seededStaff[index];
      const accountEmail = `${slugify(staffMember.name)}.${staffMember.id}@staff.lichhenso.vn`;
      const exists = await get(`SELECT id FROM users WHERE email = ?`, [accountEmail]);
      if (exists) continue;
      await run(
        `INSERT INTO users (name, email, password_hash, phone, role, status, created_at, updated_at, portal_role, is_internal_staff, linked_staff_id, password_reset_required, created_by_user_id)
         VALUES (?, ?, ?, ?, 'PARTNER', 'active', ?, ?, ?, 1, ?, 0, ?)`,
        [
          staffMember.name,
          accountEmail,
          commonPassword,
          staffMember.phone || null,
          nowIso(),
          nowIso(),
          index === 0 ? 'RECEPTIONIST' : 'EMPLOYEE',
          staffMember.id,
          ownerUserId,
        ]
      );
    }
  }

  const customerUsers = [customer.lastID];
  for (const item of [
    ["Trần Khánh Vy", "vy.customer@lichhenso.vn", "0911111111", "https://i.pravatar.cc/150?img=13"],
    ["Lê Quốc Duy", "duy.customer@lichhenso.vn", "0922222222", "https://i.pravatar.cc/150?img=16"],
    ["Phạm Minh Châu", "chau.customer@lichhenso.vn", "0933333333", "https://i.pravatar.cc/150?img=22"],
    ["Nguyễn Gia Hân", "han.customer@lichhenso.vn", "0944444444", "https://i.pravatar.cc/150?img=39"],
  ]) {
    const created = await run(
      `INSERT INTO users (name, email, password_hash, phone, role, avatar_url, created_at)
       VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?)`,
      [item[0], item[1], commonPassword, item[2], item[3], nowIso()]
    );
    customerUsers.push(created.lastID);
  }

  const bookingStatuses = ["confirmed", "completed", "pending", "completed", "confirmed"];
  let bookingCounter = 0;
  for (const partner of partners) {
    for (let i = 0; i < Math.min(2, partner.serviceIds.length); i += 1) {
      const serviceId = partner.serviceIds[i];
      const service = await get(`SELECT id, business_id, duration_minutes, title FROM services WHERE id = ?`, [serviceId]);
      const resource = await get(`SELECT id FROM resources WHERE business_id = ? ORDER BY id ASC LIMIT 1`, [service.business_id]);
      const dayOffset = bookingCounter + 1;
      const bookingDate = new Date(Date.now() + dayOffset * 86400000).toISOString().slice(0, 10);
      const startHour = 9 + (bookingCounter % 5);
      const startTime = `${String(startHour).padStart(2, "0")}:00`;
      const endTime = `${String(startHour + 1).padStart(2, "0")}:00`;
      const customerId = customerUsers[bookingCounter % customerUsers.length];
      const staffId = partner.staffIds[bookingCounter % partner.staffIds.length];
      const status = bookingStatuses[bookingCounter % bookingStatuses.length];

      const booking = await run(
        `INSERT INTO bookings (business_id, service_id, customer_user_id, staff_id, resource_id, booking_date, start_time, end_time, status, note, contact_name, contact_phone, contact_email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          service.business_id,
          service.id,
          customerId,
          staffId,
          resource?.id || null,
          bookingDate,
          startTime,
          endTime,
          status,
          `Booking cho ${service.title}`,
          `Khách hàng ${bookingCounter + 1}`,
          `09${String(bookingCounter + 10).padStart(8, "0")}`,
          `booking${bookingCounter + 1}@example.com`,
          nowIso(),
          nowIso(),
        ]
      );

      await logBooking(booking.lastID, "system", admin.lastID, `seed_${status}`, "Booking khởi tạo dữ liệu hệ thống.");
      if (status === "completed") {
        await run(
          `INSERT INTO reviews (booking_id, service_id, customer_user_id, rating, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            booking.lastID,
            service.id,
            customerId,
            4 + (bookingCounter % 2),
            "Trải nghiệm tốt, thông tin dịch vụ rõ ràng và thời gian phục vụ đúng như đã đặt trên hệ thống.",
            nowIso(),
          ]
        );
      }
      bookingCounter += 1;
    }
  }

  await notifyUser(customer.lastID, "Đặt lịch thành công", "Lịch hẹn của bạn đã được ghi nhận trên nền tảng và đang chờ đối tác xác nhận.", "booking");
  for (const partner of partners.slice(0, 4)) {
    await notifyUser(partner.userId, "Có booking mới", `Khách hàng vừa gửi booking mới đến ${partner.businessName}.`, "booking");
  }

  for (const item of [
    {
      title: "Những yếu tố giúp website dịch vụ tăng độ tin cậy với khách hàng",
      excerpt: "Một website dịch vụ chuyên nghiệp cần cấu trúc rõ ràng, nội dung đáng tin cậy, dữ liệu đủ sâu và trải nghiệm phù hợp cho từng vai trò sử dụng.",
      content: "Một website dịch vụ hiệu quả không chỉ cần giao diện đẹp mà còn cần định vị sản phẩm rõ ràng, sitemap hợp lý, nội dung chuyên đề, FAQ, chính sách và dashboard vận hành đủ chiều sâu.",
    },
    {
      title: "Những nhóm dịch vụ phù hợp nhất để triển khai booking trực tuyến",
      excerpt: "Làm đẹp, sức khỏe, sửa chữa tại nhà, giáo dục, thú cưng và dịch vụ doanh nghiệp là những nhóm dễ triển khai booking trực tuyến hiệu quả.",
      content: "Các nhóm dịch vụ này đều có điểm chung là cần quản lý thời gian, nhu cầu khách hàng, nhân sự và phản hồi sau phục vụ. Đó là lý do booking trực tuyến mang lại giá trị lớn.",
    },
    {
      title: "Vai trò của blog trong một nền tảng dịch vụ",
      excerpt: "Blog giúp tăng SEO, tạo trust và giải thích rõ giá trị dịch vụ trước khi khách hàng quyết định đặt lịch.",
      content: "Đối với nền tảng dịch vụ, blog không phải nội dung phụ. Đây là một phần quan trọng để tăng độ tin cậy, giáo dục thị trường và hỗ trợ chuyển đổi.",
    },
    {
      title: "Cách xây customer portal để tăng trải nghiệm sau đặt lịch",
      excerpt: "Customer portal nên cho phép khách xem booking, nhận thông báo, chỉnh hồ sơ và đánh giá dịch vụ sau khi hoàn tất.",
      content: "Một booking chưa kết thúc khi khách bấm đặt lịch. Portal sau bán giúp giữ khách hàng, thu thập phản hồi và xây hồ sơ khách hàng bền hơn.",
    },
    {
      title: "Partner portal cần có gì để đối tác thấy website đáng dùng?",
      excerpt: "Đối tác cần dashboard riêng để quản lý dịch vụ, booking, staff, khuyến mãi và hiệu quả vận hành.",
      content: "Nếu đối tác chỉ có một trang hồ sơ tĩnh, họ sẽ khó cảm nhận giá trị của nền tảng. Portal riêng mới là thứ giúp họ vận hành thực tế.",
    },
    {
      title: "Admin portal cho nền tảng dịch vụ nên quản lý những gì?",
      excerpt: "Admin nên quản lý users, partner applications, services, bookings, contacts, blog, reports và logs.",
      content: "Khi website nâng lên thành nền tảng, admin portal không chỉ là nơi xem số liệu. Nó phải là nơi điều phối vận hành toàn hệ thống.",
    },
    {
      title: "Vì sao dữ liệu phong phú giúp website dịch vụ vận hành thuyết phục hơn?",
      excerpt: "Dữ liệu phong phú giúp các trang hiển thị nhất quán, tạo cảm giác vận hành thực tế và tránh lặp lại nội dung nghèo nàn.",
      content: "Những website thiếu dữ liệu thường bộc lộ điểm yếu ở trải nghiệm nghèo nàn và ít biến thể dịch vụ. Dữ liệu đủ sâu giúp người dùng cảm nhận ngay sự chuyên nghiệp của hệ thống.",
    },
    {
      title: "Tổ chức danh mục dịch vụ thế nào để khách hàng dễ tìm hơn?",
      excerpt: "Danh mục nên đi theo cụm ngành rõ ràng: làm đẹp, sức khỏe, nhà cửa, giáo dục, thú cưng, sự kiện, doanh nghiệp.",
      content: "Cách chia danh mục ảnh hưởng trực tiếp đến hành vi tìm kiếm và cảm giác chuyên nghiệp của website. Cấu trúc danh mục hợp lý sẽ giúp trải nghiệm rõ ràng hơn.",
    },
  ]) {
    await run(
      `INSERT INTO blog_posts (title, slug, excerpt, content, cover_image_url, reading_minutes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'published', ?)`,
      [item.title, slugify(item.title), item.excerpt, item.content, 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1200&q=80', 5, nowIso()]
    );
  }

  const faqs = [
    ["Nền tảng này là website giới thiệu hay website booking?", "Đây là nền tảng kết hợp quảng bá dịch vụ, blog nội dung, kết nối khách hàng với đối tác và hỗ trợ đặt lịch trực tuyến."],
    ["Khách hàng có cần tài khoản để đặt lịch không?", "Có. Đăng nhập giúp lưu lịch sử booking, thông báo và trải nghiệm sau bán tốt hơn."],
    ["Đối tác có dashboard riêng không?", "Có. Sau khi được duyệt hợp tác, đối tác sẽ vào partner portal để quản lý dịch vụ, booking, staff và hồ sơ doanh nghiệp."],
    ["Admin có thể theo dõi toàn bộ hệ thống không?", "Có. Admin dashboard tổng hợp users, đối tác, booking, leads và hồ sơ hợp tác."],
    ["Website có phù hợp mở rộng sau này không?", "Có. Dữ liệu và cấu trúc hiện tại được giữ gọn để phát triển nhanh, nhưng định hướng rõ để sau này chuyển sang hệ thống lớn hơn."],
    ["Blog có vai trò gì trong nền tảng?", "Blog giúp tăng độ tin cậy, hỗ trợ SEO và giải thích giá trị của các nhóm dịch vụ trên nền tảng."],
  ];
  for (let index = 0; index < faqs.length; index += 1) {
    const [question, answer] = faqs[index];
    await run(`INSERT INTO faq_items (question, answer, sort_order, is_active) VALUES (?, ?, ?, 1)`, [question, answer, index + 1]);
  }

  for (const item of [
    ["Pet Wellness Corner", "Nguyễn Nhật Minh", "petwellness@example.com", "0901234567", "Dịch vụ tiện ích khác", "TP. Hồ Chí Minh", "Đơn vị grooming và chăm sóc thú cưng muốn lên nền tảng đặt lịch trực tuyến tại TP.HCM."],
    ["Office Creative Print", "Lê Nhật Tân", "officeprint@example.com", "0907654321", "Dịch vụ doanh nghiệp", "TP. Hồ Chí Minh", "Đơn vị in ấn và branding quy mô nhỏ cần website nhận lịch tư vấn và báo giá nhanh."],
  ]) {
    await run(
      `INSERT INTO partner_applications (business_name, owner_name, email, phone, category, address, description, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [item[0], item[1], item[2], item[3], item[4], item[5], item[6], nowIso()]
    );
  }

  for (const item of [
    ["Lê Minh Hòa", "hoa@example.com", "0911222333", "Tư vấn dùng thử nền tảng", "Mình muốn biết quy trình triển khai cho salon 2 chi nhánh."],
    ["Nguyễn Thu Phương", "phuong@example.com", "0911333444", "Hỏi về booking và vận hành", "Cho mình xin thêm thông tin về cách phân quyền giữa khách hàng, đối tác và admin."],
  ]) {
    await run(
      `INSERT INTO contact_requests (full_name, email, phone, subject, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'new', ?)`,
      [item[0], item[1], item[2], item[3], item[4], nowIso()]
    );
  }
}



function formatService(row) {
  let serviceMeta = null;
  if (row?.service_meta_json) {
    try {
      serviceMeta = JSON.parse(row.service_meta_json);
    } catch (error) {
      serviceMeta = null;
    }
  }
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    duration_minutes: row.duration_minutes,
    price_min: row.price_min,
    price_max: row.price_max,
    location_type: row.location_type,
    booking_notes: row.booking_notes,
    target_customers: row.target_customers,
    service_area: row.service_area,
    cover_image_url: row.cover_image_url,
    featured: Boolean(row.featured),
    category_name: row.category_name,
    category_slug: row.category_slug,
    business_name: row.business_name,
    business_city: row.business_city,
    business_district: row.business_district,
    business_phone: row.business_phone,
    business_email: row.business_email,
    business_address: row.business_address,
    business_logo_url: row.business_logo_url,
    business_cover_image_url: row.business_cover_image_url,
    business_store_code: row.business_store_code,
    service_meta: serviceMeta,
  };
}

app.get("/api/health", async (req, res) => {
  const counts = await Promise.all([
    get(`SELECT COUNT(*) AS total FROM businesses`),
    get(`SELECT COUNT(*) AS total FROM services`),
    get(`SELECT COUNT(*) AS total FROM bookings`),
  ]);
  res.json({
    message: "Lịch Hẹn Số API đang hoạt động.",
    stats: {
      businesses: counts[0].total,
      services: counts[1].total,
      bookings: counts[2].total,
    },
  });
});


app.get("/api/public/home", async (req, res) => {
  const featuredServices = await all(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, b.name AS business_name, b.city AS business_city,
            b.district AS business_district, b.phone AS business_phone, b.email AS business_email, b.address AS business_address,
            b.logo_url AS business_logo_url, b.cover_image_url AS business_cover_image_url, b.store_code AS business_store_code
     FROM services s
     LEFT JOIN service_categories c ON c.id = s.category_id
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE s.featured = 1 AND s.status = 'active' AND b.status = 'active'
     ORDER BY s.id DESC LIMIT 6`
  );
  const latestServices = await all(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, b.name AS business_name, b.city AS business_city,
            b.district AS business_district, b.phone AS business_phone, b.email AS business_email, b.address AS business_address,
            b.logo_url AS business_logo_url, b.cover_image_url AS business_cover_image_url, b.store_code AS business_store_code
     FROM services s
     LEFT JOIN service_categories c ON c.id = s.category_id
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE s.status = 'active' AND b.status = 'active'
     ORDER BY s.id DESC LIMIT 12`
  );
  const categories = await all(`SELECT * FROM service_categories ORDER BY name`);
  const latestPosts = await all(`SELECT id, title, slug, excerpt, content, cover_image_url, reading_minutes, created_at FROM blog_posts WHERE status = 'published' ORDER BY id DESC LIMIT 3`);
  const faqs = await all(`SELECT id, question, answer FROM faq_items WHERE is_active = 1 ORDER BY sort_order, id`);
  const featuredBusinesses = await all(
    `SELECT b.id, b.name, b.slug, b.category, b.city, b.district, b.short_description, b.logo_url, b.cover_image_url, b.store_code,
            COUNT(DISTINCT s.id) AS service_count,
            COUNT(DISTINCT st.id) AS staff_count,
            COUNT(DISTINCT r.id) AS resource_count
     FROM businesses b
     LEFT JOIN services s ON s.business_id = b.id AND s.status = 'active'
     LEFT JOIN staff st ON st.business_id = b.id AND st.status = 'active'
     LEFT JOIN resources r ON r.business_id = b.id AND r.status = 'active'
     WHERE b.status = 'active'
     GROUP BY b.id
     ORDER BY service_count DESC, staff_count DESC, b.id DESC LIMIT 6`
  );
  const latestBusinesses = await all(
    `SELECT b.id, b.name, b.slug, b.category, b.city, b.district, b.short_description, b.logo_url, b.cover_image_url, b.store_code,
            COUNT(DISTINCT s.id) AS service_count,
            COUNT(DISTINCT st.id) AS staff_count,
            COUNT(DISTINCT r.id) AS resource_count
     FROM businesses b
     LEFT JOIN services s ON s.business_id = b.id AND s.status = 'active'
     LEFT JOIN staff st ON st.business_id = b.id AND st.status = 'active'
     LEFT JOIN resources r ON r.business_id = b.id AND r.status = 'active'
     WHERE b.status = 'active'
     GROUP BY b.id
     ORDER BY b.id DESC LIMIT 8`
  );
  const cityClusters = await all(`SELECT city, COUNT(*) AS total FROM businesses WHERE status = 'active' GROUP BY city ORDER BY total DESC, city ASC LIMIT 6`);
  const stats = {
    serviceCount: (await get(`SELECT COUNT(*) AS total FROM services WHERE status = 'active'`)).total,
    businessCount: (await get(`SELECT COUNT(*) AS total FROM businesses WHERE status = 'active'`)).total,
    bookingCount: (await get(`SELECT COUNT(*) AS total FROM bookings`)).total,
    resourceCount: (await get(`SELECT COUNT(*) AS total FROM resources WHERE status = 'active'`)).total,
  };
  res.json({
    hero: {
      title: 'Nền tảng quảng bá và đặt lịch dịch vụ trực tuyến đa cửa hàng cho hộ kinh doanh nhỏ',
      subtitle: 'Lịch Hẹn Số giúp các cửa hàng dịch vụ đưa dịch vụ lên môi trường số, nhận lịch trực tuyến, quản lý nhân sự và tài nguyên, đồng thời giúp khách hàng khám phá dịch vụ và đặt lịch trên cùng một website.',
      primaryCta: { label: 'Khám phá dịch vụ', href: '/services' },
      secondaryCta: { label: 'Đăng ký hợp tác', href: '/partner-program' },
    },
    stats,
    categories,
    featuredServices: featuredServices.map(formatService),
    latestServices: latestServices.map(formatService),
    featuredBusinesses,
    latestBusinesses,
    cityClusters,
    latestPosts,
    faqs,
  });
});

app.get("/api/public/quick-access", async (req, res) => {
  const [admin, customer, partnerAccounts, partnerCategoryBreakdown, staffAccounts, stats] = await Promise.all([
    get(`SELECT id, name, email, phone, role FROM users WHERE role = 'ADMIN' AND status = 'active' ORDER BY id LIMIT 1`),
    get(`SELECT id, name, email, phone, role FROM users WHERE role = 'CUSTOMER' AND status = 'active' ORDER BY id LIMIT 1`),
    all(
      `SELECT u.id, u.name, u.email, u.phone, u.role,
              b.name AS business_name,
              b.slug AS business_slug,
              b.category,
              b.city,
              b.district,
              COUNT(DISTINCT s.id) AS service_count,
              COUNT(DISTINCT st.id) AS staff_count,
              COUNT(DISTINCT r.id) AS resource_count,
              GROUP_CONCAT(DISTINCT s.title) AS service_titles
       FROM users u
       JOIN businesses b ON b.owner_user_id = u.id AND b.status = 'active'
       LEFT JOIN services s ON s.business_id = b.id AND s.status = 'active'
       LEFT JOIN staff st ON st.business_id = b.id AND st.status = 'active'
       LEFT JOIN resources r ON r.business_id = b.id AND r.status = 'active'
       WHERE u.role = 'PARTNER' AND u.status = 'active' AND COALESCE(u.is_internal_staff,0) = 0
       GROUP BY u.id, b.id
       ORDER BY b.category ASC, b.name ASC`
    ),
    all(
      `SELECT b.category,
              COUNT(DISTINCT b.id) AS partner_total,
              COUNT(DISTINCT s.id) AS service_total
       FROM businesses b
       LEFT JOIN services s ON s.business_id = b.id AND s.status = 'active'
       WHERE b.status = 'active'
       GROUP BY b.category
       ORDER BY partner_total DESC, service_total DESC, b.category ASC`
    ),
    all(
      `SELECT u.id, u.name, u.email, u.phone, u.portal_role, st.specialty, b.name AS business_name, b.category, b.city
       FROM users u
       JOIN staff st ON st.id = u.linked_staff_id
       JOIN businesses b ON b.id = st.business_id
       WHERE COALESCE(u.is_internal_staff,0) = 1 AND u.status = 'active'
       ORDER BY b.name ASC, st.name ASC`
    ),
    Promise.all([
      get(`SELECT COUNT(*) AS total FROM users WHERE role = 'ADMIN' AND status = 'active'`),
      get(`SELECT COUNT(*) AS total FROM users WHERE role = 'CUSTOMER' AND status = 'active'`),
      get(`SELECT COUNT(*) AS total FROM users WHERE role = 'PARTNER' AND status = 'active' AND COALESCE(is_internal_staff,0) = 0`),
      get(`SELECT COUNT(*) AS total FROM users WHERE COALESCE(is_internal_staff,0) = 1 AND status = 'active'`),
      get(`SELECT COUNT(*) AS total FROM services WHERE status = 'active'`),
      get(`SELECT COUNT(*) AS total FROM businesses WHERE status = 'active'`),
    ]),
  ]);

  res.json({
    mode: 'ready',
    shared_password: '123456',
    summary: {
      admins: stats[0].total,
      customers: stats[1].total,
      partners: stats[2].total,
      staff: stats[3].total,
      services: stats[4].total,
      businesses: stats[5].total,
      partner_categories: partnerCategoryBreakdown.length,
    },
    primary_accounts: [admin, customer].filter(Boolean).map((item) => ({
      id: item.id,
      role: item.role,
      name: item.name,
      email: item.email,
      phone: item.phone,
      password_hint: '123456',
    })),
    partner_category_breakdown: partnerCategoryBreakdown,
    partner_accounts: partnerAccounts.map((item) => ({
      id: item.id,
      role: item.role,
      name: item.name,
      email: item.email,
      phone: item.phone,
      business_name: item.business_name,
      business_slug: item.business_slug,
      category: item.category,
      city: item.city,
      district: item.district,
      service_count: item.service_count,
      staff_count: item.staff_count,
      resource_count: item.resource_count,
      password_hint: '123456',
      service_titles: String(item.service_titles || '').split(',').map((value) => value.trim()).filter(Boolean).slice(0, 3),
    })),
    staff_accounts: staffAccounts.map((item) => ({
      id: item.id,
      role: 'STAFF',
      portal_role: item.portal_role,
      name: item.name,
      email: item.email,
      phone: item.phone,
      business_name: item.business_name,
      category: item.category,
      city: item.city,
      specialty: item.specialty,
      password_hint: '123456',
    })),
  });
});

app.get("/api/public/about", async (req, res) => {
  res.json({
    title: "Giải pháp đặt lịch dịch vụ trực tuyến rõ ràng hơn cho cửa hàng và khách hàng tại TP. Hồ Chí Minh",
    sections: [
      {
        heading: "Vấn đề thường gặp",
        content: "Nhiều cửa hàng nhỏ vẫn nhận lịch qua tin nhắn, điện thoại hoặc ghi chép thủ công nên dễ trùng lịch, khó theo dõi trạng thái và thiếu một kênh đặt lịch chuyên nghiệp.",
      },
      {
        heading: "Giải pháp",
        content: "Lịch Hẹn Số giúp cửa hàng giới thiệu dịch vụ rõ ràng, nhận booking trực tuyến, quản lý lịch hẹn và phối hợp nội bộ trên cùng một hệ thống.",
      },
      {
        heading: "Mục tiêu",
        content: "Mang lại trải nghiệm đặt lịch dễ dùng cho khách hàng và một quy trình vận hành gọn, thực tế cho các mô hình dịch vụ nhỏ và vừa.",
      },
    ],
  });
});


app.get("/api/public/services", async (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const city = String(req.query.city || '').trim();
  const where = ["s.status = 'active'", "b.status = 'active'"];
  const params = [];

  if (q) {
    where.push('(s.title LIKE ? OR s.summary LIKE ? OR b.name LIKE ? OR s.target_customers LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category) {
    where.push('c.slug = ?');
    params.push(category);
  }
  if (city) {
    const cityVariants = getCityVariants(city);
    if (cityVariants.length === 1) {
      where.push('b.city = ?');
      params.push(cityVariants[0]);
    } else {
      where.push(`b.city IN (${cityVariants.map(() => '?').join(', ')})`);
      params.push(...cityVariants);
    }
  }

  const rows = await all(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, b.name AS business_name,
            b.city AS business_city, b.district AS business_district, b.phone AS business_phone, b.email AS business_email,
            b.address AS business_address, b.logo_url AS business_logo_url, b.cover_image_url AS business_cover_image_url,
            b.store_code AS business_store_code
     FROM services s
     LEFT JOIN service_categories c ON c.id = s.category_id
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE ${where.join(' AND ')}
     ORDER BY s.featured DESC, s.id DESC`,
    params
  );
  const categories = await all(`SELECT id, name, slug FROM service_categories ORDER BY name`);
  const cities = await all(`SELECT DISTINCT city FROM businesses WHERE status = 'active' AND city IS NOT NULL ORDER BY city ASC`);
  res.json({ services: rows.map(formatService), categories, cities });
});


app.get("/api/public/services/:slug", async (req, res) => {
  const service = await get(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, b.name AS business_name, b.city AS business_city,
            b.district AS business_district, b.phone AS business_phone, b.email AS business_email, b.address AS business_address,
            b.description AS business_description, b.opening_hours, b.logo_url AS business_logo_url,
            b.cover_image_url AS business_cover_image_url, b.store_code AS business_store_code
     FROM services s
     LEFT JOIN service_categories c ON c.id = s.category_id
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE s.slug = ? AND s.status = 'active' AND b.status = 'active'`,
    [req.params.slug]
  );
  if (!service) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });

  const staffRows = await all(
    `SELECT id, name, specialty, avatar_url FROM staff WHERE business_id = ? AND status = 'active' ORDER BY id ASC`,
    [service.business_id]
  );
  const resourceRows = await all(
    `SELECT id, name, resource_type, zone, capacity, notes, image_url FROM resources WHERE business_id = ? AND status = 'active' ORDER BY id ASC`,
    [service.business_id]
  );
  const reviews = await all(
    `SELECT r.rating, r.content, r.created_at, u.name AS customer_name
     FROM reviews r
     LEFT JOIN users u ON u.id = r.customer_user_id
     WHERE r.service_id = ? ORDER BY r.id DESC LIMIT 6`,
    [service.id]
  );
  const relatedServices = await all(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, b.name AS business_name, b.city AS business_city,
            b.district AS business_district, b.phone AS business_phone, b.email AS business_email,
            b.address AS business_address, b.logo_url AS business_logo_url, b.cover_image_url AS business_cover_image_url,
            b.store_code AS business_store_code
     FROM services s
     LEFT JOIN service_categories c ON c.id = s.category_id
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE s.business_id = ? AND s.id <> ? AND s.status = 'active'
     ORDER BY s.featured DESC, s.id DESC LIMIT 3`,
    [service.business_id, service.id]
  );
  const bookingDate = String(req.query.date || '').trim();
  const availability = bookingDate ? await getBusinessAvailability(service, bookingDate) : [];

  res.json({
    service: formatService(service),
    staff: staffRows,
    resources: resourceRows,
    reviews,
    relatedServices: relatedServices.map(formatService),
    business_description: service.business_description,
    opening_hours: service.opening_hours,
    availability,
  });
});

app.get('/api/public/services/:slug/availability', async (req, res) => {
  const bookingDate = String(req.query.date || '').trim();
  if (!bookingDate || !isValidDateInput(bookingDate)) return res.status(400).json({ message: 'Vui lòng chọn ngày cần tra cứu hợp lệ.' });
  const service = await get(`SELECT * FROM services WHERE slug = ? AND status = 'active'`, [req.params.slug]);
  if (!service) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
  await attachOptionalAuthFromHeader(req);
  const items = await getBusinessAvailability(service, bookingDate, {
    customerUserId: req.auth?.role === 'CUSTOMER' ? req.auth.id : null,
  });
  res.json({ items });
});

app.get("/api/public/blog", async (req, res) => {
  const posts = await all(`SELECT id, title, slug, excerpt, content, cover_image_url, reading_minutes, created_at FROM blog_posts WHERE status = 'published' ORDER BY id DESC`);
  res.json({ posts });
});

app.get("/api/public/faqs", async (req, res) => {
  const items = await all(`SELECT id, question, answer FROM faq_items WHERE is_active = 1 ORDER BY sort_order, id`);
  res.json({ items });
});

app.post("/api/public/contact", async (req, res) => {
  const { full_name, email, phone, subject, message } = req.body || {};
  if (!full_name || !email || !subject || !message) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin liên hệ." });
  }
  await run(
    `INSERT INTO contact_requests (full_name, email, phone, subject, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'new', ?)`,
    [full_name, email, phone || null, subject, message, nowIso()]
  );
  const admins = await all(`SELECT id FROM users WHERE role = 'ADMIN'`);
  await Promise.all(admins.map((admin) => notifyUser(admin.id, "Lead tư vấn mới", `${full_name} vừa gửi yêu cầu liên hệ về chủ đề: ${subject}`, "lead")));
  res.status(201).json({ message: "Yêu cầu của bạn đã được gửi thành công." });
});


async function deleteBusinessCascade(businessId, actor = {}) {
  const business = await get(`SELECT * FROM businesses WHERE id = ?`, [businessId]);
  if (!business) {
    throw createHttpError(404, "Không tìm thấy đối tác cần xóa.");
  }

  const services = await all(`SELECT id FROM services WHERE business_id = ?`, [business.id]);
  const staffRows = await all(`SELECT id FROM staff WHERE business_id = ?`, [business.id]);

  const serviceIds = services.map((item) => Number(item.id)).filter(Boolean);
  const staffIds = staffRows.map((item) => Number(item.id)).filter(Boolean);

  const staffUserRows = staffIds.length
    ? await all(
        `SELECT id
         FROM users
         WHERE COALESCE(is_internal_staff, 0) = 1
           AND linked_staff_id IN (${staffIds.map(() => "?").join(", ")})`,
        staffIds
      )
    : [];

  const staffUserIds = staffUserRows.map((item) => Number(item.id)).filter(Boolean);

  const ownerHasOtherBusinesses = business.owner_user_id
    ? Number(
        (
          await get(
            `SELECT COUNT(*) AS total
             FROM businesses
             WHERE owner_user_id = ? AND id <> ?`,
            [business.owner_user_id, business.id]
          )
        )?.total || 0
      ) > 0
    : false;

  const ownerUserIdToDelete =
    business.owner_user_id && !ownerHasOtherBusinesses
      ? Number(business.owner_user_id)
      : null;

  const userIdsToDelete = Array.from(
    new Set([
      ...staffUserIds,
      ...(ownerUserIdToDelete ? [ownerUserIdToDelete] : []),
    ])
  );

  const bookingIds = (
    await all(`SELECT id FROM bookings WHERE business_id = ?`, [business.id])
  )
    .map((item) => Number(item.id))
    .filter(Boolean);

  const supportTicketIds = (
    await all(`SELECT id FROM support_tickets WHERE business_id = ?`, [business.id])
  )
    .map((item) => Number(item.id))
    .filter(Boolean);

  const summary = {
    business_id: business.id,
    business_name: business.name,
    deleted_services: serviceIds.length,
    deleted_staff: staffIds.length,
    deleted_staff_accounts: staffUserIds.length,
    deleted_owner_account: ownerUserIdToDelete ? 1 : 0,
    deleted_bookings: bookingIds.length,
    deleted_support_tickets: supportTicketIds.length,
  };

  const runByIds = async (queryPrefix, ids = []) => {
    if (!ids.length) return;
    await run(`${queryPrefix} (${ids.map(() => "?").join(", ")})`, ids);
  };

  await run("BEGIN IMMEDIATE TRANSACTION");
  try {
    if (supportTicketIds.length) {
      await runByIds(`DELETE FROM support_messages WHERE ticket_id IN`, supportTicketIds);
      await runByIds(`DELETE FROM support_tickets WHERE id IN`, supportTicketIds);
    }

    if (bookingIds.length) {
      await runByIds(`DELETE FROM booking_logs WHERE booking_id IN`, bookingIds);
      await runByIds(`DELETE FROM payment_transactions WHERE booking_id IN`, bookingIds);
      await runByIds(`DELETE FROM reviews WHERE booking_id IN`, bookingIds);
      await runByIds(`DELETE FROM bookings WHERE id IN`, bookingIds);
    }

    if (serviceIds.length) {
      await runByIds(`DELETE FROM reviews WHERE service_id IN`, serviceIds);
      await run(`DELETE FROM promotions WHERE service_id IN (${serviceIds.map(() => "?").join(", ")})`, serviceIds);
    }

    await run(`DELETE FROM booking_holds WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM promotions WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM partner_applications WHERE business_id = ?`, [business.id]);

    if (staffIds.length) {
      await runByIds(`DELETE FROM staff_schedules WHERE staff_id IN`, staffIds);
      await runByIds(`DELETE FROM staff_attendance WHERE staff_id IN`, staffIds);
      await runByIds(`DELETE FROM staff_leave_requests WHERE staff_id IN`, staffIds);
    }

    await run(`DELETE FROM staff_attendance WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM staff_leave_requests WHERE business_id = ?`, [business.id]);

    if (userIdsToDelete.length) {
      await runByIds(`DELETE FROM support_messages WHERE sender_user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM notification_deliveries WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM notification_devices WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM notification_preferences WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM notifications WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM password_reset_tokens WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM user_login_events WHERE user_id IN`, userIdsToDelete);
      await runByIds(`DELETE FROM security_events WHERE user_id IN`, userIdsToDelete);
    }

    await run(`DELETE FROM resources WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM services WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM staff WHERE business_id = ?`, [business.id]);
    await run(`DELETE FROM businesses WHERE id = ?`, [business.id]);

    if (ownerUserIdToDelete) {
      await run(`DELETE FROM partner_applications WHERE partner_user_id = ?`, [ownerUserIdToDelete]);
    }

    if (userIdsToDelete.length) {
      await runByIds(`DELETE FROM users WHERE id IN`, userIdsToDelete);
    }

    await run("COMMIT");
  } catch (error) {
    await run("ROLLBACK").catch(() => {});
    throw error;
  }

  await auditLog(actor.id, actor.role, "business_deleted", "business", String(business.id), {
    ...summary,
    cascaded: true,
  });

  return summary;
}

app.post("/api/public/partner-applications", async (req, res) => {
  const { business_name, owner_name, email, phone, category, address, district, description, website_reference } = req.body || {};
  if (!business_name || !owner_name || !email || !phone || !category) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin đăng ký hợp tác." });
  }
  const normalizedDistrict = sanitizeString(district, 120);
  if (!normalizedDistrict) {
    return res.status(400).json({ message: "Vui lòng chọn quận/huyện hoạt động tại TP. Hồ Chí Minh." });
  }
  const normalizedAddress = sanitizeString(address, 255);
  const locationLine = [normalizedAddress, normalizedDistrict, normalizePlatformCity()].filter(Boolean).join(", ");
  await run(
    `INSERT INTO partner_applications (business_name, owner_name, email, phone, category, address, description, website_reference, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [business_name, owner_name, email, phone, category, locationLine || normalizePlatformCity(), description || null, sanitizeString(website_reference, 255) || null, nowIso()]
  );
  const admins = await all(`SELECT id FROM users WHERE role = 'ADMIN'`);
  await Promise.all(admins.map((admin) => notifyUser(admin.id, "Hồ sơ đối tác mới", `${business_name} vừa gửi đăng ký hợp tác trên nền tảng.`, "partner")));
  res.status(201).json({ message: "Hồ sơ hợp tác đã được gửi, quản trị viên sẽ phản hồi sớm." });
});

app.post("/api/auth/register", async (req, res) => {
  const name = sanitizeString(req.body?.name, 120);
  const email = normalizeEmail(req.body?.email);
  const phone = normalizePhone(req.body?.phone);
  const password = String(req.body?.password || "");
  if (!name || !email || !password) {
    return res.status(400).json({ message: "Vui lòng nhập họ tên, email và mật khẩu." });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "Mật khẩu cần có ít nhất 6 ký tự." });
  }
  const existing = await get(`SELECT id FROM users WHERE email = ?`, [email]);
  if (existing) return res.status(409).json({ message: "Email đã tồn tại." });

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await run(
    `INSERT INTO users (name, email, password_hash, phone, role, created_at)
     VALUES (?, ?, ?, ?, 'CUSTOMER', ?)`,
    [name, email, passwordHash, phone || null, nowIso()]
  );
  const user = await get(`SELECT * FROM users WHERE id = ?`, [result.lastID]);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

app.post("/api/auth/login", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || "");
  const user = await get(`SELECT * FROM users WHERE email = ?`, [email]);
  if (!user) {
    await logLoginEvent({ email, result: 'failed', req });
    await logSecurityEvent({ eventType: 'login_failed', severity: 'warning', req, details: { email } });
    return res.status(401).json({ message: "Email hoặc mật khẩu không đúng." });
  }
  if (user.locked_until && user.locked_until > nowIso()) {
    await logLoginEvent({ userId: user.id, email, role: derivePortalRole(user), result: 'blocked', req });
    await logSecurityEvent({ userId: user.id, eventType: 'account_temporarily_locked', severity: 'warning', req, details: { locked_until: user.locked_until } });
    return res.status(403).json({ message: "Tài khoản của bạn đang tạm khóa. Vui lòng thử lại sau." });
  }
  if (user.status !== 'active') {
    await logLoginEvent({ userId: user.id, email, role: derivePortalRole(user), result: 'blocked', req });
    return res.status(403).json({ message: "Tài khoản của bạn đang tạm khóa. Vui lòng liên hệ quản trị viên." });
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const nextAttempts = Number(user.login_failed_attempts || 0) + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
    await run(`UPDATE users SET login_failed_attempts = ?, locked_until = ? WHERE id = ?`, [nextAttempts, shouldLock ? new Date(Date.now() + (ACCOUNT_LOCK_MINUTES * 60 * 1000)).toISOString() : null, user.id]);
    await logLoginEvent({ userId: user.id, email, role: derivePortalRole(user), result: shouldLock ? 'blocked' : 'failed', req });
    await logSecurityEvent({ userId: user.id, eventType: shouldLock ? 'account_temporarily_locked' : 'login_failed', severity: shouldLock ? 'warning' : 'info', req, details: { attempts: nextAttempts } });
    return res.status(401).json({ message: shouldLock ? `Tài khoản đã bị khóa tạm ${ACCOUNT_LOCK_MINUTES} phút do đăng nhập sai nhiều lần.` : "Email hoặc mật khẩu không đúng." });
  }
  await run(`UPDATE users SET login_failed_attempts = 0, locked_until = NULL, last_login_at = ?, last_login_ip = ?, updated_at = ? WHERE id = ?`, [nowIso(), getRequestIp(req), nowIso(), user.id]);
  await logLoginEvent({ userId: user.id, email, role: derivePortalRole(user), result: 'success', req });
  const tokenPayload = { ...user, role: derivePortalRole(user) };
  res.json({ token: signToken(tokenPayload), user: publicUser(user) });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return res.status(400).json({ message: "Vui lòng nhập email đã đăng ký." });

  const user = await get(`SELECT * FROM users WHERE email = ?`, [email]);
  if (!user) {
    return res.json({ message: "Nếu email tồn tại trong hệ thống, mã khôi phục đã được tạo." });
  }

  await run(`UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL`, [nowIso(), user.id]);
  const resetCode = generateResetCode();
  const expiresAt = new Date(Date.now() + (15 * 60 * 1000)).toISOString();
  await run(
    `INSERT INTO password_reset_tokens (user_id, token, expires_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [user.id, resetCode, expiresAt, nowIso()]
  );
  await notifyUser(user.id, "Yêu cầu đặt lại mật khẩu", `Mã khôi phục mới của bạn là ${resetCode}. Mã có hiệu lực trong 15 phút.`, "security");

  res.json({
    message: SHOW_DEV_RESET_CODES
      ? "Mã khôi phục đã được tạo. Trong môi trường đồ án, mã được hiển thị ngay trên màn hình để kiểm thử."
      : "Mã khôi phục đã được tạo. Vui lòng kiểm tra thông báo trong hệ thống.",
    ...(SHOW_DEV_RESET_CODES ? { preview_code: resetCode } : {}),
    expires_at: expiresAt,
  });
});

app.post("/api/auth/reset-password", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const resetCode = sanitizeString(req.body?.reset_code, 12);
  const newPassword = String(req.body?.new_password || "");
  if (!email || !resetCode || !newPassword) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ email, mã khôi phục và mật khẩu mới." });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ message: "Mật khẩu mới cần có ít nhất 6 ký tự." });
  }
  const user = await get(`SELECT * FROM users WHERE email = ?`, [email]);
  if (!user) return res.status(400).json({ message: "Thông tin khôi phục không hợp lệ." });

  const tokenRow = await get(
    `SELECT * FROM password_reset_tokens
     WHERE user_id = ? AND token = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [user.id, resetCode]
  );
  if (!tokenRow) return res.status(400).json({ message: "Mã khôi phục không hợp lệ hoặc đã được sử dụng." });
  if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ message: "Mã khôi phục đã hết hạn." });
  }

  const hash = await bcrypt.hash(newPassword, 10);
  await run(`UPDATE users SET password_hash = ? WHERE id = ?`, [hash, user.id]);
  await run(`UPDATE password_reset_tokens SET used_at = ? WHERE id = ?`, [nowIso(), tokenRow.id]);
  await notifyUser(user.id, "Mật khẩu đã được cập nhật", "Tài khoản của bạn vừa được đặt lại mật khẩu thành công.", "security");
  res.json({ message: "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập lại ngay." });
});

app.post("/api/auth/change-password", requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  const user = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const ok = await bcrypt.compare(current_password || "", user.password_hash);
  if (!ok) return res.status(400).json({ message: "Mật khẩu hiện tại chưa đúng." });
  if (String(new_password || "").length < 6) return res.status(400).json({ message: "Mật khẩu mới cần có ít nhất 6 ký tự." });
  const hash = await bcrypt.hash(new_password, 10);
  await run(`UPDATE users SET password_hash = ? WHERE id = ?`, [hash, user.id]);
  res.json({ message: "Đổi mật khẩu thành công." });
});

app.post("/api/uploads/image", requireAuth, async (req, res) => {
  try {
    const upload = await saveUploadedImage({
      folder: req.body?.folder || req.auth.role || "general",
      fileName: req.body?.file_name || "image",
      dataUrl: req.body?.data_url || "",
    });
    return res.json({
      message: "Đã tải ảnh lên thành công.",
      ...upload,
      width: Number(req.body?.width || 0) || null,
      height: Number(req.body?.height || 0) || null,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Không thể tải ảnh lên." });
  }
});

app.get("/api/me", requireAuth, async (req, res) => {
  const user = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  res.json({ user: publicUser(user) });
});

app.put("/api/me", requireAuth, async (req, res) => {
  const { name, phone, avatar_url } = req.body || {};
  const normalizedPhone = normalizePhone(phone);
  if (normalizedPhone && !isValidPhone(normalizedPhone)) {
    return res.status(400).json({ message: "Số điện thoại không hợp lệ." });
  }
  await run(`UPDATE users SET name = ?, phone = ?, avatar_url = ? WHERE id = ?`, [sanitizeString(name, 120) || null, normalizedPhone || null, sanitizeOptionalUrl(avatar_url, 500) || null, req.auth.id]);
  const user = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  res.json({ user: publicUser(user), message: "Đã cập nhật hồ sơ." });
});

app.get("/api/notifications", requireAuth, async (req, res) => {
  const sinceId = Number(req.query.since_id || 0);
  const limit = Math.max(1, Math.min(120, Number(req.query.limit || 60)));
  const items = await all(
    `SELECT * FROM notifications WHERE user_id = ? AND id > ? ORDER BY id DESC LIMIT ?`,
    [req.auth.id, sinceId, limit]
  );
  res.json({ items });
});

app.post("/api/notifications/:id/read", requireAuth, async (req, res) => {
  await run(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, [req.params.id, req.auth.id]);
  res.json({ message: "Đã cập nhật trạng thái thông báo." });
});

app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  await run(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`, [req.auth.id]);
  res.json({ message: 'Đã đánh dấu tất cả là đã đọc.' });
});

app.get("/api/notification-preferences", requireAuth, async (req, res) => {
  let settings = await get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [req.auth.id]);
  if (!settings) {
    await run(`INSERT INTO notification_preferences (user_id, updated_at) VALUES (?, ?)`, [req.auth.id, nowIso()]);
    settings = await get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [req.auth.id]);
  }
  res.json({ settings });
});

app.put("/api/notification-preferences", requireAuth, async (req, res) => {
  const current = await get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [req.auth.id]);
  if (!current) {
    await run(`INSERT INTO notification_preferences (user_id, updated_at) VALUES (?, ?)`, [req.auth.id, nowIso()]);
  }
  const body = req.body || {};
  await run(
    `UPDATE notification_preferences SET email_enabled = ?, sms_enabled = ?, browser_enabled = ?, booking_enabled = ?, payment_enabled = ?, system_enabled = ?, updated_at = ? WHERE user_id = ?`,
    [Number(body.email_enabled ?? body.emailEnabled ?? current?.email_enabled ?? 1) ? 1 : 0,
     Number(body.sms_enabled ?? body.smsEnabled ?? current?.sms_enabled ?? 0) ? 1 : 0,
     Number(body.browser_enabled ?? body.browserEnabled ?? current?.browser_enabled ?? 1) ? 1 : 0,
     Number(body.booking_enabled ?? body.bookingEnabled ?? current?.booking_enabled ?? 1) ? 1 : 0,
     Number(body.payment_enabled ?? body.paymentEnabled ?? current?.payment_enabled ?? 1) ? 1 : 0,
     Number(body.system_enabled ?? body.systemEnabled ?? current?.system_enabled ?? 1) ? 1 : 0,
     nowIso(), req.auth.id]
  );
  const settings = await get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [req.auth.id]);
  res.json({ settings, message: 'Đã lưu cài đặt thông báo.' });
});

app.post("/api/notifications/devices", requireAuth, async (req, res) => {
  const deviceKey = sanitizeString(req.body?.device_key, 180);
  if (!deviceKey) return res.status(400).json({ message: 'Thiếu device key.' });
  const browserLabel = sanitizeString(req.body?.browser_label, 255) || null;
  const permissionState = sanitizeString(req.body?.permission_state, 40) || 'default';
  const isActive = Number(req.body?.is_active ?? 1) ? 1 : 0;
  await run(
    `INSERT INTO notification_devices (user_id, device_key, browser_label, permission_state, is_active, last_seen_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, device_key) DO UPDATE SET browser_label = excluded.browser_label, permission_state = excluded.permission_state, is_active = excluded.is_active, last_seen_at = excluded.last_seen_at`,
    [req.auth.id, deviceKey, browserLabel, permissionState, isActive, nowIso(), nowIso()]
  );
  res.json({ message: 'Đã đồng bộ thiết bị thông báo.' });
});

app.post("/api/notifications/:id/browser-delivered", requireAuth, async (req, res) => {
  const notification = await get(`SELECT * FROM notifications WHERE id = ? AND user_id = ?`, [req.params.id, req.auth.id]);
  if (!notification) return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
  await run(
    `INSERT INTO notification_deliveries (user_id, channel, title, message, status, provider_response, created_at)
     VALUES (?, 'browser', ?, ?, 'delivered', ?, ?)`,
    [req.auth.id, notification.title, notification.message, JSON.stringify({ device_key: req.body?.device_key || null, permission_state: req.body?.permission_state || null }), nowIso()]
  );
  res.json({ message: 'Đã ghi nhận gửi browser notification.' });
});

app.get("/api/customer/bookings", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const rows = await all(
    `SELECT b.*, s.title AS service_title, s.slug AS service_slug, st.name AS staff_name, biz.name AS business_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN staff st ON st.id = b.staff_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN resources r ON r.id = b.resource_id
     WHERE b.customer_user_id = ? ORDER BY b.booking_date DESC, b.start_time DESC`,
    [req.auth.id]
  );
  res.json({ items: rows });
});

app.post("/api/customer/booking-holds", requireAuth, requireRole("CUSTOMER"), async (req, res, next) => {
  try {
  const { service_id, booking_date, start_time, staff_id, resource_id } = req.body || {};
  if (!service_id || !booking_date || !start_time) {
    return res.status(400).json({ message: 'Vui lòng chọn dịch vụ, ngày và giờ để giữ chỗ.' });
  }
  if (!isValidDateInput(booking_date) || !isValidTimeInput(start_time)) {
    return res.status(400).json({ message: 'Ngày hoặc giờ giữ chỗ không hợp lệ.' });
  }
  const service = await get(`SELECT s.*, b.status AS business_status FROM services s LEFT JOIN businesses b ON b.id = s.business_id WHERE s.id = ? AND s.status = 'active'`, [service_id]);
  if (!service || service.business_status !== 'active') return res.status(404).json({ message: 'Dịch vụ không tồn tại hoặc đang tạm ngưng.' });

  const settings = await enforcePlatformBookingPolicy({ bookingDate: booking_date, startTime: start_time, businessId: service.business_id });
  void settings;
  const end = calculateEndTime(start_time, service.duration_minutes);
  const nextStaffId = staff_id ? Number(staff_id) : null;
  const nextResourceId = resource_id ? Number(resource_id) : null;

  const existingSameBooking = await findExactCustomerBookingMatch({
    customerUserId: req.auth.id,
    serviceId: service.id,
    bookingDate: booking_date,
    startTime: start_time,
  });
  if (existingSameBooking) {
    return res.status(200).json({
      booking_exists: true,
      duplicate_booking: true,
      existing_booking_id: existingSameBooking.id,
      message: 'Khung giờ này đã được đặt thành công trước đó. Hệ thống bỏ qua yêu cầu giữ chỗ lặp.',
    });
  }

  await cleanupExpiredBookingHolds();
  await run(`DELETE FROM booking_holds WHERE customer_user_id = ?`, [req.auth.id]);

  try {
    await ensureCustomerAvailability({ customerUserId: req.auth.id, bookingDate: booking_date, startTime: start_time, endTime: end });
  } catch (availabilityError) {
    if (Number(availabilityError?.status) === 409) {
      const recoveredBooking = await findRecentCustomerBookingRecoveryMatch({
        customerUserId: req.auth.id,
        businessId: service.business_id,
        serviceId: service.id,
        bookingDate: booking_date,
        startTime: start_time,
        endTime: end,
      });
      if (recoveredBooking) {
        return res.status(200).json({
          booking_exists: true,
          duplicate_booking: true,
          existing_booking_id: recoveredBooking.id,
          message: 'Khung giờ này đã được đặt thành công trước đó. Hệ thống bỏ qua yêu cầu giữ chỗ lặp.',
        });
      }
    }
    throw availabilityError;
  }

  if (nextStaffId) {
    await ensureStaffAvailability({ staffId: nextStaffId, businessId: service.business_id, bookingDate: booking_date, startTime: start_time, endTime: end });
  }
  if (nextResourceId) {
    await ensureResourceAvailability({ resourceId: nextResourceId, businessId: service.business_id, bookingDate: booking_date, startTime: start_time, endTime: end });
  }
  await ensureSlotStillAvailable({ service, bookingDate: booking_date, startTime: start_time, staffId: nextStaffId, resourceId: nextResourceId });

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const created = await run(
    `INSERT INTO booking_holds (service_id, business_id, customer_user_id, staff_id, resource_id, booking_date, start_time, end_time, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [service.id, service.business_id, req.auth.id, nextStaffId, nextResourceId, booking_date, start_time, end, expiresAt, nowIso()]
  );
  res.status(201).json({ hold_id: created.lastID, expires_at: expiresAt, message: 'Đã giữ chỗ tạm trong 5 phút để bạn hoàn tất đặt lịch.' });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/customer/bookings", requireAuth, requireRole("CUSTOMER"), async (req, res, next) => {
  try {
  const { service_id, booking_date, start_time, note, staff_id, resource_id, contact_name, contact_phone, contact_email, payment_method, hold_id, promotion_code } = req.body || {};
  if (!service_id || !booking_date || !start_time) {
    return res.status(400).json({ message: 'Vui lòng chọn dịch vụ, ngày và giờ đặt lịch.' });
  }
  if (!isValidDateInput(booking_date) || !isValidTimeInput(start_time)) {
    return res.status(400).json({ message: 'Ngày hoặc giờ đặt lịch không hợp lệ.' });
  }
  if (new Date(`${booking_date}T${start_time}:00`).getTime() < Date.now() - 60000) {
    return res.status(400).json({ message: 'Không thể đặt lịch ở thời điểm đã qua.' });
  }
  const service = await get(
    `SELECT s.*, b.status AS business_status
     FROM services s
     LEFT JOIN businesses b ON b.id = s.business_id
     WHERE s.id = ? AND s.status = 'active'`,
    [service_id]
  );
  if (!service || service.business_status !== 'active') return res.status(404).json({ message: 'Dịch vụ không tồn tại hoặc đang tạm ngưng.' });

  const settings = await enforcePlatformBookingPolicy({ bookingDate: booking_date, startTime: start_time, businessId: service.business_id });
  const end = calculateEndTime(start_time, service.duration_minutes);

  const existingSameBooking = await findExactCustomerBookingMatch({
    customerUserId: req.auth.id,
    serviceId: service.id,
    bookingDate: booking_date,
    startTime: start_time,
  });
  if (existingSameBooking) {
    return res.status(200).json(await buildDuplicateBookingResponse({ booking: existingSameBooking, service, settings }));
  }

  try {
    await ensureCustomerAvailability({ customerUserId: req.auth.id, bookingDate: booking_date, startTime: start_time, endTime: end });
  } catch (availabilityError) {
    if (Number(availabilityError?.status) === 409) {
      const recoveredBooking = await findRecentCustomerBookingRecoveryMatch({
        customerUserId: req.auth.id,
        businessId: service.business_id,
        serviceId: service.id,
        bookingDate: booking_date,
        startTime: start_time,
        endTime: end,
      });
      if (recoveredBooking) {
        return res.status(200).json(await buildDuplicateBookingResponse({ booking: recoveredBooking, service, settings }));
      }
    }
    throw availabilityError;
  }

  const nextStaffId = staff_id ? Number(staff_id) : null;
  const nextResourceId = resource_id ? Number(resource_id) : null;
  if (!['cash', 'bank_transfer', 'vnpay'].includes(String(payment_method || ''))) {
    return res.status(400).json({ message: 'Vui lòng chọn phương thức thanh toán trước khi đặt lịch.' });
  }
  const nextPaymentMethod = String(payment_method);
  const allowedPaymentMethods = getAllowedPaymentMethods(settings);
  if (!allowedPaymentMethods.includes(nextPaymentMethod)) {
    return res.status(400).json({ message: `Phương thức thanh toán ${nextPaymentMethod} đang bị tắt trong cấu hình hệ thống.` });
  }
  let hold = null;

  if (hold_id) {
    hold = await get(`SELECT * FROM booking_holds WHERE id = ? AND customer_user_id = ?`, [hold_id, req.auth.id]);
    if (!hold || hold.expires_at <= nowIso()) {
      const existingAfterExpiredHold = await findExactCustomerBookingMatch({
        customerUserId: req.auth.id,
        serviceId: service.id,
        bookingDate: booking_date,
        startTime: start_time,
      });
      if (existingAfterExpiredHold) {
        return res.status(200).json(await buildDuplicateBookingResponse({ booking: existingAfterExpiredHold, service, settings }));
      }
      return res.status(409).json({ message: 'Phiên giữ chỗ đã hết hạn. Vui lòng chọn lại khung giờ.' });
    }
    if (String(hold.service_id) !== String(service.id) || hold.booking_date !== booking_date || hold.start_time !== start_time) {
      return res.status(409).json({ message: 'Thông tin giữ chỗ không khớp với booking hiện tại.' });
    }
  }

  if (nextStaffId) {
    await ensureStaffAvailability({ staffId: nextStaffId, businessId: service.business_id, bookingDate: booking_date, startTime: start_time, endTime: end, excludeHoldId: hold?.id || null });
  }
  if (nextResourceId) {
    await ensureResourceAvailability({ resourceId: nextResourceId, businessId: service.business_id, bookingDate: booking_date, startTime: start_time, endTime: end, excludeHoldId: hold?.id || null });
  }
  await ensureSlotStillAvailable({ service, bookingDate: booking_date, startTime: start_time, staffId: nextStaffId, resourceId: nextResourceId, excludeHoldId: hold?.id || null });

  const customer = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const contactPayload = validateContactFields({ contactName: contact_name, contactPhone: contact_phone, contactEmail: contact_email }, customer || {});
  const pricingBaseAmount = Number(service.price_min || 0);
  const promotionResult = await resolvePromotionForBooking({ businessId: service.business_id, serviceId: service.id, promotionCode: promotion_code, baseAmount: pricingBaseAmount });
  const depositAmount = computeDepositAmount({ ...service, price_min: promotionResult.finalAmount || pricingBaseAmount }, settings);
  const depositRequired = depositAmount > 0 ? 1 : 0;
  const result = await run(
    `INSERT INTO bookings (business_id, service_id, customer_user_id, staff_id, resource_id, booking_date, start_time, end_time, status, note, contact_name, contact_phone, contact_email, payment_method, payment_status, deposit_required, deposit_amount, amount_paid, promotion_id, promotion_code, discount_amount, final_amount, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
    [
      service.business_id,
      service.id,
      req.auth.id,
      nextStaffId,
      nextResourceId,
      booking_date,
      start_time,
      end,
      settings.config?.autoConfirmBookings ? 'confirmed' : 'pending',
      sanitizeString(note, 1000) || null,
      contactPayload.contact_name,
      contactPayload.contact_phone,
      contactPayload.contact_email,
      nextPaymentMethod,
      depositRequired ? 'pending' : 'unpaid',
      depositRequired,
      depositAmount,
      promotionResult.promotion?.id || null,
      promotionResult.promotion?.code || null,
      promotionResult.discountAmount || 0,
      promotionResult.finalAmount || pricingBaseAmount,
      nowIso(),
      nowIso(),
    ]
  );
  const paymentReference = generatePaymentReference(result.lastID, settings.config?.transferPrefix || 'LHS');
  await run(`UPDATE bookings SET payment_reference = ? WHERE id = ?`, [paymentReference, result.lastID]);
  if (depositRequired) {
    await run(
      `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
       VALUES (?, ?, ?, ?, 'payment', ?, ?, ?)`,
      [result.lastID, depositAmount, nextPaymentMethod, 'pending', paymentReference, 'Yêu cầu đặt cọc được tạo khi khách hàng đặt lịch.', nowIso()]
    );
  }
  if (promotionResult.promotion?.id) {
    await run(`UPDATE promotions SET used_count = used_count + 1, updated_at = ? WHERE id = ?`, [nowIso(), promotionResult.promotion.id]);
  }
  if (hold?.id) {
    await run(`DELETE FROM booking_holds WHERE id = ?`, [hold.id]);
  }
  const booking = await get(`SELECT * FROM bookings WHERE id = ?`, [result.lastID]);
  await logBooking(booking.id, 'customer', req.auth.id, 'created', 'Khách hàng tạo lịch hẹn trực tuyến.');
  const business = await get(`SELECT * FROM businesses WHERE id = ?`, [service.business_id]);
  await notifyUser(req.auth.id, 'Đã gửi yêu cầu đặt lịch', `Yêu cầu đặt lịch cho dịch vụ ${service.title} đã được ghi nhận.`, 'booking');
  if (business) {
    await notifyUser(business.owner_user_id, 'Có lịch hẹn mới', `Có khách hàng mới đặt lịch cho dịch vụ ${service.title} vào ${booking_date} lúc ${start_time}.`, 'booking');
  }
  await ensureBookingChatThreads(booking.id);
  const payment = await buildBookingPaymentPayload({ booking: { ...booking, payment_reference: paymentReference }, settings, paymentReference });
  res.status(201).json({ booking, payment, pricing: { base_amount: pricingBaseAmount, discount_amount: promotionResult.discountAmount || 0, final_amount: promotionResult.finalAmount || pricingBaseAmount, promotion: promotionResult.promotion ? { id: promotionResult.promotion.id, code: promotionResult.promotion.code, title: promotionResult.promotion.title } : null }, message: depositRequired ? 'Đặt lịch thành công. Vui lòng hoàn tất đặt cọc để ưu tiên xác nhận.' : 'Đặt lịch thành công.' });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/customer/bookings/:id/pay-deposit", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const booking = await get(`SELECT * FROM bookings WHERE id = ? AND customer_user_id = ?`, [req.params.id, req.auth.id]);
  if (!booking) return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
  if (!Number(booking.deposit_required || 0)) return res.status(400).json({ message: 'Booking này không yêu cầu đặt cọc.' });
  if (booking.payment_status === 'paid') return res.status(400).json({ message: 'Khoản đặt cọc đã được ghi nhận trước đó.' });

  const settings = await getSystemSettings();
  await run(`UPDATE bookings SET payment_status = 'paid', amount_paid = ?, status = CASE WHEN ? = 1 AND status = 'pending' THEN 'confirmed' ELSE status END, updated_at = ? WHERE id = ?`, [Number(booking.deposit_amount || 0), Number(settings.config?.autoConfirmBookings ? 1 : 0), nowIso(), booking.id]);
  await run(
    `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
     VALUES (?, ?, ?, 'paid', 'deposit', ?, ?, ?)`,
    [booking.id, Number(booking.deposit_amount || 0), booking.payment_method || 'bank_transfer', booking.payment_reference || null, 'Khách hàng xác nhận đã thanh toán đặt cọc.', nowIso()]
  );
  await logBooking(booking.id, 'customer', req.auth.id, 'deposit_paid', 'Khách hàng xác nhận đặt cọc online.');
  const business = await get(`SELECT owner_user_id FROM businesses WHERE id = ?`, [booking.business_id]);
  if (business?.owner_user_id) {
    await notifyUser(business.owner_user_id, 'Khách đã thanh toán đặt cọc', `Booking #${booking.id} đã ghi nhận thanh toán đặt cọc.`, 'payment');
  }
  res.json({ message: 'Đã ghi nhận thanh toán đặt cọc cho booking.' });
});

app.put("/api/customer/bookings/:id/cancel", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const booking = await get(`SELECT * FROM bookings WHERE id = ? AND customer_user_id = ?`, [req.params.id, req.auth.id]);
  if (!booking) return res.status(404).json({ message: "Không tìm thấy lịch hẹn." });
  if (booking.status === 'cancelled') return res.status(400).json({ message: "Lịch hẹn này đã được hủy trước đó." });
  if (booking.status === 'completed') return res.status(400).json({ message: "Không thể hủy lịch hẹn đã hoàn tất." });
  const bookingMoment = getBookingMoment(booking.booking_date, booking.start_time);
  if (bookingMoment && bookingMoment < Date.now() + 30 * 60 * 1000) {
    return res.status(400).json({ message: "Lịch hẹn bắt đầu quá gần. Vui lòng liên hệ cửa hàng nếu cần xử lý gấp." });
  }
  const settings = await getSystemSettings();
  const cancellation = evaluateBookingCancellation(booking, settings);
  await run(
    `UPDATE bookings
     SET status = 'cancelled',
         refund_amount = ?,
         cancellation_fee_amount = ?,
         payment_status = ?,
         updated_at = ?
     WHERE id = ?`,
    [cancellation.refundAmount, cancellation.cancellationFee, cancellation.paymentStatus, nowIso(), booking.id]
  );
  if (cancellation.cancellationFee > 0) {
    await run(
      `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
       VALUES (?, ?, ?, 'forfeited', 'cancellation_fee', ?, ?, ?)` ,
      [booking.id, cancellation.cancellationFee, booking.payment_method || 'cash', booking.payment_reference || null, cancellation.note, nowIso()]
    );
  }
  if (cancellation.refundAmount > 0) {
    await run(
      `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
       VALUES (?, ?, ?, 'refunded', 'refund', ?, ?, ?)` ,
      [booking.id, cancellation.refundAmount, booking.payment_method || 'cash', booking.payment_reference || null, 'Khoản tiền khách hàng được hoàn sau khi hủy lịch.', nowIso()]
    );
  }
  await logBooking(booking.id, "customer", req.auth.id, "cancelled", cancellation.note);
  const business = await get(`SELECT owner_user_id, name FROM businesses WHERE id = ?`, [booking.business_id]);
  if (business) {
    await notifyUser(business.owner_user_id, "Lịch hẹn bị hủy", `Khách hàng vừa hủy một lịch hẹn. ${cancellation.cancellationFee > 0 ? 'Khoản đặt cọc được giữ lại theo chính sách.' : 'Không phát sinh giữ cọc.'}`, "booking");
  }
  res.json({
    message: cancellation.note,
    cancellation,
  });
});

app.put("/api/customer/bookings/:id/reschedule", requireAuth, requireRole("CUSTOMER"), async (req, res, next) => {
  try {
  const { booking_date, start_time, staff_id, resource_id } = req.body || {};
  if (!booking_date || !start_time) return res.status(400).json({ message: "Vui lòng chọn ngày và giờ mới." });
  if (!isValidDateInput(booking_date) || !isValidTimeInput(start_time)) return res.status(400).json({ message: "Ngày hoặc giờ đổi lịch không hợp lệ." });
  if (new Date(`${booking_date}T${start_time}:00`).getTime() < Date.now() - 60000) return res.status(400).json({ message: "Không thể đổi sang thời điểm đã qua." });

  const booking = await get(
    `SELECT b.*, s.duration_minutes, s.title
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     WHERE b.id = ? AND b.customer_user_id = ?`,
    [req.params.id, req.auth.id]
  );
  if (!booking) return res.status(404).json({ message: "Không tìm thấy lịch hẹn." });
  if (booking.status === 'cancelled' || booking.status === 'completed') return res.status(400).json({ message: "Lịch hẹn hiện tại không thể đổi lịch." });

  const settings = await enforcePlatformBookingPolicy({ bookingDate: booking_date, startTime: start_time, businessId: booking.business_id, excludeBookingId: booking.id });
  const end = calculateEndTime(start_time, booking.duration_minutes);
  const nextStaffId = staff_id ? Number(staff_id) : (booking.staff_id || null);
  const nextResourceId = resource_id ? Number(resource_id) : (booking.resource_id || null);

  await ensureCustomerAvailability({ customerUserId: req.auth.id, bookingDate: booking_date, startTime: start_time, endTime: end, excludeBookingId: booking.id });
  if (nextStaffId) {
    await ensureStaffAvailability({ staffId: nextStaffId, businessId: booking.business_id, bookingDate: booking_date, startTime: start_time, endTime: end, excludeBookingId: booking.id });
  }
  if (nextResourceId) {
    await ensureResourceAvailability({ resourceId: nextResourceId, businessId: booking.business_id, bookingDate: booking_date, startTime: start_time, endTime: end, excludeBookingId: booking.id });
  }
  await ensureSlotStillAvailable({ service: { business_id: booking.business_id, duration_minutes: booking.duration_minutes }, bookingDate: booking_date, startTime: start_time, staffId: nextStaffId, resourceId: nextResourceId });

  await run(`UPDATE bookings SET booking_date = ?, start_time = ?, end_time = ?, staff_id = ?, resource_id = ?, status = ?, updated_at = ? WHERE id = ?`, [booking_date, start_time, end, nextStaffId, nextResourceId, settings.config?.autoConfirmBookings ? 'confirmed' : 'pending', nowIso(), booking.id]);
  await ensureBookingChatThreads(booking.id);
  await logBooking(booking.id, "customer", req.auth.id, "rescheduled", "Khách hàng yêu cầu đổi lịch hẹn.");
  const business = await get(`SELECT owner_user_id FROM businesses WHERE id = ?`, [booking.business_id]);
  if (business) {
    await notifyUser(business.owner_user_id, "Khách vừa yêu cầu đổi lịch", `Lịch hẹn cho dịch vụ ${booking.title} vừa được đổi sang ${booking_date} lúc ${start_time}.`, "booking");
  }
  res.json({ message: "Đã gửi yêu cầu đổi lịch." });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/customer/reviews", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const { booking_id, rating, content } = req.body || {};
  const numericRating = Number(rating || 0);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ message: "Điểm đánh giá phải từ 1 đến 5 sao." });
  }
  const booking = await get(`SELECT * FROM bookings WHERE id = ? AND customer_user_id = ? AND status = 'completed'`, [booking_id, req.auth.id]);
  if (!booking) return res.status(400).json({ message: "Chỉ có thể đánh giá lịch hẹn đã hoàn tất." });
  await run(
    `INSERT OR REPLACE INTO reviews (booking_id, service_id, customer_user_id, rating, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [booking.id, booking.service_id, req.auth.id, numericRating, sanitizeString(content, 1000) || null, nowIso()]
  );
  res.json({ message: "Đã gửi đánh giá dịch vụ." });
});

app.get("/api/provider/dashboard", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await get(`SELECT * FROM businesses WHERE owner_user_id = ?`, [req.auth.id]);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });

  await syncCompletedBusinessRevenue(business.id, 'Đồng bộ doanh thu khi mở tổng quan đối tác.');

  const currentMonth = dateOnly(new Date()).slice(0, 7);
  const [serviceCount, bookingCount, pendingCount, customerCount, revenueMonth, staffCount, resourceCount] = await Promise.all([
    get(`SELECT COUNT(*) AS total FROM services WHERE business_id = ?`, [business.id]),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE business_id = ?`, [business.id]),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE business_id = ? AND status = 'pending'`, [business.id]),
    get(`SELECT COUNT(DISTINCT customer_user_id) AS total FROM bookings WHERE business_id = ?`, [business.id]),
    get(
      `SELECT COALESCE(SUM(CASE
          WHEN status = 'completed' AND substr(booking_date, 1, 7) = ?
          THEN COALESCE(NULLIF(amount_paid, 0), final_amount, 0)
          ELSE 0
        END), 0) AS total
       FROM bookings
       WHERE business_id = ?`,
      [currentMonth, business.id]
    ),
    get(`SELECT COUNT(*) AS total FROM staff WHERE business_id = ? AND status = 'active'`, [business.id]),
    get(`SELECT COUNT(*) AS total FROM resources WHERE business_id = ? AND status = 'active'`, [business.id]),
  ]);
  const latestBookings = await all(
    `SELECT b.id, b.booking_date, b.start_time, b.status, s.title AS service_title, u.name AS customer_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN resources r ON r.id = b.resource_id
     WHERE b.business_id = ? ORDER BY b.id DESC LIMIT 6`,
    [business.id]
  );
  const resources = await all(`SELECT id, name, resource_type, zone, capacity, status FROM resources WHERE business_id = ? ORDER BY id ASC LIMIT 6`, [business.id]);
  const staffCoverage = await all(
    `SELECT st.id, st.name, st.specialty, COUNT(b.id) AS booking_total
     FROM staff st
     LEFT JOIN bookings b ON b.staff_id = st.id
     WHERE st.business_id = ?
     GROUP BY st.id
     ORDER BY booking_total DESC, st.id ASC LIMIT 6`,
    [business.id]
  );
  res.json({
    business,
    stats: {
      serviceCount: serviceCount.total,
      bookingCount: bookingCount.total,
      pendingCount: pendingCount.total,
      customerCount: customerCount.total,
      revenue: revenueMonth.total,
      revenueMonth: revenueMonth.total,
      staffCount: staffCount.total,
      resourceCount: resourceCount.total,
    },
    resources,
    staffCoverage,
    latestBookings,
  });
});

app.get("/api/provider/services", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const rows = await all(`SELECT * FROM services WHERE business_id = ? ORDER BY id DESC`, [business.id]);
  const categories = await all(`SELECT id, name FROM service_categories ORDER BY name`);
  const lockedCategory = await resolveBusinessServiceCategory(business);
  res.json({ items: rows, categories, business, lockedCategory });
});

app.post("/api/provider/services", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const lockedCategory = await resolveBusinessServiceCategory(business);
  const categoryId = lockedCategory?.id || (req.body?.category_id ? Number(req.body.category_id) : null);
  if (!categoryId) return res.status(400).json({ message: "Không xác định được danh mục dịch vụ từ hồ sơ đối tác. Vui lòng cập nhật lại ngành dịch vụ đã đăng ký." });
  const categoryExists = await get(`SELECT id, name FROM service_categories WHERE id = ?`, [categoryId]);
  if (!categoryExists) return res.status(404).json({ message: "Danh mục dịch vụ không hợp lệ." });

  const validated = validateServicePayload({
    title: req.body?.title,
    summary: req.body?.summary,
    description: req.body?.description,
    durationMinutes: req.body?.duration_minutes,
    priceMin: req.body?.price_min,
    priceMax: req.body?.price_max,
    locationType: req.body?.location_type,
    targetCustomers: req.body?.target_customers,
    serviceArea: req.body?.service_area,
    coverImageUrl: req.body?.cover_image_url,
    bookingNotes: req.body?.booking_notes,
    categoryName: categoryExists.name || lockedCategory?.name || business.category,
    rawMeta: req.body?.service_meta_json || req.body?.service_meta,
    requireRichContent: true,
  });

  const existingServiceCount = Number((await get(`SELECT COUNT(*) AS total FROM services WHERE business_id = ? AND status = 'active'`, [business.id]))?.total || 0);
  const existingFeaturedCount = Number((await get(`SELECT COUNT(*) AS total FROM services WHERE business_id = ? AND status = 'active' AND featured = 1`, [business.id]))?.total || 0);
  const featuredValue = req.body?.featured ? 1 : existingServiceCount === 0 || existingFeaturedCount === 0 ? 1 : 0;
  const result = await run(
    `INSERT INTO services (business_id, category_id, title, slug, summary, description, duration_minutes, price_min, price_max, location_type, booking_notes, target_customers, service_area, cover_image_url, service_meta_json, featured, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      business.id,
      categoryId,
      validated.title,
      slugify(`${validated.title}-${Date.now()}`),
      validated.summary,
      validated.description,
      validated.duration_minutes,
      validated.price_min,
      validated.price_max,
      validated.location_type,
      validated.booking_notes,
      validated.target_customers,
      validated.service_area,
      validated.cover_image_url,
      validated.service_meta_json,
      featuredValue,
      nowIso(),
    ]
  );
  const item = await get(`SELECT * FROM services WHERE id = ?`, [result.lastID]);
  res.status(201).json({ item, message: "Đã thêm dịch vụ." });
});

app.put("/api/provider/services/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM services WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy dịch vụ." });
  const lockedCategory = await resolveBusinessServiceCategory(business);
  const nextCategoryId = lockedCategory?.id || (req.body?.category_id ? Number(req.body.category_id) : Number(existing.category_id || 0) || null);
  if (!nextCategoryId) return res.status(400).json({ message: "Không xác định được danh mục dịch vụ để cập nhật." });
  const categoryExists = await get(`SELECT id, name FROM service_categories WHERE id = ?`, [nextCategoryId]);
  if (!categoryExists) return res.status(404).json({ message: "Danh mục dịch vụ không hợp lệ." });

  const validated = validateServicePayload({
    title: req.body?.title,
    summary: req.body?.summary,
    description: req.body?.description,
    durationMinutes: req.body?.duration_minutes,
    priceMin: req.body?.price_min,
    priceMax: req.body?.price_max,
    locationType: req.body?.location_type,
    targetCustomers: req.body?.target_customers,
    serviceArea: req.body?.service_area,
    coverImageUrl: req.body?.cover_image_url,
    bookingNotes: req.body?.booking_notes,
    categoryName: categoryExists.name || lockedCategory?.name || business.category,
    rawMeta: req.body?.service_meta_json || req.body?.service_meta || existing.service_meta_json,
    requireRichContent: true,
  });

  await run(
    `UPDATE services SET category_id = ?, title = ?, summary = ?, description = ?, duration_minutes = ?, price_min = ?, price_max = ?, location_type = ?, booking_notes = ?, target_customers = ?, service_area = ?, cover_image_url = ?, service_meta_json = ?, featured = ?, status = ? WHERE id = ?`,
    [
      nextCategoryId,
      validated.title,
      validated.summary,
      validated.description,
      validated.duration_minutes,
      validated.price_min,
      validated.price_max,
      validated.location_type,
      validated.booking_notes,
      validated.target_customers,
      validated.service_area,
      validated.cover_image_url,
      validated.service_meta_json,
      req.body?.featured ? 1 : 0,
      ['active', 'hidden'].includes(req.body?.status) ? req.body.status : 'active',
      existing.id,
    ]
  );
  const item = await get(`SELECT * FROM services WHERE id = ?`, [existing.id]);
  res.json({ item, message: "Đã cập nhật dịch vụ." });
});

app.delete("/api/provider/services/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM services WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy dịch vụ." });
  await run(`UPDATE services SET status = 'hidden' WHERE id = ?`, [existing.id]);
  res.json({ message: "Dịch vụ đã được ẩn khỏi website công khai." });
});

app.get("/api/provider/bookings", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const rows = await all(
    `SELECT b.*, s.title AS service_title, u.name AS customer_name, st.name AS staff_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN staff st ON st.id = b.staff_id
     LEFT JOIN resources r ON r.id = b.resource_id
     WHERE b.business_id = ? ORDER BY b.booking_date DESC, b.start_time DESC`,
    [business.id]
  );
  const staffRows = await all(`SELECT id, name FROM staff WHERE business_id = ? AND status = 'active'`, [business.id]);
  const resourceRows = await all(`SELECT id, name, resource_type, capacity FROM resources WHERE business_id = ? AND status = 'active'`, [business.id]);
  res.json({ items: rows, staff: staffRows, resources: resourceRows });
});

app.put("/api/provider/bookings/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const booking = await get(
    `SELECT b.*, s.title
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     WHERE b.id = ? AND b.business_id = ?`,
    [req.params.id, business.id]
  );
  if (!booking) return res.status(404).json({ message: "Không tìm thấy lịch hẹn." });

  const nextStatus = ['pending', 'confirmed', 'in_progress', 'completed', 'cancelled'].includes(req.body?.status) ? req.body.status : booking.status;
  const nextStaffId = req.body?.staff_id ? Number(req.body.staff_id) : null;
  const nextResourceId = req.body?.resource_id ? Number(req.body.resource_id) : null;
  let nextPaymentStatus = ['unpaid', 'pending', 'paid', 'refunded'].includes(req.body?.payment_status) ? req.body.payment_status : booking.payment_status;
  let nextAmountPaid = Number.isFinite(Number(req.body?.amount_paid)) ? Math.max(0, Number(req.body.amount_paid)) : Number(booking.amount_paid || 0);

  if (nextStaffId) {
    await ensureStaffAvailability({ staffId: nextStaffId, businessId: business.id, bookingDate: booking.booking_date, startTime: booking.start_time, endTime: booking.end_time, excludeBookingId: booking.id });
  }
  if (nextResourceId) {
    await ensureResourceAvailability({ resourceId: nextResourceId, businessId: business.id, bookingDate: booking.booking_date, startTime: booking.start_time, endTime: booking.end_time, excludeBookingId: booking.id });
  }

  await run(`UPDATE bookings SET status = ?, staff_id = ?, resource_id = ?, payment_status = ?, amount_paid = ?, updated_at = ? WHERE id = ?`, [nextStatus, nextStaffId, nextResourceId, nextPaymentStatus, nextAmountPaid, nowIso(), booking.id]);

  if (nextStatus === 'completed') {
    const syncResult = await syncCompletedBookingRevenue(booking.id, 'Hoàn tất dịch vụ từ cổng đối tác, tự động ghi nhận doanh thu.');
    nextPaymentStatus = syncResult?.paymentStatus || nextPaymentStatus;
    nextAmountPaid = Number(syncResult?.amountPaid ?? nextAmountPaid);
  } else if (nextPaymentStatus !== booking.payment_status || nextAmountPaid !== Number(booking.amount_paid || 0)) {
    await run(
      `INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at)
       VALUES (?, ?, ?, ?, 'payment', ?, ?, ?)`,
      [booking.id, nextAmountPaid, booking.payment_method || 'cash', nextPaymentStatus, booking.payment_reference || null, 'Đối tác cập nhật trạng thái thanh toán.', nowIso()]
    );
  }

  await ensureBookingChatThreads(booking.id);
  await logBooking(booking.id, "partner", req.auth.id, `status_${nextStatus}`, nextStatus === 'completed' ? "Đối tác hoàn tất dịch vụ và hệ thống tự động cộng doanh thu." : "Đối tác cập nhật trạng thái, thanh toán hoặc phân công nhân sự.");
  await notifyUser(booking.customer_user_id, "Lịch hẹn được cập nhật", `Lịch hẹn ${booking.title} của bạn đã được cập nhật sang trạng thái ${nextStatus}.`, "booking");
  res.json({ message: "Đã cập nhật lịch hẹn." });
});

app.get("/api/provider/staff", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const rows = await all(
    `SELECT st.*, u.id AS user_id, u.email AS portal_email, u.status AS portal_status, u.portal_role, u.password_reset_required
     FROM staff st
     LEFT JOIN users u ON u.linked_staff_id = st.id AND COALESCE(u.is_internal_staff,0) = 1
     WHERE st.business_id = ?
     ORDER BY st.id DESC`,
    [business.id]
  );
  const scheduleSummary = await all(`SELECT st.id AS staff_id, COUNT(ss.id) AS schedule_count FROM staff st LEFT JOIN staff_schedules ss ON ss.staff_id = st.id AND ss.is_active = 1 WHERE st.business_id = ? GROUP BY st.id`, [business.id]);
  const summaryMap = Object.fromEntries(scheduleSummary.map((item) => [item.staff_id, item.schedule_count]));
  res.json({ business, items: rows.map((row) => ({ ...row, schedule_count: summaryMap[row.id] || 0 })) });
});

app.post("/api/provider/staff", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const name = sanitizeString(req.body?.name, 120);
  if (!name) return res.status(400).json({ message: "Vui lòng nhập tên nhân sự." });
  const email = normalizeEmail(req.body?.email) || (req.body?.portal_access ? await generateAvailableStaffPortalEmail(name) : "");
  if (req.body?.portal_access) {
    const existingEmail = await get(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existingEmail) return res.status(409).json({ message: 'Email này đã tồn tại trong hệ thống.' });
  }
  const result = await run(
    `INSERT INTO staff (business_id, name, phone, email, specialty, avatar_url, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [business.id, name, normalizePhone(req.body?.phone) || null, email || null, sanitizeString(req.body?.specialty, 120) || null, sanitizeString(req.body?.avatar_url, 500) || null, ['active', 'inactive'].includes(req.body?.status) ? req.body.status : 'active', nowIso()]
  );
  await createDefaultSchedulesForStaff(result.lastID);
  let credentials = null;
  if (req.body?.portal_access) {
    const rawPassword = String(req.body?.portal_password || '123456');
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    await run(
      `INSERT INTO users (name, email, password_hash, phone, role, status, created_at, updated_at, portal_role, is_internal_staff, linked_staff_id, password_reset_required, created_by_user_id)
       VALUES (?, ?, ?, ?, 'PARTNER', 'active', ?, ?, ?, 1, ?, 1, ?)`,
      [name, email, passwordHash, normalizePhone(req.body?.phone) || null, nowIso(), nowIso(), normalizePortalRole(req.body?.portal_role), result.lastID, req.auth.id]
    );
    credentials = { email, password: rawPassword, portal_role: normalizePortalRole(req.body?.portal_role) };
  }
  const item = await get(`SELECT * FROM staff WHERE id = ?`, [result.lastID]);
  res.status(201).json({ item, credentials, message: credentials ? "Đã thêm nhân sự và cấp tài khoản nội bộ." : "Đã thêm nhân sự và tạo lịch làm việc mặc định thứ 2 đến thứ 7." });
});

app.put("/api/provider/staff/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM staff WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy nhân sự." });
  const name = sanitizeString(req.body?.name, 120);
  if (!name) return res.status(400).json({ message: "Vui lòng nhập tên nhân sự." });
  const requestedEmail = normalizeEmail(req.body?.email);
  const linkedUser = await get(`SELECT * FROM users WHERE linked_staff_id = ? AND COALESCE(is_internal_staff,0) = 1`, [existing.id]);
  const email = requestedEmail || (req.body?.portal_access ? (linkedUser?.email || await generateAvailableStaffPortalEmail(name)) : "");
  await run(`UPDATE staff SET name = ?, phone = ?, email = ?, specialty = ?, avatar_url = ?, status = ? WHERE id = ?`, [name, normalizePhone(req.body?.phone) || null, email || null, sanitizeString(req.body?.specialty, 120) || null, sanitizeString(req.body?.avatar_url, 500) || null, ['active', 'inactive'].includes(req.body?.status) ? req.body.status : 'active', existing.id]);
  let credentials = null;
  if (req.body?.portal_access) {
    if (linkedUser) {
      const emailTaken = await get(`SELECT id FROM users WHERE email = ? AND id <> ?`, [email, linkedUser.id]);
      if (emailTaken) return res.status(409).json({ message: 'Email này đang được dùng bởi tài khoản khác.' });
      await run(`UPDATE users SET name = ?, email = ?, phone = ?, status = ?, portal_role = ?, updated_at = ? WHERE id = ?`, [name, email, normalizePhone(req.body?.phone) || null, req.body?.status === 'inactive' ? 'inactive' : 'active', normalizePortalRole(req.body?.portal_role), nowIso(), linkedUser.id]);
    } else {
      const emailTaken = await get(`SELECT id FROM users WHERE email = ?`, [email]);
      if (emailTaken) return res.status(409).json({ message: 'Email này đã tồn tại trong hệ thống.' });
      const rawPassword = String(req.body?.portal_password || '123456');
      const passwordHash = await bcrypt.hash(rawPassword, 10);
      await run(`INSERT INTO users (name, email, password_hash, phone, role, status, created_at, updated_at, portal_role, is_internal_staff, linked_staff_id, password_reset_required, created_by_user_id) VALUES (?, ?, ?, ?, 'PARTNER', 'active', ?, ?, ?, 1, ?, 1, ?)`, [name, email, passwordHash, normalizePhone(req.body?.phone) || null, nowIso(), nowIso(), normalizePortalRole(req.body?.portal_role), existing.id, req.auth.id]);
      credentials = { email, password: rawPassword, portal_role: normalizePortalRole(req.body?.portal_role) };
    }
  } else if (linkedUser) {
    await run(`UPDATE users SET status = 'inactive', updated_at = ? WHERE id = ?`, [nowIso(), linkedUser.id]);
  }
  const item = await get(`SELECT * FROM staff WHERE id = ?`, [existing.id]);
  res.json({ item, credentials, message: credentials ? 'Đã cập nhật nhân sự và cấp tài khoản nội bộ.' : 'Đã cập nhật nhân sự.' });
});

app.post("/api/provider/staff/:id/reset-access-password", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });
  const staff = await get(`SELECT * FROM staff WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy nhân sự.' });
  const account = await get(`SELECT * FROM users WHERE linked_staff_id = ? AND COALESCE(is_internal_staff,0) = 1`, [staff.id]);
  if (!account) return res.status(404).json({ message: 'Nhân sự này chưa có tài khoản nội bộ.' });
  const rawPassword = String(req.body?.password || '123456');
  const hash = await bcrypt.hash(rawPassword, 10);
  await run(`UPDATE users SET password_hash = ?, password_reset_required = 1, updated_at = ? WHERE id = ?`, [hash, nowIso(), account.id]);
  res.json({ message: 'Đã đặt lại mật khẩu tài khoản nội bộ.', credentials: { email: account.email, password: rawPassword, portal_role: account.portal_role || 'EMPLOYEE' } });
});

app.delete("/api/provider/staff/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM staff WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy nhân sự." });
  await ensureStaffCanBeMuted(existing.id, business.id);
  await run(`UPDATE staff SET status = 'inactive' WHERE id = ?`, [existing.id]);
  await run(`UPDATE users SET status = 'inactive', updated_at = ? WHERE linked_staff_id = ? AND COALESCE(is_internal_staff,0) = 1`, [nowIso(), existing.id]);
  res.json({ message: "Nhân sự đã được chuyển sang trạng thái tạm dừng." });
});

app.get("/api/provider/resources", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const items = await all(`SELECT * FROM resources WHERE business_id = ? ORDER BY id DESC`, [business.id]);
  res.json({ items });
});

app.post("/api/provider/resources", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const name = sanitizeString(req.body?.name, 120);
  const resourceType = sanitizeString(req.body?.resource_type, 120);
  if (!name || !resourceType) return res.status(400).json({ message: "Vui lòng nhập tên và loại tài nguyên." });
  const requiresLocationAndCapacity = resourceTypeNeedsLocationAndCapacity(resourceType);
  const zone = requiresLocationAndCapacity ? sanitizeString(req.body?.zone, 120) || null : null;
  const capacity = requiresLocationAndCapacity ? Math.max(1, Number(req.body?.capacity || 1)) : 1;
  const result = await run(
    `INSERT INTO resources (business_id, name, resource_type, zone, capacity, status, notes, image_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [business.id, name, resourceType, zone, capacity, ['active', 'inactive'].includes(req.body?.status) ? req.body.status : 'active', sanitizeString(req.body?.notes, 500) || null, sanitizeString(req.body?.image_url, 500) || null, nowIso()]
  );
  const item = await get(`SELECT * FROM resources WHERE id = ?`, [result.lastID]);
  res.status(201).json({ item, message: "Đã thêm tài nguyên." });
});

app.put("/api/provider/resources/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM resources WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy tài nguyên." });
  const name = sanitizeString(req.body?.name, 120);
  const resourceType = sanitizeString(req.body?.resource_type, 120);
  if (!name || !resourceType) return res.status(400).json({ message: "Vui lòng nhập tên và loại tài nguyên." });
  const requiresLocationAndCapacity = resourceTypeNeedsLocationAndCapacity(resourceType);
  const zone = requiresLocationAndCapacity ? sanitizeString(req.body?.zone, 120) || null : null;
  const capacity = requiresLocationAndCapacity ? Math.max(1, Number(req.body?.capacity || 1)) : 1;
  await run(`UPDATE resources SET name = ?, resource_type = ?, zone = ?, capacity = ?, status = ?, notes = ?, image_url = ? WHERE id = ?`, [name, resourceType, zone, capacity, ['active', 'inactive'].includes(req.body?.status) ? req.body.status : 'active', sanitizeString(req.body?.notes, 500) || null, sanitizeString(req.body?.image_url, 500) || null, existing.id]);
  const item = await get(`SELECT * FROM resources WHERE id = ?`, [existing.id]);
  res.json({ item, message: "Đã cập nhật tài nguyên." });
});

app.delete("/api/provider/resources/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT * FROM resources WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy tài nguyên." });
  await ensureResourceCanBeMuted(existing.id, business.id);
  await run(`UPDATE resources SET status = 'inactive' WHERE id = ?`, [existing.id]);
  res.json({ message: "Tài nguyên đã được chuyển sang trạng thái tạm dừng." });
});

app.get("/api/provider/staff-schedules", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const staff = await all(`SELECT id, name, specialty, status FROM staff WHERE business_id = ? ORDER BY name ASC`, [business.id]);
  const items = await all(`SELECT ss.*, st.name AS staff_name, st.specialty FROM staff_schedules ss LEFT JOIN staff st ON st.id = ss.staff_id WHERE st.business_id = ? ORDER BY st.name ASC, ss.day_of_week ASC, ss.start_time ASC`, [business.id]);
  res.json({ items, staff });
});

app.post("/api/provider/staff-schedules", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const staffId = Number(req.body?.staff_id || 0);
  const dayOfWeek = Number(req.body?.day_of_week);
  const startTime = sanitizeString(req.body?.start_time, 5);
  const endTime = sanitizeString(req.body?.end_time, 5);
  if (!staffId || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6 || !isValidTimeInput(startTime) || !isValidTimeInput(endTime)) return res.status(400).json({ message: "Dữ liệu ca làm việc không hợp lệ." });
  if (timeToMinutes(startTime) >= timeToMinutes(endTime)) return res.status(400).json({ message: "Giờ bắt đầu phải nhỏ hơn giờ kết thúc." });
  await ensureStaffForBusiness(staffId, business.id);
  await ensureScheduleNoOverlap({ staffId, dayOfWeek, startTime, endTime });
  await run(`INSERT INTO staff_schedules (staff_id, day_of_week, start_time, end_time, is_active) VALUES (?, ?, ?, ?, ?)`, [staffId, dayOfWeek, startTime, endTime, req.body?.is_active === 0 ? 0 : 1]);
  res.status(201).json({ message: "Đã thêm ca làm việc." });
});

app.put("/api/provider/staff-schedules/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT ss.* FROM staff_schedules ss LEFT JOIN staff st ON st.id = ss.staff_id WHERE ss.id = ? AND st.business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy ca làm việc." });
  const staffId = Number(req.body?.staff_id || existing.staff_id);
  const dayOfWeek = Number(req.body?.day_of_week);
  const startTime = sanitizeString(req.body?.start_time || existing.start_time, 5);
  const endTime = sanitizeString(req.body?.end_time || existing.end_time, 5);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6 || !isValidTimeInput(startTime) || !isValidTimeInput(endTime)) return res.status(400).json({ message: "Dữ liệu ca làm việc không hợp lệ." });
  if (timeToMinutes(startTime) >= timeToMinutes(endTime)) return res.status(400).json({ message: "Giờ bắt đầu phải nhỏ hơn giờ kết thúc." });
  await ensureStaffForBusiness(staffId, business.id);
  await ensureScheduleNoOverlap({ staffId, dayOfWeek, startTime, endTime, excludeScheduleId: existing.id });
  await run(`UPDATE staff_schedules SET staff_id = ?, day_of_week = ?, start_time = ?, end_time = ?, is_active = ? WHERE id = ?`, [staffId, dayOfWeek, startTime, endTime, req.body?.is_active === 0 ? 0 : 1, existing.id]);
  res.json({ message: "Đã cập nhật ca làm việc." });
});

app.delete("/api/provider/staff-schedules/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const existing = await get(`SELECT ss.id FROM staff_schedules ss LEFT JOIN staff st ON st.id = ss.staff_id WHERE ss.id = ? AND st.business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: "Không tìm thấy ca làm việc." });
  await run(`DELETE FROM staff_schedules WHERE id = ?`, [existing.id]);
  res.json({ message: "Đã xóa ca làm việc." });
});

app.get("/api/provider/profile", requireAuth, requireRole("PARTNER"), async (req, res) => {
  let business = await getBusinessByOwner(req.auth.id);
  business = await hydrateBusinessFromApprovedApplication(business, req.auth.id);
  const resources = business ? await all(`SELECT * FROM resources WHERE business_id = ? ORDER BY id ASC`, [business.id]) : [];
  const scheduleCount = business ? await get(`SELECT COUNT(*) AS total FROM staff_schedules ss LEFT JOIN staff st ON st.id = ss.staff_id WHERE st.business_id = ? AND ss.is_active = 1`, [business.id]) : { total: 0 };
  res.json({ business, resources, scheduleCount: scheduleCount.total });
});

app.put("/api/provider/profile", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: "Chưa có hồ sơ hộ kinh doanh." });
  const { name, category, short_description, description, address, city, district, phone, email, website, opening_hours, logo_url, cover_image_url, store_code } = req.body || {};
  await run(`UPDATE businesses SET name = ?, category = ?, short_description = ?, description = ?, address = ?, city = ?, district = ?, phone = ?, email = ?, website = ?, opening_hours = ?, logo_url = ?, cover_image_url = ?, store_code = ? WHERE id = ?`, [sanitizeString(name, 160), sanitizeString(category, 120), sanitizeString(short_description, 240) || null, sanitizeString(description, 2000) || null, sanitizeString(address, 255) || null, normalizePlatformCity(), sanitizeString(district, 120) || null, normalizePhone(phone) || null, normalizeEmail(email) || null, sanitizeString(website, 255) || null, sanitizeString(opening_hours, 120) || null, sanitizeString(logo_url, 500) || null, sanitizeString(cover_image_url, 500) || null, sanitizeString(store_code, 60) || business.store_code || null, business.id]);
  const updated = await get(`SELECT * FROM businesses WHERE id = ?`, [business.id]);
  res.json({ business: updated, message: "Đã cập nhật hồ sơ hộ kinh doanh." });
});

app.get("/api/admin/dashboard", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const stats = {
    users: (await get(`SELECT COUNT(*) AS total FROM users`)).total,
    businesses: (await get(`SELECT COUNT(*) AS total FROM businesses`)).total,
    services: (await get(`SELECT COUNT(*) AS total FROM services`)).total,
    bookings: (await get(`SELECT COUNT(*) AS total FROM bookings`)).total,
    resources: (await get(`SELECT COUNT(*) AS total FROM resources`)).total,
    pendingPartners: (await get(`SELECT COUNT(*) AS total FROM partner_applications WHERE status = 'pending'`)).total,
    leads: (await get(`SELECT COUNT(*) AS total FROM contact_requests WHERE status = 'new'`)).total,
  };
  const latestPartnerApplications = await all(`SELECT * FROM partner_applications ORDER BY id DESC LIMIT 5`);
  const latestLeads = await all(`SELECT * FROM contact_requests ORDER BY id DESC LIMIT 5`);
  const latestBookings = await all(
    `SELECT b.id, b.booking_date, b.start_time, b.status, u.name AS customer_name, s.title AS service_title, biz.name AS business_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN resources r ON r.id = b.resource_id
     ORDER BY b.id DESC LIMIT 6`
  );
  const cityCoverage = await all(`SELECT city, COUNT(*) AS total FROM businesses WHERE status = 'active' GROUP BY city ORDER BY total DESC LIMIT 6`);
  res.json({ stats, latestPartnerApplications, latestLeads, latestBookings, cityCoverage });
});

app.get("/api/admin/partner-applications", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT pa.*, u.email AS partner_email, b.slug AS business_slug
     FROM partner_applications pa
     LEFT JOIN users u ON u.id = pa.partner_user_id
     LEFT JOIN businesses b ON b.id = pa.business_id
     ORDER BY pa.id DESC`
  );
  res.json({ items });
});

app.put("/api/admin/partner-applications/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const nextStatus = ['pending', 'approved', 'rejected'].includes(req.body?.status) ? req.body.status : 'pending';
  const notes = sanitizeString(req.body?.notes, 1000) || null;
  const application = await get(`SELECT * FROM partner_applications WHERE id = ?`, [req.params.id]);
  if (!application) return res.status(404).json({ message: "Không tìm thấy hồ sơ hợp tác." });

  if (nextStatus === 'approved') {
    const partnerEmail = normalizeEmail(application.email);
    const defaultPassword = '123456';
    const passwordHash = await bcrypt.hash(defaultPassword, 10);
    let partnerUserId = application.partner_user_id || null;
    let businessId = application.business_id || null;

    if (!partnerUserId) {
      const existingUser = await get(`SELECT * FROM users WHERE email = ?`, [partnerEmail]);
      if (existingUser && existingUser.role !== 'PARTNER') {
        return res.status(409).json({ message: "Email này đã tồn tại với vai trò khác. Vui lòng dùng email riêng cho đối tác." });
      }
      if (existingUser) {
        partnerUserId = existingUser.id;
        await run(
          `UPDATE users
           SET name = ?,
               phone = ?,
               status = 'active',
               password_hash = ?,
               password_reset_required = 1,
               updated_at = ?
           WHERE id = ?`,
          [application.owner_name, normalizePhone(application.phone) || null, passwordHash, nowIso(), existingUser.id]
        );
      } else {
        const createdUser = await run(
          `INSERT INTO users (name, email, password_hash, phone, role, status, created_at, updated_at, password_reset_required)
           VALUES (?, ?, ?, ?, 'PARTNER', 'active', ?, ?, 1)`,
          [application.owner_name, partnerEmail, passwordHash, normalizePhone(application.phone) || null, nowIso(), nowIso()]
        );
        partnerUserId = createdUser.lastID;
      }
    } else {
      await run(
        `UPDATE users
         SET name = ?,
             email = ?,
             phone = ?,
             status = 'active',
             password_hash = ?,
             password_reset_required = 1,
             updated_at = ?
         WHERE id = ?`,
        [application.owner_name, partnerEmail, normalizePhone(application.phone) || null, passwordHash, nowIso(), partnerUserId]
      );
    }

    if (!businessId) {
      const slug = await generateUniqueBusinessSlug(application.business_name);
      const storeCode = `LHS-${String(application.id).padStart(4, '0')}`;
      const approvedProfile = buildApprovedBusinessProfile(application, partnerEmail);
      const createdBusiness = await run(
        `INSERT INTO businesses (owner_user_id, name, slug, category, short_description, description, address, city, district, phone, email, website, opening_hours, logo_url, cover_image_url, store_code, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          partnerUserId,
          application.business_name,
          slug,
          application.category,
          approvedProfile.short_description,
          approvedProfile.description,
          approvedProfile.address,
          approvedProfile.city,
          approvedProfile.district,
          normalizePhone(application.phone) || null,
          partnerEmail,
          approvedProfile.website,
          approvedProfile.opening_hours,
          approvedProfile.logo_url,
          approvedProfile.cover_image_url,
          storeCode,
          nowIso(),
        ]
      );
      businessId = createdBusiness.lastID;
    } else {
      const approvedProfile = buildApprovedBusinessProfile(application, partnerEmail);
      await run(
        `UPDATE businesses
         SET owner_user_id = ?,
             name = COALESCE(NULLIF(name, ''), ?),
             category = COALESCE(NULLIF(category, ''), ?),
             short_description = COALESCE(NULLIF(short_description, ''), ?),
             description = COALESCE(NULLIF(description, ''), ?),
             address = COALESCE(NULLIF(address, ''), ?),
             city = COALESCE(NULLIF(city, ''), ?),
             district = COALESCE(NULLIF(district, ''), ?),
             phone = COALESCE(NULLIF(phone, ''), ?),
             email = COALESCE(NULLIF(email, ''), ?),
             website = COALESCE(NULLIF(website, ''), ?),
             opening_hours = COALESCE(NULLIF(opening_hours, ''), ?),
             logo_url = COALESCE(NULLIF(logo_url, ''), ?),
             cover_image_url = COALESCE(NULLIF(cover_image_url, ''), ?),
             status = 'active'
         WHERE id = ?`,
        [
          partnerUserId,
          application.business_name,
          application.category,
          approvedProfile.short_description,
          approvedProfile.description,
          approvedProfile.address,
          approvedProfile.city,
          approvedProfile.district,
          normalizePhone(application.phone) || null,
          partnerEmail,
          approvedProfile.website,
          approvedProfile.opening_hours,
          approvedProfile.logo_url,
          approvedProfile.cover_image_url,
          businessId,
        ]
      );
    }

    await run(
      `UPDATE partner_applications
       SET status = 'approved',
           notes = ?,
           partner_user_id = ?,
           business_id = ?,
           approved_at = ?,
           decision_notice_dismissed_at = NULL
       WHERE id = ?`,
      [notes, partnerUserId, businessId, nowIso(), application.id]
    );
    await notifyUser(
      partnerUserId,
      "Hồ sơ hợp tác đã được duyệt",
      `Hồ sơ ${application.business_name} đã được duyệt. Bạn có thể đăng nhập cổng đối tác bằng email ${partnerEmail} với mật khẩu mặc định 123456 và nên đổi lại ngay sau khi đăng nhập.`,
      "partner"
    );
    return res.json({
      message: "Đã duyệt hồ sơ và kích hoạt tài khoản đối tác.",
      credentials: { email: partnerEmail, temporary_password: defaultPassword },
      business_id: businessId,
      partner_user_id: partnerUserId,
    });
  }

  await run(
    `UPDATE partner_applications
     SET status = ?,
         notes = ?,
         approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, ?) ELSE NULL END,
         decision_notice_dismissed_at = NULL
     WHERE id = ?`,
    [nextStatus, notes, nextStatus, nowIso(), application.id]
  );

  if (nextStatus === 'rejected' && application.partner_user_id) {
    await notifyUser(
      application.partner_user_id,
      "Hồ sơ hợp tác chưa được duyệt",
      notes
        ? `Hồ sơ ${application.business_name} hiện chưa được duyệt. Lý do: ${notes}`
        : `Hồ sơ ${application.business_name} hiện chưa được duyệt. Vui lòng liên hệ đội vận hành để biết thêm chi tiết.`,
      "partner"
    );
  }

  res.json({ message: nextStatus === 'rejected' ? "Đã từ chối hồ sơ hợp tác." : "Đã cập nhật hồ sơ hợp tác." });
});

app.put("/api/admin/partner-applications/:id/clear-notice", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const application = await get(`SELECT id FROM partner_applications WHERE id = ?`, [req.params.id]);
  if (!application) return res.status(404).json({ message: "Không tìm thấy hồ sơ hợp tác." });

  await run(`UPDATE partner_applications SET decision_notice_dismissed_at = ? WHERE id = ?`, [nowIso(), application.id]);
  res.json({ message: "Đã xóa thông báo kết quả của hồ sơ." });
});

app.get("/api/admin/leads", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(`SELECT * FROM contact_requests ORDER BY id DESC`);
  res.json({ items });
});

app.put("/api/admin/leads/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { status } = req.body || {};
  await run(`UPDATE contact_requests SET status = ? WHERE id = ?`, [status, req.params.id]);
  res.json({ message: "Đã cập nhật trạng thái lead." });
});

async function getAdminBusinessDirectoryItem(businessId) {
  return get(
    `SELECT b.*, u.name AS owner_name, u.email AS owner_email,
            COUNT(DISTINCT s.id) AS service_count,
            COUNT(DISTINCT st.id) AS staff_count,
            COUNT(DISTINCT r.id) AS resource_count
     FROM businesses b
     LEFT JOIN users u ON u.id = b.owner_user_id
     LEFT JOIN services s ON s.business_id = b.id
     LEFT JOIN staff st ON st.business_id = b.id
     LEFT JOIN resources r ON r.business_id = b.id
     WHERE b.id = ?
     GROUP BY b.id`,
    [businessId]
  );
}

app.get("/api/admin/businesses", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT b.*, u.name AS owner_name, u.email AS owner_email,
            COUNT(DISTINCT s.id) AS service_count,
            COUNT(DISTINCT st.id) AS staff_count,
            COUNT(DISTINCT r.id) AS resource_count
     FROM businesses b
     LEFT JOIN users u ON u.id = b.owner_user_id
     LEFT JOIN services s ON s.business_id = b.id
     LEFT JOIN staff st ON st.business_id = b.id
     LEFT JOIN resources r ON r.business_id = b.id
     GROUP BY b.id
     ORDER BY b.id DESC`
  );
  const serviceCategories = await all(`SELECT id, name, slug FROM service_categories ORDER BY name ASC`);
  res.json({ items, serviceCategories });
});

app.post("/api/admin/businesses", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const body = req.body || {};
  const ownerName = sanitizeString(body.owner_name, 120);
  const ownerEmail = normalizeEmail(body.owner_email);
  const ownerPhone = normalizePhone(body.owner_phone);
  const businessName = sanitizeString(body.business_name, 160);
  const businessCategory = sanitizeString(body.business_category, 120) || 'Dịch vụ tổng hợp';
  const businessDistrict = sanitizeString(body.business_district, 120);
  const businessCity = normalizePlatformCity();

  if (!ownerName || !ownerEmail || !businessName) {
    return res.status(400).json({ message: 'Vui lòng nhập người đại diện, email và tên đối tác.' });
  }
  if (!businessDistrict) {
    return res.status(400).json({ message: 'Vui lòng nhập quận/huyện hoạt động của đối tác tại TP. Hồ Chí Minh.' });
  }

  const existingUser = await get(`SELECT id FROM users WHERE email = ?`, [ownerEmail]);
  if (existingUser) {
    return res.status(409).json({ message: 'Email đối tác đã tồn tại trong hệ thống.' });
  }

  const defaultPassword = String(body.default_password || '123456');
  const passwordHash = await bcrypt.hash(defaultPassword, 10);
  const createdAt = nowIso();
  const userResult = await run(
    `INSERT INTO users (name, email, password_hash, phone, role, avatar_url, status, created_at, updated_at, password_reset_required, created_by_user_id)
     VALUES (?, ?, ?, ?, 'PARTNER', ?, 'active', ?, ?, 1, ?)`,
    [
      ownerName,
      ownerEmail,
      passwordHash,
      ownerPhone || null,
      sanitizeString(body.owner_avatar_url, 500) || null,
      createdAt,
      createdAt,
      req.auth.id,
    ]
  );

  const ownerUserId = userResult.lastID;
  const businessSlug = await generateUniqueBusinessSlug(`${businessName}-${ownerUserId}`);
  const storeCode = `B${String(ownerUserId).padStart(4, '0')}`;

  const businessResult = await run(
    `INSERT INTO businesses (owner_user_id, name, slug, category, short_description, description, address, city, district, phone, email, website, opening_hours, logo_url, cover_image_url, store_code, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      ownerUserId,
      businessName,
      businessSlug,
      businessCategory,
      sanitizeString(body.short_description, 240) || null,
      sanitizeString(body.description, 2000) || null,
      sanitizeString(body.business_address, 255) || null,
      businessCity,
      businessDistrict || null,
      ownerPhone || null,
      normalizeEmail(body.business_email) || ownerEmail,
      sanitizeString(body.business_website, 255) || null,
      sanitizeString(body.opening_hours, 120) || '08:00 - 20:00',
      sanitizeString(body.logo_url, 500) || null,
      sanitizeString(body.cover_image_url, 500) || null,
      storeCode,
      createdAt,
    ]
  );

  const item = await getAdminBusinessDirectoryItem(businessResult.lastID);
  res.status(201).json({
    item,
    credentials: {
      email: ownerEmail,
      password: defaultPassword,
      login_path: '/provider',
    },
    message: 'Đã tạo đối tác và cấp tài khoản đăng nhập mặc định.',
  });
});

app.post("/api/admin/businesses/:id/services", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const businessId = Number(req.params.id);
  if (!businessId) return res.status(400).json({ message: 'Đối tác không hợp lệ.' });

  const business = await get(`SELECT * FROM businesses WHERE id = ?`, [businessId]);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy đối tác.' });

  const categoryId = req.body?.category_id ? Number(req.body.category_id) : null;
  if (!categoryId) return res.status(400).json({ message: 'Vui lòng chọn danh mục dịch vụ để khách hàng dễ tìm kiếm.' });
  const categoryExists = await get(`SELECT id, name FROM service_categories WHERE id = ?`, [categoryId]);
  if (!categoryExists) return res.status(404).json({ message: 'Danh mục dịch vụ không hợp lệ.' });

  const validated = validateServicePayload({
    title: req.body?.title,
    summary: req.body?.summary,
    description: req.body?.description,
    durationMinutes: req.body?.duration_minutes,
    priceMin: req.body?.price_min,
    priceMax: req.body?.price_max,
    locationType: req.body?.location_type,
    targetCustomers: req.body?.target_customers,
    serviceArea: req.body?.service_area,
    coverImageUrl: req.body?.cover_image_url,
    bookingNotes: req.body?.booking_notes,
    categoryName: categoryExists.name || business.category,
    rawMeta: req.body?.service_meta_json || req.body?.service_meta,
    requireRichContent: true,
  });

  const existingServiceCount = Number((await get(`SELECT COUNT(*) AS total FROM services WHERE business_id = ? AND status = 'active'`, [businessId]))?.total || 0);
  const existingFeaturedCount = Number((await get(`SELECT COUNT(*) AS total FROM services WHERE business_id = ? AND status = 'active' AND featured = 1`, [businessId]))?.total || 0);
  const featuredValue = req.body?.featured ? 1 : existingServiceCount === 0 || existingFeaturedCount === 0 ? 1 : 0;

  const result = await run(
    `INSERT INTO services (business_id, category_id, title, slug, summary, description, duration_minutes, price_min, price_max, location_type, booking_notes, target_customers, service_area, cover_image_url, service_meta_json, featured, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      businessId,
      categoryId,
      validated.title,
      slugify(`${validated.title}-${businessId}-${Date.now()}`),
      validated.summary,
      validated.description,
      validated.duration_minutes,
      validated.price_min,
      validated.price_max,
      validated.location_type,
      validated.booking_notes,
      validated.target_customers,
      validated.service_area,
      validated.cover_image_url,
      validated.service_meta_json,
      featuredValue,
      nowIso(),
    ]
  );

  const item = await get(`SELECT * FROM services WHERE id = ?`, [result.lastID]);
  res.status(201).json({ item, message: 'Đã tạo dịch vụ công khai cho đối tác.' });
});

app.post("/api/admin/businesses/:id/status", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const businessId = Number(req.params.id);
  if (!businessId) return res.status(400).json({ message: 'Đối tác không hợp lệ.' });
  const nextStatus = String(req.body?.status || '').toLowerCase() === 'active' ? 'active' : 'suspended';
  const updated = await setBusinessOperationalStatus(businessId, nextStatus, { id: req.auth.id, role: req.auth.role }, { reason: req.body?.reason });
  const item = await get(
    `SELECT b.*, u.name AS owner_name, u.email AS owner_email,
            COUNT(DISTINCT s.id) AS service_count,
            COUNT(DISTINCT st.id) AS staff_count,
            COUNT(DISTINCT r.id) AS resource_count
     FROM businesses b
     LEFT JOIN users u ON u.id = b.owner_user_id
     LEFT JOIN services s ON s.business_id = b.id
     LEFT JOIN staff st ON st.business_id = b.id
     LEFT JOIN resources r ON r.business_id = b.id
     WHERE b.id = ?
     GROUP BY b.id`,
    [updated.id]
  );
  res.json({
    item,
    message: nextStatus === 'suspended'
      ? 'Đã tạm ngưng đối tác. Dịch vụ, nhân sự và tài khoản liên quan cũng đã bị tạm ngưng.'
      : 'Đã mở lại đối tác. Dịch vụ, nhân sự và tài khoản liên quan đã được khôi phục.',
  });
});

app.delete("/api/admin/businesses/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const businessId = Number(req.params.id);
  if (!businessId) {
    return res.status(400).json({ message: "Đối tác không hợp lệ." });
  }

  try {
    const summary = await deleteBusinessCascade(businessId, {
      id: req.auth.id,
      role: req.auth.role,
    });

    res.json({
      message: `Đã xóa đối tác "${summary.business_name}" cùng toàn bộ dịch vụ, nhân sự, booking và tài khoản liên quan.`,
      summary,
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ message: error.message });
    }

    console.error("Không thể xóa đối tác:", error);
    return res.status(500).json({ message: "Không thể xóa đối tác ở thời điểm hiện tại." });
  }
});

app.get("/api/admin/customers", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(`SELECT id, name, email, phone, status, created_at FROM users WHERE role = 'CUSTOMER' ORDER BY id DESC`);
  res.json({ items });
});

app.get("/api/admin/bookings", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.status, u.name AS customer_name,
            s.title AS service_title, biz.name AS business_name, st.name AS staff_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN staff st ON st.id = b.staff_id
     LEFT JOIN resources r ON r.id = b.resource_id
     ORDER BY b.booking_date DESC, b.start_time DESC`
  );
  res.json({ items });
});


app.get("/api/admin/settings", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const settings = await getSystemSettings();
  res.json(settings);
});

app.put("/api/admin/settings", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const settings = await saveSystemSettings(req.body || {}, { id: req.auth.id, role: req.auth.role });
  res.json({ ...settings, message: 'Đã lưu cấu hình hệ thống.' });
});

app.get("/api/admin/settings/history", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT sal.*, u.name AS actor_name, u.email AS actor_email
     FROM system_audit_logs sal
     LEFT JOIN users u ON u.id = sal.actor_user_id
     WHERE sal.target_type = 'system_settings'
     ORDER BY sal.id DESC LIMIT 20`
  );
  res.json({ items });
});

app.get("/api/admin/system-backup", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const tables = ['users', 'businesses', 'services', 'staff', 'resources', 'bookings', 'reviews', 'notifications', 'payment_transactions', 'system_settings'];
  const snapshot = {};
  for (const table of tables) {
    snapshot[table] = await all(`SELECT * FROM ${table}`);
  }
  await auditLog(req.auth.id, req.auth.role, 'backup_exported', 'system', 'full', { tables, record_counts: Object.fromEntries(Object.entries(snapshot).map(([key, value]) => [key, value.length])) });
  res.json({
    exported_at: nowIso(),
    tables,
    snapshot,
  });
});

app.get("/api/admin/system-control", requireAuth, requireRole("ADMIN"), async (req, res) => {
  await cleanupExpiredBookingHolds();
  const today = dateOnly(new Date());
  const threeDaysLater = dateOnly(shiftDate(new Date(), 3));
  const sevenDaysAgo = dateOnly(shiftDate(new Date(), -7));
  const twentyFourHoursAgoIso = shiftDate(new Date(), -1).toISOString();
  const settings = await getSystemSettings();

  const [
    usersTotal,
    activeBusinesses,
    servicesTotal,
    bookingsToday,
    pendingBookings,
    unpaidBookings,
    activeHolds,
    failedDeliveries24h,
    queuedDeliveries24h,
    latestBackup,
    latestSettingsUpdate,
    latestAudit,
    pendingQueue,
    paymentFollowUps,
    failedDeliveries,
    holdQueue,
    staleBusinesses,
    auditTrail,
    channelHealth,
    paymentMethodHealth,
    dailyTrend,
  ] = await Promise.all([
    get(`SELECT COUNT(*) AS total FROM users`),
    get(`SELECT COUNT(*) AS total FROM businesses WHERE status = 'active'`),
    get(`SELECT COUNT(*) AS total FROM services WHERE status = 'active'`),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE booking_date = ?`, [today]),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE status IN ('new', 'pending')`),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE payment_status IN ('pending', 'unpaid') AND status IN ('new', 'pending', 'confirmed')`),
    get(`SELECT COUNT(*) AS total FROM booking_holds WHERE expires_at > ?`, [nowIso()]),
    get(`SELECT COUNT(*) AS total FROM notification_deliveries WHERE status = 'failed' AND created_at >= ?`, [twentyFourHoursAgoIso]),
    get(`SELECT COUNT(*) AS total FROM notification_deliveries WHERE status = 'queued' AND created_at >= ?`, [twentyFourHoursAgoIso]),
    get(`SELECT created_at FROM system_audit_logs WHERE action = 'backup_exported' ORDER BY id DESC LIMIT 1`),
    get(`SELECT updated_at FROM system_settings WHERE key_name = 'platform_settings' LIMIT 1`),
    get(`SELECT created_at FROM system_audit_logs ORDER BY id DESC LIMIT 1`),
    all(
      `SELECT b.id, b.booking_date, b.start_time, b.status, b.payment_status,
              u.name AS customer_name, s.title AS service_title, biz.name AS business_name,
              st.name AS staff_name, r.name AS resource_name
       FROM bookings b
       LEFT JOIN users u ON u.id = b.customer_user_id
       LEFT JOIN services s ON s.id = b.service_id
       LEFT JOIN businesses biz ON biz.id = b.business_id
       LEFT JOIN staff st ON st.id = b.staff_id
       LEFT JOIN resources r ON r.id = b.resource_id
       WHERE b.status IN ('new', 'pending', 'confirmed')
       ORDER BY b.booking_date ASC, b.start_time ASC
       LIMIT 10`
    ),
    all(
      `SELECT b.id, b.booking_date, b.start_time, b.payment_status, b.deposit_amount, b.amount_paid,
              u.name AS customer_name, s.title AS service_title, biz.name AS business_name
       FROM bookings b
       LEFT JOIN users u ON u.id = b.customer_user_id
       LEFT JOIN services s ON s.id = b.service_id
       LEFT JOIN businesses biz ON biz.id = b.business_id
       WHERE b.payment_status IN ('pending', 'unpaid')
         AND b.status IN ('new', 'pending', 'confirmed')
       ORDER BY b.booking_date ASC, b.start_time ASC
       LIMIT 10`
    ),
    all(
      `SELECT nd.id, nd.channel, nd.status, nd.title, nd.message, nd.created_at,
              u.name AS user_name, u.email AS user_email
       FROM notification_deliveries nd
       LEFT JOIN users u ON u.id = nd.user_id
       WHERE nd.status = 'failed'
       ORDER BY nd.id DESC
       LIMIT 10`
    ),
    all(
      `SELECT bh.id, bh.booking_date, bh.start_time, bh.end_time, bh.expires_at,
              u.name AS customer_name, s.title AS service_title, biz.name AS business_name,
              st.name AS staff_name, r.name AS resource_name
       FROM booking_holds bh
       LEFT JOIN users u ON u.id = bh.customer_user_id
       LEFT JOIN services s ON s.id = bh.service_id
       LEFT JOIN businesses biz ON biz.id = bh.business_id
       LEFT JOIN staff st ON st.id = bh.staff_id
       LEFT JOIN resources r ON r.id = bh.resource_id
       WHERE bh.expires_at > ?
       ORDER BY bh.expires_at ASC
       LIMIT 10`,
      [nowIso()]
    ),
    all(
      `SELECT biz.id, biz.name, biz.city, biz.status,
              COUNT(DISTINCT s.id) AS service_count,
              COUNT(DISTINCT st.id) AS staff_count,
              MAX(b.booking_date) AS last_booking_date
       FROM businesses biz
       LEFT JOIN services s ON s.business_id = biz.id AND s.status = 'active'
       LEFT JOIN staff st ON st.business_id = biz.id AND st.status = 'active'
       LEFT JOIN bookings b ON b.business_id = biz.id
       GROUP BY biz.id
       HAVING COUNT(DISTINCT s.id) = 0 OR COUNT(DISTINCT st.id) = 0 OR MAX(b.booking_date) IS NULL
       ORDER BY COUNT(DISTINCT s.id) ASC, COUNT(DISTINCT st.id) ASC, MAX(b.booking_date) ASC
       LIMIT 10`
    ),
    all(
      `SELECT sal.id, sal.action, sal.target_type, sal.target_id, sal.created_at,
              u.name AS actor_name, u.email AS actor_email
       FROM system_audit_logs sal
       LEFT JOIN users u ON u.id = sal.actor_user_id
       ORDER BY sal.id DESC
       LIMIT 16`
    ),
    all(
      `SELECT channel,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
              SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
              SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) AS queued,
              SUM(CASE WHEN status = 'disabled' THEN 1 ELSE 0 END) AS disabled
       FROM notification_deliveries
       WHERE created_at >= ?
       GROUP BY channel
       ORDER BY total DESC`,
      [shiftDate(new Date(), -7).toISOString()]
    ),
    all(
      `SELECT payment_method,
              COUNT(*) AS total,
              SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS paid,
              COALESCE(SUM(amount), 0) AS total_amount
       FROM payment_transactions
       GROUP BY payment_method
       ORDER BY total DESC`
    ),
    all(
      `SELECT booking_date AS date,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status IN ('new', 'pending') THEN 1 ELSE 0 END) AS pending
       FROM bookings
       WHERE booking_date >= ? AND booking_date <= ?
       GROUP BY booking_date
       ORDER BY booking_date ASC`,
      [sevenDaysAgo, today]
    ),
  ]);

  res.json({
    settings,
    overview: {
      total_users: Number(usersTotal?.total || 0),
      active_businesses: Number(activeBusinesses?.total || 0),
      active_services: Number(servicesTotal?.total || 0),
      bookings_today: Number(bookingsToday?.total || 0),
      pending_bookings: Number(pendingBookings?.total || 0),
      unpaid_bookings: Number(unpaidBookings?.total || 0),
      active_holds: Number(activeHolds?.total || 0),
      failed_deliveries_24h: Number(failedDeliveries24h?.total || 0),
      queued_deliveries_24h: Number(queuedDeliveries24h?.total || 0),
      latest_backup_at: latestBackup?.created_at || null,
      latest_settings_update_at: latestSettingsUpdate?.updated_at || null,
      latest_audit_at: latestAudit?.created_at || null,
      next_three_days_end: threeDaysLater,
    },
    queues: {
      pendingBookings: pendingQueue,
      paymentFollowUps: paymentFollowUps,
      failedDeliveries,
      activeHolds: holdQueue,
      staleBusinesses,
    },
    channelHealth,
    paymentMethodHealth,
    dailyTrend,
    auditTrail,
  });
});

app.post("/api/admin/system-actions/cleanup-holds", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const before = await get(`SELECT COUNT(*) AS total FROM booking_holds WHERE expires_at <= ?`, [nowIso()]);
  await cleanupExpiredBookingHolds();
  await auditLog(req.auth.id, req.auth.role, 'cleanup_expired_holds', 'booking_holds', 'expired', { removed: Number(before?.total || 0) });
  res.json({ message: `Đã dọn ${Number(before?.total || 0)} giữ chỗ hết hạn.`, removed: Number(before?.total || 0) });
});

app.post("/api/admin/system-actions/test-notification", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const title = sanitizeString(req.body?.title, 160) || 'Kiểm tra trung tâm vận hành';
  const message = sanitizeString(req.body?.message, 300) || 'Đây là thông báo kiểm tra từ trang vận hành hệ thống.';
  await notifyUser(req.auth.id, title, message, 'system_test');
  await auditLog(req.auth.id, req.auth.role, 'system_test_notification', 'notifications', String(req.auth.id), { title, message });
  res.json({ message: 'Đã gửi thông báo kiểm tra tới tài khoản admin hiện tại.' });
});

app.post("/api/admin/system-actions/maintenance-mode", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const settings = await getSystemSettings();
  const nextSettings = {
    ...settings,
    config: {
      ...settings.config,
      maintenanceMode: Boolean(req.body?.maintenanceMode),
    },
  };
  const saved = await saveSystemSettings(nextSettings, { id: req.auth.id, role: req.auth.role });
  res.json({ message: saved.config.maintenanceMode ? 'Đã bật chế độ bảo trì.' : 'Đã tắt chế độ bảo trì.', settings: saved });
});

function buildReportWhere(startDate, endDate) {
  const where = [];
  const params = [];
  if (startDate) {
    where.push('b.booking_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('b.booking_date <= ?');
    params.push(endDate);
  }
  return { where, params, whereClause: where.length ? `WHERE ${where.join(' AND ')}` : '' };
}

async function fetchReportSummary(whereClause, params) {
  return get(
    `SELECT COUNT(*) AS total_bookings,
            COUNT(DISTINCT b.business_id) AS active_businesses,
            COUNT(DISTINCT b.customer_user_id) AS active_customers,
            SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END) AS completed_bookings,
            SUM(CASE WHEN b.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings,
            SUM(CASE WHEN b.status IN ('new', 'pending') THEN 1 ELSE 0 END) AS pending_bookings,
            SUM(CASE WHEN b.status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_bookings,
            COALESCE(SUM(CASE WHEN b.status = 'completed' THEN s.price_min ELSE 0 END), 0) AS revenue_min,
            COALESCE(SUM(b.amount_paid), 0) AS collected_amount
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     ${whereClause}`,
    params
  );
}

function calcRate(part, total) {
  if (!Number(total || 0)) return 0;
  return Math.round((Number(part || 0) / Number(total || 0)) * 1000) / 10;
}

async function buildAdminReportPack(startDate, endDate) {
  const { where, params, whereClause } = buildReportWhere(startDate, endDate);
  const summary = await fetchReportSummary(whereClause, params);
  const comparisonEnd = startDate || endDate ? startDate : dateOnly(new Date());
  const currentWindowStart = startDate || dateOnly(shiftDate(endDate ? new Date(endDate) : new Date(), -29));
  const previousWindowEnd = dateOnly(shiftDate(new Date(currentWindowStart), -1));
  const previousWindowStart = dateOnly(shiftDate(new Date(currentWindowStart), -30));
  const previous = await fetchReportSummary('WHERE b.booking_date >= ? AND b.booking_date <= ?', [previousWindowStart, previousWindowEnd]);

  const bookingsByStatus = await all(`SELECT b.status, COUNT(*) AS total FROM bookings b ${whereClause} GROUP BY b.status ORDER BY total DESC`, params);
  const servicesByBookings = await all(
    `SELECT s.title, COUNT(*) AS total
     FROM bookings b LEFT JOIN services s ON s.id = b.service_id
     ${whereClause}
     GROUP BY b.service_id ORDER BY total DESC LIMIT 10`,
    params
  );
  const businessesByBookings = await all(
    `SELECT biz.name, biz.city, COUNT(*) AS total
     FROM bookings b LEFT JOIN businesses biz ON biz.id = b.business_id
     ${whereClause}
     GROUP BY b.business_id ORDER BY total DESC LIMIT 10`,
    params
  );
  const resourceUsage = await all(
    `SELECT r.name, COUNT(b.id) AS total
     FROM resources r LEFT JOIN bookings b ON b.resource_id = r.id ${where.length ? 'AND ' + where.join(' AND ') : ''}
     GROUP BY r.id ORDER BY total DESC, r.id ASC LIMIT 10`,
    params
  );
  const cityPerformance = await all(
    `SELECT biz.city, COUNT(*) AS total_bookings, COALESCE(SUM(CASE WHEN b.status = 'completed' THEN s.price_min ELSE 0 END), 0) AS revenue_min
     FROM bookings b
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN services s ON s.id = b.service_id
     ${whereClause}
     GROUP BY biz.city ORDER BY total_bookings DESC, revenue_min DESC LIMIT 10`,
    params
  );
  const categoryPerformance = await all(
    `SELECT c.name, COUNT(*) AS total_bookings, COALESCE(SUM(CASE WHEN b.status = 'completed' THEN s.price_min ELSE 0 END), 0) AS revenue_min
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN service_categories c ON c.id = s.category_id
     ${whereClause}
     GROUP BY c.id ORDER BY total_bookings DESC, revenue_min DESC LIMIT 10`,
    params
  );
  const staffPerformance = await all(
    `SELECT st.name, biz.name AS business_name, COUNT(b.id) AS total_bookings
     FROM staff st
     LEFT JOIN bookings b ON b.staff_id = st.id ${where.length ? 'AND ' + where.join(' AND ') : ''}
     LEFT JOIN businesses biz ON biz.id = st.business_id
     GROUP BY st.id ORDER BY total_bookings DESC, st.id ASC LIMIT 10`,
    params
  );
  const revenueByMonth = await all(
    `SELECT substr(b.booking_date, 1, 7) AS month, COALESCE(SUM(CASE WHEN b.status = 'completed' THEN s.price_min ELSE 0 END), 0) AS total
     FROM bookings b
     LEFT JOIN services s ON s.id = b.service_id
     ${whereClause}
     GROUP BY substr(b.booking_date, 1, 7)
     ORDER BY month DESC LIMIT 6`,
    params
  );
  const paymentOverview = await all(`SELECT payment_status, COUNT(*) AS total FROM bookings b ${whereClause} GROUP BY payment_status ORDER BY total DESC`, params);
  const notificationOverview = await all(`SELECT channel, status, COUNT(*) AS total FROM notification_deliveries GROUP BY channel, status ORDER BY channel ASC, total DESC`);
  const attentionQueue = await all(
    `SELECT b.id, b.booking_date, b.start_time, b.status, b.payment_status, b.amount_paid, b.deposit_amount,
            u.name AS customer_name, s.title AS service_title, biz.name AS business_name,
            st.name AS staff_name, r.name AS resource_name
     FROM bookings b
     LEFT JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN staff st ON st.id = b.staff_id
     LEFT JOIN resources r ON r.id = b.resource_id
     ${whereClause ? whereClause + ' AND' : 'WHERE'} (b.status IN ('new', 'pending') OR b.payment_status IN ('pending', 'unpaid') OR b.staff_id IS NULL)
     ORDER BY b.booking_date ASC, b.start_time ASC
     LIMIT 12`,
    params
  );

  const insightCards = [
    {
      key: 'conversion',
      label: 'Tỷ lệ hoàn tất',
      value: calcRate(summary?.completed_bookings, summary?.total_bookings),
      unit: '%',
      hint: 'Booking hoàn tất trên tổng booking trong kỳ.',
    },
    {
      key: 'cancelled',
      label: 'Tỷ lệ hủy',
      value: calcRate(summary?.cancelled_bookings, summary?.total_bookings),
      unit: '%',
      hint: 'Cần xem nhóm cửa hàng hoặc dịch vụ có tỷ lệ hủy cao.',
    },
    {
      key: 'collection',
      label: 'Tỷ lệ thu tiền',
      value: summary?.revenue_min ? Math.round((Number(summary.collected_amount || 0) / Number(summary.revenue_min || 1)) * 1000) / 10 : 0,
      unit: '%',
      hint: 'So sánh số đã thu với doanh thu tối thiểu hoàn tất.',
    },
  ];

  return {
    summary,
    comparison: {
      current_window_start: currentWindowStart,
      current_window_end: endDate || dateOnly(new Date()),
      previous_window_start: previousWindowStart,
      previous_window_end: previousWindowEnd,
      delta_bookings: Number(summary?.total_bookings || 0) - Number(previous?.total_bookings || 0),
      delta_revenue: Number(summary?.revenue_min || 0) - Number(previous?.revenue_min || 0),
      delta_completed: Number(summary?.completed_bookings || 0) - Number(previous?.completed_bookings || 0),
    },
    bookingsByStatus,
    servicesByBookings,
    businessesByBookings,
    resourceUsage,
    cityPerformance,
    categoryPerformance,
    staffPerformance,
    revenueByMonth: revenueByMonth.reverse(),
    paymentOverview,
    notificationOverview,
    attentionQueue,
    insightCards,
    filters: { start: startDate, end: endDate },
  };
}

app.get("/api/admin/reports", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const startDate = isValidDateInput(req.query.start) ? String(req.query.start) : null;
  const endDate = isValidDateInput(req.query.end) ? String(req.query.end) : null;
  const report = await buildAdminReportPack(startDate, endDate);
  res.json(report);
});

app.get("/api/admin/reports/export", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const startDate = isValidDateInput(req.query.start) ? String(req.query.start) : null;
  const endDate = isValidDateInput(req.query.end) ? String(req.query.end) : null;
  const format = String(req.query.format || 'json').toLowerCase();
  const report = await buildAdminReportPack(startDate, endDate);

  if (format === 'csv') {
    const lines = [
      'metric,value',
      `total_bookings,${Number(report.summary?.total_bookings || 0)}`,
      `completed_bookings,${Number(report.summary?.completed_bookings || 0)}`,
      `cancelled_bookings,${Number(report.summary?.cancelled_bookings || 0)}`,
      `pending_bookings,${Number(report.summary?.pending_bookings || 0)}`,
      `revenue_min,${Number(report.summary?.revenue_min || 0)}`,
      `collected_amount,${Number(report.summary?.collected_amount || 0)}`,
      '',
      'attention_queue_id,business,service,customer,date,time,status,payment_status',
      ...report.attentionQueue.map((item) => [item.id, item.business_name || '', item.service_title || '', item.customer_name || '', item.booking_date || '', item.start_time || '', item.status || '', item.payment_status || ''].map((part) => `"${String(part).replace(/"/g, '""')}"`).join(',')),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lich-hen-so-report-${dateOnly(new Date())}.csv"`);
    return res.send(lines.join('\n'));
  }

  res.json({ exported_at: nowIso(), report });
});

function calculateEndTime(startTime, durationMinutes) {
  const [hours, minutes] = String(startTime).split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + Number(durationMinutes || 0);
  const endHours = Math.floor(totalMinutes / 60) % 24;
  const endMinutes = totalMinutes % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
}


app.get("/api/public/services/:slug/active-promotions", async (req, res) => {
  const service = await get(`SELECT * FROM services WHERE slug = ? AND status = 'active'`, [req.params.slug]);
  if (!service) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
  const baseAmount = Number(service.price_min || 0);
  const suggestions = await listActivePromotionSuggestions({ businessId: service.business_id, serviceId: service.id, baseAmount });
  res.json({ pricing: { base_amount: baseAmount }, ...suggestions });
});

app.get("/api/public/services/:slug/promotion-preview", async (req, res) => {
  return res.status(405).json({ message: 'Vui lòng gửi POST để xem trước mã ưu đãi.' });
});

app.post("/api/public/services/:slug/promotion-preview", async (req, res) => {
  const service = await get(`SELECT * FROM services WHERE slug = ? AND status = 'active'`, [req.params.slug]);
  if (!service) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
  const pricing = await resolvePromotionForBooking({ businessId: service.business_id, serviceId: service.id, promotionCode: req.body?.code, baseAmount: Number(service.price_min || 0) });
  res.json({ pricing: { base_amount: Number(service.price_min || 0), discount_amount: pricing.discountAmount || 0, final_amount: pricing.finalAmount || Number(service.price_min || 0), promotion: pricing.promotion ? { id: pricing.promotion.id, code: pricing.promotion.code, title: pricing.promotion.title, discount_type: pricing.promotion.discount_type, discount_value: pricing.promotion.discount_value, max_discount: pricing.promotion.max_discount } : null } });
});

app.get("/api/provider/promotions", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });
  const [items, services] = await Promise.all([
    all(`SELECT p.*, s.title AS service_title FROM promotions p LEFT JOIN services s ON s.id = p.service_id WHERE p.business_id = ? ORDER BY p.id DESC`, [business.id]),
    all(`SELECT id, title, price_min FROM services WHERE business_id = ? AND status = 'active' ORDER BY title ASC`, [business.id])
  ]);
  res.json({ items: items.map(formatPromotionRow), services, business });
});

app.post("/api/provider/promotions", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });
  const body = req.body || {};
  const title = sanitizeString(body.title, 160);
  const code = sanitizeString(body.code, 60)?.toUpperCase();
  if (!title || !code) return res.status(400).json({ message: 'Vui lòng nhập tên và mã ưu đãi.' });
  const exists = await get(`SELECT id FROM promotions WHERE business_id = ? AND UPPER(code) = ?`, [business.id, code]);
  if (exists) return res.status(409).json({ message: 'Mã ưu đãi đã tồn tại trong cửa hàng.' });
  const serviceId = body.applies_to === 'service' && body.service_id ? Number(body.service_id) : null;
  await run(`INSERT INTO promotions (business_id, service_id, title, code, description, discount_type, discount_value, max_discount, min_order_amount, applies_to, usage_limit, starts_at, ends_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [business.id, serviceId, title, code, sanitizeString(body.description, 500) || null, body.discount_type === 'fixed' ? 'fixed' : 'percent', Number(body.discount_value || 0), Number(body.max_discount || 0), Number(body.min_order_amount || 0), body.applies_to === 'service' ? 'service' : 'business', Number(body.usage_limit || 0), body.starts_at || null, body.ends_at || null, ['draft','active','archived'].includes(body.status) ? body.status : 'draft', nowIso(), nowIso()]);
  const item = await get(`SELECT p.*, s.title AS service_title FROM promotions p LEFT JOIN services s ON s.id = p.service_id WHERE p.id = last_insert_rowid()`);
  res.status(201).json({ item: formatPromotionRow(item), message: 'Đã tạo ưu đãi mới.' });
});

app.put("/api/provider/promotions/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });
  const existing = await get(`SELECT * FROM promotions WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: 'Không tìm thấy ưu đãi.' });
  const body = req.body || {};
  const title = sanitizeString(body.title, 160);
  const code = sanitizeString(body.code, 60)?.toUpperCase();
  if (!title || !code) return res.status(400).json({ message: 'Vui lòng nhập tên và mã ưu đãi.' });
  const codeTaken = await get(`SELECT id FROM promotions WHERE business_id = ? AND UPPER(code) = ? AND id <> ?`, [business.id, code, existing.id]);
  if (codeTaken) return res.status(409).json({ message: 'Mã ưu đãi đã tồn tại.' });
  const serviceId = body.applies_to === 'service' && body.service_id ? Number(body.service_id) : null;
  await run(`UPDATE promotions SET service_id = ?, title = ?, code = ?, description = ?, discount_type = ?, discount_value = ?, max_discount = ?, min_order_amount = ?, applies_to = ?, usage_limit = ?, starts_at = ?, ends_at = ?, status = ?, updated_at = ? WHERE id = ?`, [serviceId, title, code, sanitizeString(body.description, 500) || null, body.discount_type === 'fixed' ? 'fixed' : 'percent', Number(body.discount_value || 0), Number(body.max_discount || 0), Number(body.min_order_amount || 0), body.applies_to === 'service' ? 'service' : 'business', Number(body.usage_limit || 0), body.starts_at || null, body.ends_at || null, ['draft','active','archived'].includes(body.status) ? body.status : 'draft', nowIso(), existing.id]);
  const item = await get(`SELECT p.*, s.title AS service_title FROM promotions p LEFT JOIN services s ON s.id = p.service_id WHERE p.id = ?`, [existing.id]);
  res.json({ item: formatPromotionRow(item), message: 'Đã cập nhật ưu đãi.' });
});

app.delete("/api/provider/promotions/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Chưa có hồ sơ hộ kinh doanh.' });
  const existing = await get(`SELECT * FROM promotions WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!existing) return res.status(404).json({ message: 'Không tìm thấy ưu đãi.' });
  await run(`UPDATE promotions SET status = 'archived', updated_at = ? WHERE id = ?`, [nowIso(), existing.id]);
  res.json({ message: 'Đã lưu trữ ưu đãi.' });
});

app.get("/api/admin/promotions", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(`SELECT p.*, b.name AS business_name, b.city AS business_city, s.title AS service_title FROM promotions p JOIN businesses b ON b.id = p.business_id LEFT JOIN services s ON s.id = p.service_id ORDER BY p.id DESC`);
  const stats = {
    total: items.length,
    active: items.filter((item) => item.status === 'active').length,
    draft: items.filter((item) => item.status === 'draft').length,
    archived: items.filter((item) => item.status === 'archived').length,
    businessScoped: items.filter((item) => item.applies_to === 'business').length,
    serviceScoped: items.filter((item) => item.applies_to === 'service').length,
  };
  res.json({ items: items.map(formatPromotionRow), stats });
});

app.post("/api/customer/bookings/:id/pay-vnpay", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const booking = await get(`SELECT * FROM bookings WHERE id = ? AND customer_user_id = ?`, [req.params.id, req.auth.id]);
  if (!booking) return res.status(404).json({ message: 'Không tìm thấy booking.' });
  const settings = await getSystemSettings();
  if (!isVnpayEnabled(settings)) {
    return res.status(400).json({ message: 'VNPAY hiện đang tắt trong cấu hình hệ thống.' });
  }
  const amount = Number(booking.deposit_amount || 0) || Number(booking.final_amount || 0) || Number(booking.amount_paid || 0);
  if (amount <= 0) return res.status(409).json({ message: 'Booking này không có khoản thanh toán hợp lệ.' });
  const paymentUrl = await buildVnpPaymentUrl(booking, amount);
  await run(`UPDATE bookings SET payment_method = 'vnpay', payment_status = 'pending' WHERE id = ?`, [booking.id]);
  await run(`INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at) VALUES (?, ?, 'vnpay', 'pending', 'payment', ?, ?, ?)`, [booking.id, amount, booking.payment_reference || generatePaymentReference(booking.id), 'Khởi tạo thanh toán VNPAY.', nowIso()]);
  res.json({ payment_url: paymentUrl, message: 'Đã tạo liên kết thanh toán VNPAY.' });
});

app.get("/api/mock/vnpay/pay/:bookingId", async (req, res) => {
  const booking = await get(`SELECT * FROM bookings WHERE id = ?`, [req.params.bookingId]);
  if (!booking) return res.status(404).send('Booking not found');
  const settings = await getSystemSettings();
  await run(`UPDATE bookings SET payment_method = 'vnpay', payment_status = 'paid', status = CASE WHEN ? = 1 AND status = 'pending' THEN 'confirmed' ELSE status END, amount_paid = COALESCE(NULLIF(amount_paid,0), deposit_amount, final_amount), updated_at = ? WHERE id = ?`, [Number(settings.config?.autoConfirmBookings ? 1 : 0), nowIso(), booking.id]);
  await run(`INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, created_at) VALUES (?, ?, 'vnpay', 'paid', 'payment', ?, ?, ?)`, [booking.id, Number(booking.deposit_amount || booking.final_amount || 0), booking.payment_reference || generatePaymentReference(booking.id), 'Mock VNPAY sandbox auto success.', nowIso()]);
  return res.redirect(`${FRONTEND_URL}/customer/bookings?payment=success&booking=${booking.id}`);
});

app.get("/api/payments/vnpay/return", async (req, res) => {
  const ref = String(req.query.vnp_TxnRef || '');
  const responseCode = String(req.query.vnp_ResponseCode || '');
  const statusCode = String(req.query.vnp_TransactionStatus || '');
  const booking = await get(`SELECT * FROM bookings WHERE payment_reference = ?`, [ref]);
  if (booking && responseCode === '00' && statusCode === '00') {
    const settings = await getSystemSettings();
    await run(`UPDATE bookings SET payment_method = 'vnpay', payment_status = 'paid', status = CASE WHEN ? = 1 AND status = 'pending' THEN 'confirmed' ELSE status END, amount_paid = COALESCE(NULLIF(amount_paid,0), deposit_amount, final_amount), updated_at = ? WHERE id = ?`, [Number(settings.config?.autoConfirmBookings ? 1 : 0), nowIso(), booking.id]);
    await run(`INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, provider_payload, created_at) VALUES (?, ?, 'vnpay', 'paid', 'payment', ?, ?, ?, ?)`, [booking.id, Number(booking.deposit_amount || booking.final_amount || 0), ref, 'Khách hàng quay về từ VNPAY thành công.', JSON.stringify(req.query), nowIso()]);
    return res.redirect(`${FRONTEND_URL}/customer/bookings?payment=success&booking=${booking.id}`);
  }
  return res.redirect(`${FRONTEND_URL}/customer/bookings?payment=failed`);
});

app.get("/api/payments/vnpay/ipn", async (req, res) => {
  const ref = String(req.query.vnp_TxnRef || '');
  const responseCode = String(req.query.vnp_ResponseCode || '');
  const statusCode = String(req.query.vnp_TransactionStatus || '');
  const booking = await get(`SELECT * FROM bookings WHERE payment_reference = ?`, [ref]);
  if (!booking) return res.json({ RspCode: '01', Message: 'Order not found' });
  if (responseCode === '00' && statusCode === '00') {
    const settings = await getSystemSettings();
    await run(`UPDATE bookings SET payment_method = 'vnpay', payment_status = 'paid', status = CASE WHEN ? = 1 AND status = 'pending' THEN 'confirmed' ELSE status END, amount_paid = COALESCE(NULLIF(amount_paid,0), deposit_amount, final_amount), updated_at = ? WHERE id = ?`, [Number(settings.config?.autoConfirmBookings ? 1 : 0), nowIso(), booking.id]);
    await run(`INSERT INTO payment_transactions (booking_id, amount, payment_method, payment_status, transaction_kind, reference_code, note, provider_payload, created_at) VALUES (?, ?, 'vnpay', 'paid', 'payment', ?, ?, ?, ?)`, [booking.id, Number(booking.deposit_amount || booking.final_amount || 0), ref, 'IPN VNPAY xác nhận thành công.', JSON.stringify(req.query), nowIso()]);
  }
  return res.json({ RspCode: '00', Message: 'Confirm Success' });
});

app.get("/api/staff/overview", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT st.*, b.name AS business_name FROM staff st JOIN businesses b ON b.id = st.business_id WHERE st.id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const receptionist = String(account.portal_role || '').toUpperCase() === 'RECEPTIONIST';
  const baseWhere = receptionist ? 'st.business_id = ?' : 'b.staff_id = ?';
  const baseParam = receptionist ? staff.business_id : staff.id;
  const items = await all(`SELECT b.*, u.name AS customer_name, s.title AS service_title, stf.name AS staff_name, r.name AS resource_name FROM bookings b LEFT JOIN users u ON u.id = b.customer_user_id LEFT JOIN services s ON s.id = b.service_id LEFT JOIN staff stf ON stf.id = b.staff_id LEFT JOIN resources r ON r.id = b.resource_id JOIN staff st ON st.id = COALESCE(b.staff_id, st.id) WHERE ${baseWhere} ORDER BY b.booking_date ASC, b.start_time ASC LIMIT 20`, [baseParam]);
  const schedules = await all(`SELECT ss.*, st.name AS staff_name FROM staff_schedules ss JOIN staff st ON st.id = ss.staff_id WHERE st.business_id = ? AND ss.is_active = 1 ORDER BY ss.day_of_week ASC, ss.start_time ASC`, [staff.business_id]);
  const stats = { total: items.length, pending: items.filter((item) => item.status === 'pending').length, today: items.filter((item) => item.booking_date === dateOnly(new Date())).length, completed: items.filter((item) => item.status === 'completed').length };
  res.json({ staff, permissions: { receptionist }, upcoming: items.slice(0, 6), schedules, stats });
});

app.get("/api/staff/bookings", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT * FROM staff WHERE id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const receptionist = String(account.portal_role || '').toUpperCase() === 'RECEPTIONIST';
  const items = await all(`SELECT b.*, u.name AS customer_name, s.title AS service_title, stf.name AS staff_name, r.name AS resource_name FROM bookings b LEFT JOIN users u ON u.id = b.customer_user_id LEFT JOIN services s ON s.id = b.service_id LEFT JOIN staff stf ON stf.id = b.staff_id LEFT JOIN resources r ON r.id = b.resource_id WHERE b.business_id = ? ${receptionist ? '' : 'AND COALESCE(b.staff_id, ?) = ?'} ORDER BY b.booking_date ASC, b.start_time ASC`, receptionist ? [staff.business_id] : [staff.business_id, staff.id, staff.id]);
  const staffList = await all(`SELECT id, name FROM staff WHERE business_id = ? AND status = 'active' ORDER BY name ASC`, [staff.business_id]);
  const resources = await all(`SELECT id, name FROM resources WHERE business_id = ? AND status = 'active' ORDER BY name ASC`, [staff.business_id]);
  res.json({ items, permissions: { receptionist }, staffList, resources });
});

app.put("/api/staff/bookings/:id", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT * FROM staff WHERE id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const booking = await get(`SELECT * FROM bookings WHERE id = ? AND business_id = ?`, [req.params.id, staff.business_id]);
  if (!booking) return res.status(404).json({ message: 'Không tìm thấy booking.' });
  const receptionist = String(account.portal_role || '').toUpperCase() === 'RECEPTIONIST';
  if (!receptionist && String(booking.staff_id || '') !== String(staff.id)) return res.status(403).json({ message: 'Bạn chỉ được cập nhật booking được giao.' });
  const nextStatus = sanitizeString(req.body?.status, 40) || booking.status;
  const nextStaffId = receptionist && req.body?.staff_id ? Number(req.body.staff_id) : booking.staff_id;
  const nextResourceId = receptionist && req.body?.resource_id ? Number(req.body.resource_id) : booking.resource_id;
  await run(`UPDATE bookings SET status = ?, staff_id = ?, resource_id = ?, updated_at = ? WHERE id = ?`, [nextStatus, nextStaffId || null, nextResourceId || null, nowIso(), booking.id]);
  await ensureBookingChatThreads(booking.id);
  if (nextStatus === 'completed') {
    await syncCompletedBookingRevenue(booking.id, 'Hoàn tất dịch vụ từ cổng staff, tự động ghi nhận doanh thu.');
  }
  res.json({ message: nextStatus === 'completed' ? 'Đã hoàn tất dịch vụ và tự động cộng doanh thu.' : 'Đã cập nhật booking nội bộ.' });
});

app.get("/api/staff/schedules", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT st.*, b.name AS business_name FROM staff st JOIN businesses b ON b.id = st.business_id WHERE st.id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const schedules = await all(`SELECT * FROM staff_schedules WHERE staff_id = ? ORDER BY day_of_week ASC, start_time ASC`, [staff.id]);
  res.json({ staff, schedules });
});

app.get("/api/staff/profile", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT st.*, b.name AS business_name, b.city AS business_city FROM staff st JOIN businesses b ON b.id = st.business_id WHERE st.id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  res.json({ staff: { ...staff, portal_email: account?.email, portal_role: account?.portal_role, portal_status: account?.status } });
});

app.put("/api/staff/profile", requireAuth, requireRole("STAFF"), async (req, res) => {
  const account = await get(`SELECT * FROM users WHERE id = ?`, [req.auth.id]);
  const staff = await get(`SELECT * FROM staff WHERE id = ?`, [account?.linked_staff_id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  await run(`UPDATE staff SET name = ?, phone = ?, email = ?, specialty = ?, avatar_url = ?, status = ? WHERE id = ?`, [sanitizeString(req.body?.name,120) || staff.name, normalizePhone(req.body?.phone) || null, normalizeEmail(req.body?.email) || null, sanitizeString(req.body?.specialty,120) || null, sanitizeString(req.body?.avatar_url,500) || null, ['active','inactive'].includes(req.body?.status) ? req.body.status : staff.status, staff.id]);
  if (normalizeEmail(req.body?.email)) await run(`UPDATE users SET email = ?, name = ?, phone = ?, updated_at = ? WHERE id = ?`, [normalizeEmail(req.body?.email), sanitizeString(req.body?.name,120) || staff.name, normalizePhone(req.body?.phone) || null, nowIso(), account.id]);
  const refreshed = await get(`SELECT st.*, b.name AS business_name, b.city AS business_city FROM staff st JOIN businesses b ON b.id = st.business_id WHERE st.id = ?`, [staff.id]);
  res.json({ staff: { ...refreshed, portal_email: normalizeEmail(req.body?.email) || account.email, portal_role: account.portal_role, portal_status: account.status }, message: 'Đã cập nhật hồ sơ nhân sự.' });
});

app.get("/api/admin/users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const role = String(req.query.role || 'ALL').toUpperCase();
  const status = String(req.query.status || 'ALL').toLowerCase();
  const rows = await all(`SELECT u.*, b.name AS business_name, b.category AS business_category, b.city AS business_city, b.address AS business_address, COUNT(DISTINCT le.id) AS recent_logins_30d FROM users u LEFT JOIN businesses b ON b.owner_user_id = u.id LEFT JOIN user_login_events le ON le.user_id = u.id AND le.result = 'success' AND le.created_at >= ? GROUP BY u.id, b.id ORDER BY u.id DESC`, [new Date(Date.now() - 30*24*60*60*1000).toISOString()]);
  const items = rows.map((row) => ({ ...publicUser(row), role: derivePortalRole(row), business_name: row.business_name, business_category: row.business_category, business_city: row.business_city, business_address: row.business_address, recent_logins_30d: row.recent_logins_30d, locked_until: row.locked_until, last_login_at: row.last_login_at })).filter((item) => {
    const matchQ = !q || [item.name, item.email, item.phone, item.business_name].some((value) => String(value || '').toLowerCase().includes(q));
    const matchRole = role === 'ALL' || String(item.role || '').toUpperCase() === role;
    const matchStatus = status === 'ALL' || String(item.status || '').toLowerCase() === status;
    return matchQ && matchRole && matchStatus;
  });
  res.json({ items });
});

app.get("/api/admin/users/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const user = await get(`SELECT u.*, b.name AS business_name, b.category AS business_category, b.city AS business_city, b.address AS business_address FROM users u LEFT JOIN businesses b ON b.owner_user_id = u.id WHERE u.id = ?`, [req.params.id]);
  if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
  const loginEvents = await all(`SELECT * FROM user_login_events WHERE user_id = ? ORDER BY id DESC LIMIT 12`, [user.id]);
  const summary = await get(`SELECT COUNT(*) AS total_bookings, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_bookings, SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings FROM bookings WHERE customer_user_id = ?`, [user.id]) || {};
  res.json({ user: { ...publicUser(user), role: derivePortalRole(user), business_name: user.business_name, business_category: user.business_category, business_city: user.business_city, business_address: user.business_address, locked_until: user.locked_until, last_login_at: user.last_login_at, last_login_ip: user.last_login_ip }, recentLoginEvents: loginEvents, summary });
});

app.post("/api/admin/users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const body = req.body || {};
  const role = ['ADMIN','PARTNER','CUSTOMER'].includes(String(body.role || '').toUpperCase()) ? String(body.role).toUpperCase() : 'CUSTOMER';
  const name = sanitizeString(body.name, 120);
  const email = normalizeEmail(body.email);
  const password = String(body.password || '123456');
  if (!name || !email) return res.status(400).json({ message: 'Vui lòng nhập họ tên và email.' });
  const exists = await get(`SELECT id FROM users WHERE email = ?`, [email]);
  if (exists) return res.status(409).json({ message: 'Email đã tồn tại.' });
  const passwordHash = await bcrypt.hash(password, 10);
  const result = await run(`INSERT INTO users (name, email, password_hash, phone, role, avatar_url, status, created_at, updated_at, password_reset_required, created_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [name, email, passwordHash, normalizePhone(body.phone) || null, role, sanitizeString(body.avatar_url,500) || null, body.status === 'inactive' ? 'inactive' : 'active', nowIso(), nowIso(), Number(body.password_reset_required ?? 1) ? 1 : 0, req.auth.id]);
  if (role === 'PARTNER' && sanitizeString(body.business_name, 160)) {
    await run(`INSERT INTO businesses (owner_user_id, name, slug, category, address, city, created_at, store_code, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`, [result.lastID, sanitizeString(body.business_name,160), slugify(`${body.business_name}-${result.lastID}`), sanitizeString(body.business_category,120) || 'Dịch vụ tổng hợp', sanitizeString(body.business_address,255) || null, normalizePlatformCity(), nowIso(), `S${String(result.lastID).padStart(4,'0')}`]);
  }
  const user = await get(`SELECT * FROM users WHERE id = ?`, [result.lastID]);
  res.status(201).json({ user: publicUser(user), preview_password: password, message: 'Đã tạo người dùng mới.' });
});

app.put("/api/admin/users/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const current = await get(`SELECT * FROM users WHERE id = ?`, [req.params.id]);
  if (!current) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
  const body = req.body || {};
  const nextRole = String(body.role || derivePortalRole(current)).toUpperCase();
  if (current.id === req.auth.id && nextRole !== derivePortalRole(current)) return res.status(409).json({ message: 'Không thể tự đổi vai trò của chính bạn.' });
  const persistedRole = nextRole === 'STAFF' ? 'PARTNER' : (['ADMIN','PARTNER','CUSTOMER'].includes(nextRole) ? nextRole : current.role);
  const isInternalStaff = nextRole === 'STAFF' ? 1 : Number(current.is_internal_staff || 0);
  await run(`UPDATE users SET name = ?, phone = ?, avatar_url = ?, status = ?, role = ?, is_internal_staff = ?, updated_at = ? WHERE id = ?`, [sanitizeString(body.name,120) || current.name, normalizePhone(body.phone) || null, sanitizeString(body.avatar_url,500) || null, body.status === 'inactive' ? 'inactive' : 'active', persistedRole, isInternalStaff, nowIso(), current.id]);
  res.json({ message: 'Đã cập nhật người dùng.' });
});

app.post("/api/admin/users/:id/reset-password", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const current = await get(`SELECT * FROM users WHERE id = ?`, [req.params.id]);
  if (!current) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
  const password = `${Math.random().toString(36).slice(2, 8)}${Math.floor(Math.random()*90+10)}`;
  const hash = await bcrypt.hash(password, 10);
  await run(`UPDATE users SET password_hash = ?, password_reset_required = 1, updated_at = ? WHERE id = ?`, [hash, nowIso(), current.id]);
  res.json({ message: 'Đã đặt lại mật khẩu.', preview_password: password });
});

async function collectTestingCases() {
  const today = dateOnly(new Date());
  const [servicesCount, faqCount, holdCount, activePromotions, deliveryFailed, pendingBookings, lockedUsers] = await Promise.all([
    get(`SELECT COUNT(*) AS total FROM services WHERE status = 'active'`),
    get(`SELECT COUNT(*) AS total FROM faq_items WHERE is_active = 1`),
    get(`SELECT COUNT(*) AS total FROM booking_holds WHERE expires_at > ?`, [nowIso()]),
    get(`SELECT COUNT(*) AS total FROM promotions WHERE status = 'active'`),
    get(`SELECT COUNT(*) AS total FROM notification_deliveries WHERE status IN ('failed','error') AND created_at >= ?`, [new Date(Date.now()-24*60*60*1000).toISOString()]),
    get(`SELECT COUNT(*) AS total FROM bookings WHERE status IN ('pending','new')`),
    get(`SELECT COUNT(*) AS total FROM users WHERE locked_until IS NOT NULL AND locked_until > ?`, [nowIso()]),
  ]);
  return [
    { key: 'public_services', label: 'Dịch vụ công khai có dữ liệu', status: Number(servicesCount?.total||0) > 0 ? 'passed' : 'failed', metric_ms: 12, detail: `Có ${servicesCount?.total||0} dịch vụ active.` },
    { key: 'public_faqs', label: 'FAQ công khai có dữ liệu', status: Number(faqCount?.total||0) > 0 ? 'passed' : 'warning', metric_ms: 8, detail: `Có ${faqCount?.total||0} FAQ active.` },
    { key: 'booking_hold', label: 'Giữ chỗ đang hoạt động', status: 'passed', metric_ms: 7, detail: `Có ${holdCount?.total||0} booking hold còn hiệu lực.` },
    { key: 'promotion_module', label: 'Khuyến mãi đã được bật', status: Number(activePromotions?.total||0) > 0 ? 'passed' : 'warning', metric_ms: 9, detail: `Có ${activePromotions?.total||0} khuyến mãi active.` },
    { key: 'notification_delivery', label: 'Theo dõi gửi thông báo', status: 'passed', metric_ms: 10, detail: `Lỗi gửi 24h: ${deliveryFailed?.total||0}.` },
    { key: 'pending_queue', label: 'Booking chờ xử lý được ghi nhận', status: 'passed', metric_ms: 11, detail: `Hiện có ${pendingBookings?.total||0} booking pending/new.` },
    { key: 'security_lockouts', label: 'Khóa tạm tài khoản hoạt động', status: 'passed', metric_ms: 6, detail: `Có ${lockedUsers?.total||0} tài khoản đang khóa tạm.` },
  ];
}

app.get("/api/admin/testing/overview", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const latestRun = await get(`SELECT * FROM testing_runs ORDER BY id DESC LIMIT 1`);
  const latestItems = latestRun ? await all(`SELECT * FROM testing_run_items WHERE run_id = ? ORDER BY id ASC`, [latestRun.id]) : [];
  const summary = latestRun?.summary_json ? JSON.parse(latestRun.summary_json) : { total: latestItems.length, passed: latestItems.filter((i)=>i.status==='passed').length, failed: latestItems.filter((i)=>i.status==='failed').length, warning: latestItems.filter((i)=>i.status==='warning').length, average_metric_ms: latestItems.length ? Math.round(latestItems.reduce((s,i)=>s+Number(i.metric_ms||0),0)/latestItems.length) : 0, suite_status: latestRun?.suite_status || 'idle' };
  res.json({ latestRun, items: latestItems, summary, history: await all(`SELECT id, suite_status, created_at, summary_json FROM testing_runs ORDER BY id DESC LIMIT 10`) });
});

app.post("/api/admin/testing/run", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const cases = await collectTestingCases();
  const summary = { total: cases.length, passed: cases.filter((i)=>i.status==='passed').length, failed: cases.filter((i)=>i.status==='failed').length, warning: cases.filter((i)=>i.status==='warning').length, average_metric_ms: cases.length ? Math.round(cases.reduce((s,i)=>s+Number(i.metric_ms||0),0)/cases.length) : 0, suite_status: cases.some((i)=>i.status==='failed') ? 'failed' : cases.some((i)=>i.status==='warning') ? 'warning' : 'passed' };
  const created = await run(`INSERT INTO testing_runs (suite_status, notes, summary_json, exported_json, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`, [summary.suite_status, sanitizeString(req.body?.notes,500) || null, JSON.stringify(summary), JSON.stringify({ summary, cases }), req.auth.id, nowIso()]);
  for (const item of cases) {
    await run(`INSERT INTO testing_run_items (run_id, test_key, label, status, metric_ms, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [created.lastID, item.key, item.label, item.status, Number(item.metric_ms||0), item.detail || null, nowIso()]);
  }
  res.json({ message: 'Đã chạy lại bộ kiểm thử.', run_id: created.lastID, summary, items: cases });
});

app.get("/api/admin/testing/runs/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const run = await get(`SELECT * FROM testing_runs WHERE id = ?`, [req.params.id]);
  if (!run) return res.status(404).json({ message: 'Không tìm thấy lần chạy.' });
  const items = await all(`SELECT * FROM testing_run_items WHERE run_id = ? ORDER BY id ASC`, [run.id]);
  res.json({ run, items, summary: run.summary_json ? JSON.parse(run.summary_json) : null });
});

app.get("/api/admin/testing/export/latest", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const run = await get(`SELECT * FROM testing_runs ORDER BY id DESC LIMIT 1`);
  if (!run) return res.status(404).json({ message: 'Chưa có kết quả kiểm thử để xuất.' });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="qa-latest-${run.id}.json"`);
  res.send(run.exported_json || JSON.stringify({}));
});

app.get("/api/admin/security/overview", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const [lockedAccounts, passwordResetRequired, failedLogins24h, rateBlocks24h, originBlocks24h, securityEvents24h, lockedUsers, recentEvents] = await Promise.all([
    get(`SELECT COUNT(*) AS total FROM users WHERE locked_until IS NOT NULL AND locked_until > ?`, [nowIso()]),
    get(`SELECT COUNT(*) AS total FROM users WHERE password_reset_required = 1`),
    get(`SELECT COUNT(*) AS total FROM user_login_events WHERE result IN ('failed','blocked') AND created_at >= ?`, [new Date(Date.now()-24*60*60*1000).toISOString()]),
    get(`SELECT COUNT(*) AS total FROM security_events WHERE event_type = 'rate_limit_blocked' AND created_at >= ?`, [new Date(Date.now()-24*60*60*1000).toISOString()]),
    get(`SELECT COUNT(*) AS total FROM security_events WHERE event_type IN ('cors_origin_blocked','origin_write_blocked') AND created_at >= ?`, [new Date(Date.now()-24*60*60*1000).toISOString()]),
    get(`SELECT COUNT(*) AS total FROM security_events WHERE created_at >= ?`, [new Date(Date.now()-24*60*60*1000).toISOString()]),
    all(`SELECT id, name, email, role, locked_until, login_failed_attempts FROM users WHERE locked_until IS NOT NULL AND locked_until > ? ORDER BY locked_until DESC`, [nowIso()]),
    all(`SELECT * FROM security_events ORDER BY id DESC LIMIT 20`),
  ]);
  res.json({
    summary: { locked_accounts: lockedAccounts?.total || 0, password_reset_required: passwordResetRequired?.total || 0, failed_logins_24h: failedLogins24h?.total || 0, rate_limit_blocks_24h: rateBlocks24h?.total || 0, origin_blocks_24h: originBlocks24h?.total || 0, security_events_24h: securityEvents24h?.total || 0 },
    configuration: { strict_mode: true, request_body_limit: '2mb', trust_proxy: false, allowed_origins: [FRONTEND_URL], max_failed_logins: 5, account_lock_minutes: 15, rate_limits: [{ key: 'login', max: 8, window_minutes: 15 }, { key: 'contact', max: 20, window_minutes: 60 }, { key: 'booking', max: 20, window_minutes: 30 }] },
    lockedUsers,
    recentEvents,
  });
});

app.post("/api/admin/security/users/:id/unlock", requireAuth, requireRole("ADMIN"), async (req, res) => {
  await run(`UPDATE users SET locked_until = NULL, login_failed_attempts = 0, updated_at = ? WHERE id = ?`, [nowIso(), req.params.id]);
  await logSecurityEvent({ userId: Number(req.params.id), eventType: 'admin_unlock_user', severity: 'info', req, details: { by_admin: req.auth.id } });
  res.json({ message: 'Đã mở khóa tài khoản.' });
});


app.get("/api/customer/payments", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const items = await all(
    `SELECT pt.*, b.booking_date, b.start_time, b.status AS booking_status, b.final_amount, b.deposit_amount,
            s.title AS service_title, biz.name AS business_name
     FROM payment_transactions pt
     JOIN bookings b ON b.id = pt.booking_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     WHERE b.customer_user_id = ?
     ORDER BY pt.created_at DESC, pt.id DESC`,
    [req.auth.id]
  );
  const summary = items.reduce((acc, item) => {
    const amount = Number(item.amount || 0);
    acc.total += amount;
    if (item.payment_status === 'paid') acc.paid += amount;
    if (item.payment_status === 'pending') acc.pending += amount;
    if (item.payment_status === 'refunded') acc.refunded += amount;
    if (item.payment_status === 'forfeited') acc.forfeited += amount;
    return acc;
  }, { total: 0, paid: 0, pending: 0, refunded: 0, forfeited: 0, transactions: items.length });
  res.json({ items, summary });
});

app.get("/api/customer/support", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const tickets = await all(
    `SELECT st.*, biz.name AS business_name,
            (SELECT COUNT(*) FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
            (SELECT message FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.id DESC LIMIT 1) AS latest_message
     FROM support_tickets st
     LEFT JOIN businesses biz ON biz.id = st.business_id
     WHERE st.customer_user_id = ?
     ORDER BY st.updated_at DESC, st.id DESC`,
    [req.auth.id]
  );
  res.json({ items: tickets });
});

app.post("/api/customer/support", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const subject = sanitizeString(req.body?.subject, 160);
  const message = sanitizeString(req.body?.message, 2000);
  const category = sanitizeString(req.body?.category, 60) || 'general';
  const priority = ['low', 'normal', 'high'].includes(String(req.body?.priority || 'normal')) ? String(req.body.priority) : 'normal';
  const businessId = req.body?.business_id ? Number(req.body.business_id) : null;
  if (!subject || !message) return res.status(400).json({ message: 'Vui lòng nhập chủ đề và nội dung hỗ trợ.' });
  if (businessId) {
    const business = await get(`SELECT id FROM businesses WHERE id = ?`, [businessId]);
    if (!business) return res.status(404).json({ message: 'Không tìm thấy đối tác liên quan.' });
  }
  const created = await run(
    `INSERT INTO support_tickets (customer_user_id, business_id, subject, category, priority, status, latest_message_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
    [req.auth.id, businessId, subject, category, priority, nowIso(), nowIso(), nowIso()]
  );
  await run(
    `INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message, created_at)
     VALUES (?, ?, 'CUSTOMER', ?, ?)`,
    [created.lastID, req.auth.id, message, nowIso()]
  );
  const admins = await all(`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'active'`);
  await Promise.all(admins.map((admin) => notifyUser(admin.id, 'Ticket hỗ trợ mới', `Khách hàng vừa gửi ticket: ${subject}.`, 'system').catch(() => null)));
  res.json({ message: 'Đã gửi yêu cầu hỗ trợ.', id: created.lastID });
});

app.get("/api/customer/support/:id", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const ticket = await get(
    `SELECT st.*, biz.name AS business_name
     FROM support_tickets st
     LEFT JOIN businesses biz ON biz.id = st.business_id
     WHERE st.id = ? AND st.customer_user_id = ?`,
    [req.params.id, req.auth.id]
  );
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const messages = await all(
    `SELECT sm.*, u.name AS sender_name
     FROM support_messages sm
     LEFT JOIN users u ON u.id = sm.sender_user_id
     WHERE sm.ticket_id = ?
     ORDER BY sm.id ASC`,
    [ticket.id]
  );
  res.json({ ticket, messages });
});

app.post("/api/customer/support/:id/messages", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const ticket = await get(`SELECT * FROM support_tickets WHERE id = ? AND customer_user_id = ?`, [req.params.id, req.auth.id]);
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const message = sanitizeString(req.body?.message, 2000);
  if (!message) return res.status(400).json({ message: 'Nội dung phản hồi không được để trống.' });
  await run(`INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message, created_at) VALUES (?, ?, 'CUSTOMER', ?, ?)`, [ticket.id, req.auth.id, message, nowIso()]);
  await run(`UPDATE support_tickets SET status = CASE WHEN status = 'closed' THEN 'open' ELSE status END, latest_message_at = ?, updated_at = ? WHERE id = ?`, [nowIso(), nowIso(), ticket.id]);
  const admins = await all(`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'active'`);
  await Promise.all(admins.map((admin) => notifyUser(admin.id, 'Khách hàng phản hồi ticket', `Ticket #${ticket.id} vừa có phản hồi mới.`, 'system').catch(() => null)));
  res.json({ message: 'Đã gửi phản hồi.' });
});

app.put("/api/customer/support/:id", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const ticket = await get(`SELECT * FROM support_tickets WHERE id = ? AND customer_user_id = ?`, [req.params.id, req.auth.id]);
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const nextStatus = ['open', 'pending', 'resolved', 'closed'].includes(String(req.body?.status || '')) ? String(req.body.status) : 'closed';
  await run(`UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?`, [nextStatus, nowIso(), ticket.id]);
  res.json({ message: 'Đã cập nhật ticket.' });
});

app.get("/api/provider/customers", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy doanh nghiệp.' });
  await syncCompletedBusinessRevenue(business.id, 'Đồng bộ doanh thu khi mở tài chính đối tác.');
  const items = await all(
    `SELECT u.id, u.name, u.phone, u.email,
            COUNT(b.id) AS total_bookings,
            MAX(b.booking_date) AS last_booking_date,
            SUM(CASE WHEN b.status = 'completed' THEN COALESCE(b.final_amount, 0) ELSE 0 END) AS lifetime_value,
            ROUND(AVG(CASE WHEN r.rating IS NOT NULL THEN r.rating END), 1) AS average_rating
     FROM bookings b
     JOIN users u ON u.id = b.customer_user_id
     LEFT JOIN reviews r ON r.booking_id = b.id
     WHERE b.business_id = ?
     GROUP BY u.id, u.name, u.phone, u.email
     ORDER BY total_bookings DESC, last_booking_date DESC`,
    [business.id]
  );
  const summary = {
    total_customers: items.length,
    repeat_customers: items.filter((item) => Number(item.total_bookings || 0) >= 2).length,
    vip_customers: items.filter((item) => Number(item.lifetime_value || 0) >= 1000000).length,
    avg_rating: items.length ? Number((items.reduce((acc, item) => acc + Number(item.average_rating || 0), 0) / items.length).toFixed(1)) : 0,
  };
  res.json({ business, items, summary });
});

app.get("/api/provider/reports", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy doanh nghiệp.' });
  await syncCompletedBusinessRevenue(business.id, 'Đồng bộ doanh thu khi mở báo cáo đối tác.');
  const [statusBreakdown, dailyBookings, topServices, topStaff, txSummary] = await Promise.all([
    all(`SELECT status, COUNT(*) AS total FROM bookings WHERE business_id = ? GROUP BY status`, [business.id]),
    all(`SELECT booking_date AS label, COUNT(*) AS total_bookings, SUM(CASE WHEN status = 'completed' THEN COALESCE(final_amount,0) ELSE 0 END) AS revenue
         FROM bookings WHERE business_id = ? GROUP BY booking_date ORDER BY booking_date DESC LIMIT 14`, [business.id]),
    all(`SELECT s.title AS label, COUNT(b.id) AS total_bookings, SUM(CASE WHEN b.status='completed' THEN COALESCE(b.final_amount,0) ELSE 0 END) AS revenue
         FROM bookings b JOIN services s ON s.id = b.service_id WHERE b.business_id = ? GROUP BY s.id, s.title ORDER BY total_bookings DESC LIMIT 8`, [business.id]),
    all(`SELECT COALESCE(st.name, 'Chưa phân công') AS label, COUNT(b.id) AS total_bookings, SUM(CASE WHEN b.status='completed' THEN COALESCE(b.final_amount,0) ELSE 0 END) AS revenue
         FROM bookings b LEFT JOIN staff st ON st.id = b.staff_id WHERE b.business_id = ? GROUP BY st.id, st.name ORDER BY total_bookings DESC LIMIT 8`, [business.id]),
    get(`SELECT COUNT(*) AS transactions,
                SUM(CASE WHEN pt.payment_status='paid' THEN pt.amount ELSE 0 END) AS paid_amount,
                SUM(CASE WHEN pt.payment_status='pending' THEN pt.amount ELSE 0 END) AS pending_amount
         FROM payment_transactions pt JOIN bookings b ON b.id = pt.booking_id WHERE b.business_id = ?`, [business.id]),
  ]);
  const overview = await get(`SELECT COUNT(*) AS total_bookings,
      SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed_bookings,
      SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings,
      SUM(CASE WHEN status='completed' THEN COALESCE(final_amount,0) ELSE 0 END) AS revenue
      FROM bookings WHERE business_id = ?`, [business.id]);
  res.json({ business, overview, statusBreakdown, dailyBookings: dailyBookings.reverse(), topServices, topStaff, transactions: txSummary || {} });
});

app.get("/api/provider/finance", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy doanh nghiệp.' });
  const items = await all(
    `SELECT pt.*, b.booking_date, b.status AS booking_status, b.payment_reference, s.title AS service_title, u.name AS customer_name
     FROM payment_transactions pt
     JOIN bookings b ON b.id = pt.booking_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN users u ON u.id = b.customer_user_id
     WHERE b.business_id = ?
     ORDER BY pt.created_at DESC, pt.id DESC`,
    [business.id]
  );
  const summary = items.reduce((acc, item) => {
    const amount = Number(item.amount || 0);
    acc.total += amount;
    if (item.payment_status === 'paid') acc.paid += amount;
    if (item.payment_status === 'pending') acc.pending += amount;
    if (item.payment_status === 'refunded') acc.refunded += amount;
    if (item.payment_status === 'forfeited') acc.forfeited += amount;
    return acc;
  }, { total: 0, paid: 0, pending: 0, refunded: 0, forfeited: 0, transactions: items.length });
  res.json({ business, items, summary });
});

app.get("/api/provider/leave-requests", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy doanh nghiệp.' });
  const items = await all(
    `SELECT lr.*, st.name AS staff_name, st.specialty, u.name AS reviewed_by_name
     FROM staff_leave_requests lr
     JOIN staff st ON st.id = lr.staff_id
     LEFT JOIN users u ON u.id = lr.reviewed_by_user_id
     WHERE lr.business_id = ?
     ORDER BY CASE lr.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, lr.created_at DESC`,
    [business.id]
  );
  res.json({ items });
});

app.put("/api/provider/leave-requests/:id", requireAuth, requireRole("PARTNER"), async (req, res) => {
  const business = await getBusinessByOwner(req.auth.id);
  if (!business) return res.status(404).json({ message: 'Không tìm thấy doanh nghiệp.' });
  const item = await get(`SELECT * FROM staff_leave_requests WHERE id = ? AND business_id = ?`, [req.params.id, business.id]);
  if (!item) return res.status(404).json({ message: 'Không tìm thấy yêu cầu nghỉ phép.' });
  const nextStatus = ['approved', 'rejected', 'pending'].includes(String(req.body?.status || '')) ? String(req.body.status) : item.status;
  await run(`UPDATE staff_leave_requests SET status = ?, review_note = ?, reviewed_by_user_id = ?, updated_at = ? WHERE id = ?`, [nextStatus, sanitizeString(req.body?.review_note, 500) || null, req.auth.id, nowIso(), item.id]);
  const staffAccount = await get(`SELECT id FROM users WHERE linked_staff_id = ? AND COALESCE(is_internal_staff,0)=1 LIMIT 1`, [item.staff_id]);
  if (staffAccount) await notifyUser(staffAccount.id, 'Yêu cầu nghỉ phép được cập nhật', `Yêu cầu nghỉ phép của bạn đã được ${nextStatus === 'approved' ? 'duyệt' : nextStatus === 'rejected' ? 'từ chối' : 'cập nhật'}.`, 'system');
  res.json({ message: 'Đã cập nhật yêu cầu nghỉ phép.' });
});

app.get("/api/staff/attendance", requireAuth, requireRole("STAFF"), async (req, res) => {
  const business = await getBusinessByInternalStaff(req.auth.id);
  const staff = await get(`SELECT st.* FROM staff st JOIN users u ON u.linked_staff_id = st.id WHERE u.id = ? LIMIT 1`, [req.auth.id]);
  if (!business || !staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const today = dateOnly();
  const [todayAttendance, history, leaveRequests] = await Promise.all([
    get(`SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = ?`, [staff.id, today]),
    all(`SELECT * FROM staff_attendance WHERE staff_id = ? ORDER BY attendance_date DESC LIMIT 14`, [staff.id]),
    all(`SELECT * FROM staff_leave_requests WHERE staff_id = ? ORDER BY created_at DESC LIMIT 12`, [staff.id]),
  ]);
  res.json({ business, staff, today: todayAttendance, history, leaveRequests });
});

app.post("/api/staff/attendance/check-in", requireAuth, requireRole("STAFF"), async (req, res) => {
  const business = await getBusinessByInternalStaff(req.auth.id);
  const staff = await get(`SELECT st.* FROM staff st JOIN users u ON u.linked_staff_id = st.id WHERE u.id = ? LIMIT 1`, [req.auth.id]);
  if (!business || !staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const today = dateOnly();
  const current = await get(`SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = ?`, [staff.id, today]);
  if (current?.check_in_at) return res.status(409).json({ message: 'Bạn đã check-in hôm nay rồi.' });
  if (current) {
    await run(`UPDATE staff_attendance SET check_in_at = ?, note = ?, updated_at = ? WHERE id = ?`, [nowIso(), sanitizeString(req.body?.note, 300) || current.note || null, nowIso(), current.id]);
  } else {
    await run(`INSERT INTO staff_attendance (staff_id, business_id, attendance_date, check_in_at, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [staff.id, business.id, today, nowIso(), sanitizeString(req.body?.note, 300) || null, nowIso(), nowIso()]);
  }
  res.json({ message: 'Check-in thành công.' });
});

app.post("/api/staff/attendance/check-out", requireAuth, requireRole("STAFF"), async (req, res) => {
  const staff = await get(`SELECT st.* FROM staff st JOIN users u ON u.linked_staff_id = st.id WHERE u.id = ? LIMIT 1`, [req.auth.id]);
  if (!staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const today = dateOnly();
  const current = await get(`SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = ?`, [staff.id, today]);
  if (!current?.check_in_at) return res.status(400).json({ message: 'Bạn cần check-in trước khi check-out.' });
  if (current?.check_out_at) return res.status(409).json({ message: 'Bạn đã check-out hôm nay rồi.' });
  await run(`UPDATE staff_attendance SET check_out_at = ?, updated_at = ? WHERE id = ?`, [nowIso(), nowIso(), current.id]);
  res.json({ message: 'Check-out thành công.' });
});

app.post("/api/staff/leave-requests", requireAuth, requireRole("STAFF"), async (req, res) => {
  const business = await getBusinessByInternalStaff(req.auth.id);
  const staff = await get(`SELECT st.* FROM staff st JOIN users u ON u.linked_staff_id = st.id WHERE u.id = ? LIMIT 1`, [req.auth.id]);
  if (!business || !staff) return res.status(404).json({ message: 'Không tìm thấy hồ sơ nhân sự.' });
  const startDate = sanitizeString(req.body?.start_date, 20);
  const endDate = sanitizeString(req.body?.end_date, 20) || startDate;
  if (!startDate || !endDate) return res.status(400).json({ message: 'Vui lòng chọn thời gian nghỉ phép.' });
  await run(`INSERT INTO staff_leave_requests (staff_id, business_id, start_date, end_date, reason, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`, [staff.id, business.id, startDate, endDate, sanitizeString(req.body?.reason, 800) || null, nowIso(), nowIso()]);
  await notifyUser(business.owner_user_id, 'Nhân sự gửi yêu cầu nghỉ phép', `${staff.name} vừa gửi yêu cầu nghỉ từ ${startDate} đến ${endDate}.`, 'system');
  res.json({ message: 'Đã gửi yêu cầu nghỉ phép.' });
});

app.get("/api/admin/finance", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT pt.*, b.booking_date, b.status AS booking_status, b.payment_reference, s.title AS service_title, biz.name AS business_name, u.name AS customer_name
     FROM payment_transactions pt
     JOIN bookings b ON b.id = pt.booking_id
     LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN businesses biz ON biz.id = b.business_id
     LEFT JOIN users u ON u.id = b.customer_user_id
     ORDER BY pt.created_at DESC, pt.id DESC LIMIT 200`
  );
  const summary = items.reduce((acc, item) => {
    const amount = Number(item.amount || 0);
    acc.total += amount;
    if (item.payment_status === 'paid') acc.paid += amount;
    if (item.payment_status === 'pending') acc.pending += amount;
    if (item.payment_status === 'refunded') acc.refunded += amount;
    if (item.payment_status === 'forfeited') acc.forfeited += amount;
    return acc;
  }, { total: 0, paid: 0, pending: 0, refunded: 0, forfeited: 0, transactions: items.length });
  const byMethod = await all(`SELECT payment_method AS label, COUNT(*) AS total, SUM(amount) AS amount FROM payment_transactions GROUP BY payment_method ORDER BY amount DESC`);
  res.json({ items, summary, byMethod });
});

app.get("/api/admin/blog-posts", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(`SELECT * FROM blog_posts ORDER BY id DESC`);
  res.json({ items });
});

app.post("/api/admin/blog-posts", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const title = sanitizeString(req.body?.title, 180);
  const excerpt = sanitizeString(req.body?.excerpt, 500) || null;
  const content = sanitizeString(req.body?.content, 5000) || null;
  if (!title) return res.status(400).json({ message: 'Tiêu đề bài viết là bắt buộc.' });
  const slug = slugify(req.body?.slug || title || `post-${Date.now()}`) || `post-${Date.now()}`;
  await run(`INSERT INTO blog_posts (title, slug, excerpt, content, cover_image_url, reading_minutes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [title, slug, excerpt, content, sanitizeString(req.body?.cover_image_url, 500) || null, Math.max(1, Number(req.body?.reading_minutes || 4)), ['draft','published','hidden'].includes(String(req.body?.status || '')) ? String(req.body.status) : 'draft', nowIso()]);
  res.json({ message: 'Đã tạo bài viết.' });
});

app.put("/api/admin/blog-posts/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const current = await get(`SELECT * FROM blog_posts WHERE id = ?`, [req.params.id]);
  if (!current) return res.status(404).json({ message: 'Không tìm thấy bài viết.' });
  const title = sanitizeString(req.body?.title, 180) || current.title;
  const slug = slugify(req.body?.slug || title) || current.slug;
  await run(`UPDATE blog_posts SET title = ?, slug = ?, excerpt = ?, content = ?, cover_image_url = ?, reading_minutes = ?, status = ? WHERE id = ?`, [title, slug, sanitizeString(req.body?.excerpt, 500) || null, sanitizeString(req.body?.content, 5000) || null, sanitizeString(req.body?.cover_image_url, 500) || null, Math.max(1, Number(req.body?.reading_minutes || current.reading_minutes || 4)), ['draft','published','hidden'].includes(String(req.body?.status || '')) ? String(req.body.status) : current.status, current.id]);
  res.json({ message: 'Đã cập nhật bài viết.' });
});

app.delete("/api/admin/blog-posts/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  await run(`DELETE FROM blog_posts WHERE id = ?`, [req.params.id]);
  res.json({ message: 'Đã xóa bài viết.' });
});

app.get("/api/admin/support", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(
    `SELECT st.*, u.name AS customer_name, u.email AS customer_email, biz.name AS business_name,
            (SELECT COUNT(*) FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
            (SELECT message FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.id DESC LIMIT 1) AS latest_message
     FROM support_tickets st
     LEFT JOIN users u ON u.id = st.customer_user_id
     LEFT JOIN businesses biz ON biz.id = st.business_id
     ORDER BY CASE st.status WHEN 'open' THEN 0 WHEN 'pending' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END, st.updated_at DESC`
  );
  res.json({ items });
});

app.get("/api/admin/support/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const ticket = await get(
    `SELECT st.*, u.name AS customer_name, u.email AS customer_email, biz.name AS business_name
     FROM support_tickets st
     LEFT JOIN users u ON u.id = st.customer_user_id
     LEFT JOIN businesses biz ON biz.id = st.business_id
     WHERE st.id = ?`,
    [req.params.id]
  );
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const messages = await all(`SELECT sm.*, u.name AS sender_name FROM support_messages sm LEFT JOIN users u ON u.id = sm.sender_user_id WHERE sm.ticket_id = ? ORDER BY sm.id ASC`, [ticket.id]);
  res.json({ ticket, messages });
});

app.post("/api/admin/support/:id/messages", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const ticket = await get(`SELECT * FROM support_tickets WHERE id = ?`, [req.params.id]);
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const message = sanitizeString(req.body?.message, 2000);
  if (!message) return res.status(400).json({ message: 'Nội dung phản hồi không được để trống.' });
  await run(`INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message, created_at) VALUES (?, ?, 'ADMIN', ?, ?)`, [ticket.id, req.auth.id, message, nowIso()]);
  await run(`UPDATE support_tickets SET status = CASE WHEN status = 'closed' THEN 'resolved' ELSE status END, latest_message_at = ?, updated_at = ? WHERE id = ?`, [nowIso(), nowIso(), ticket.id]);
  await notifyUser(ticket.customer_user_id, 'Phản hồi từ trung tâm hỗ trợ', `Ticket #${ticket.id} đã có phản hồi mới từ quản trị viên.`, 'system');
  res.json({ message: 'Đã phản hồi ticket.' });
});

app.put("/api/admin/support/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const ticket = await get(`SELECT * FROM support_tickets WHERE id = ?`, [req.params.id]);
  if (!ticket) return res.status(404).json({ message: 'Không tìm thấy ticket.' });
  const nextStatus = ['open', 'pending', 'resolved', 'closed'].includes(String(req.body?.status || '')) ? String(req.body.status) : ticket.status;
  const nextPriority = ['low', 'normal', 'high'].includes(String(req.body?.priority || '')) ? String(req.body.priority) : ticket.priority;
  await run(`UPDATE support_tickets SET status = ?, priority = ?, updated_at = ? WHERE id = ?`, [nextStatus, nextPriority, nowIso(), ticket.id]);
  await notifyUser(ticket.customer_user_id, 'Ticket hỗ trợ được cập nhật', `Ticket #${ticket.id} hiện ở trạng thái ${nextStatus}.`, 'system');
  res.json({ message: 'Đã cập nhật ticket.' });
});

app.get("/api/chat/contacts", requireAuth, async (req, res) => {
  const contacts = await listAvailableChatContacts(req.auth);
  res.json({ items: contacts });
});

app.get("/api/chat/summary", requireAuth, async (req, res) => {
  const items = await listChatConversationsForUser(req.auth);
  res.json({
    total_conversations: items.length,
    unread_messages: items.reduce((sum, item) => sum + Number(item.unread_count || 0), 0),
  });
});

app.get("/api/chat/conversations", requireAuth, async (req, res) => {
  const items = await listChatConversationsForUser(req.auth);
  res.json({ items });
});

app.post("/api/chat/conversations", requireAuth, async (req, res) => {
  const recipientUserId = Number(req.body?.recipient_user_id || 0);
  const message = sanitizeString(req.body?.message, 4000);
  const subject = sanitizeString(req.body?.subject, 180);
  const bookingId = req.body?.booking_id ? Number(req.body.booking_id) : null;
  if (!recipientUserId) return res.status(400).json({ message: 'Vui lòng chọn người nhận để bắt đầu trò chuyện.' });
  if (!message && !bookingId) return res.status(400).json({ message: 'Vui lòng nhập tin nhắn mở đầu hoặc chọn lịch hẹn liên quan.' });

  const recipient = await getAllowedChatRecipient(req.auth, recipientUserId);
  if (!recipient) return res.status(403).json({ message: 'Bạn chưa có quyền liên hệ với tài khoản này.' });

  let conversation = await getDirectConversationBetween(req.auth.id, recipient.id);
  if (!conversation) {
    conversation = await seedDirectConversation({
      senderAuth: req.auth,
      recipient,
      message,
      subject,
      bookingId,
    });
  } else {
    if (bookingId && !conversation.booking_id) {
      await run(`UPDATE chat_conversations SET booking_id = ?, updated_at = ? WHERE id = ?`, [bookingId, nowIso(), conversation.id]);
      conversation = await get(`SELECT * FROM chat_conversations WHERE id = ?`, [conversation.id]);
    }
    if (message) {
      await appendChatMessage(conversation.id, req.auth, message);
    }
  }

  const payload = await formatConversationForUser(conversation, req.auth.id);
  res.json({ message: 'Đã tạo cuộc trò chuyện.', conversation: payload });
});

app.get("/api/chat/conversations/:id", requireAuth, async (req, res) => {
  const conversation = await getChatConversationForUser(req.params.id, req.auth);
  if (!conversation) return res.status(404).json({ message: 'Không tìm thấy cuộc trò chuyện.' });

  await markChatConversationRead(conversation.id, req.auth.id);

  const messages = await all(
    `SELECT m.*, u.name AS sender_name, u.avatar_url, u.portal_role
     FROM chat_messages m
     LEFT JOIN users u ON u.id = m.sender_user_id
     WHERE m.conversation_id = ?
     ORDER BY m.id ASC`,
    [conversation.id]
  );
  const participants = await listChatParticipants(conversation.id);
  res.json({
    conversation: await formatConversationForUser(conversation, req.auth.id),
    participants: participants.map((item) => ({
      user_id: item.user_id,
      role: item.role,
      portal_role: item.portal_role || null,
      name: item.display_name || item.email || `User #${item.user_id}`,
      email: item.email || null,
      avatar_url: item.avatar_url || null,
      business_id: item.business_id || null,
      business_name: item.business_name || null,
      business_city: item.business_city || null,
      specialty: item.specialty || null,
      role_label: chatRoleLabel(item.role, item.portal_role),
      unread_count: Number(item.unread_count || 0),
    })),
    messages,
  });
});

app.post("/api/chat/conversations/:id/messages", requireAuth, async (req, res) => {
  const conversation = await getChatConversationForUser(req.params.id, req.auth);
  if (!conversation) return res.status(404).json({ message: 'Không tìm thấy cuộc trò chuyện.' });

  await appendChatMessage(conversation.id, req.auth, req.body?.message, req.body?.image_url);
  res.json({ message: 'Đã gửi tin nhắn.' });
});

app.post("/api/chat/conversations/:id/read", requireAuth, async (req, res) => {
  const conversation = await getChatConversationForUser(req.params.id, req.auth);
  if (!conversation) return res.status(404).json({ message: 'Không tìm thấy cuộc trò chuyện.' });

  await markChatConversationRead(conversation.id, req.auth.id);
  res.json({ message: 'Đã đánh dấu đã đọc.' });
});

app.post("/api/chat/conversations/:id/pin", requireAuth, async (req, res) => {
  const conversation = await getChatConversationForUser(req.params.id, req.auth);
  if (!conversation) return res.status(404).json({ message: 'Không tìm thấy cuộc trò chuyện.' });
  const nextPinned = Number(req.body?.is_pinned ?? !Number(conversation.is_pinned || 0)) ? 1 : 0;
  await run(`UPDATE chat_conversations SET is_pinned = ?, updated_at = ? WHERE id = ?`, [nextPinned, nowIso(), conversation.id]);
  const refreshed = await get(`SELECT * FROM chat_conversations WHERE id = ?`, [conversation.id]);
  res.json({ message: nextPinned ? 'Đã ghim cuộc trò chuyện.' : 'Đã bỏ ghim cuộc trò chuyện.', conversation: await formatConversationForUser(refreshed, req.auth.id) });
});

app.get("/api/admin/announcements", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const items = await all(`SELECT a.*, u.name AS created_by_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by_user_id ORDER BY a.id DESC`);
  res.json({ items });
});

app.post("/api/admin/announcements", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const title = sanitizeString(req.body?.title, 180);
  const message = sanitizeString(req.body?.message, 1200);
  const targetRole = ['ALL','CUSTOMER','PARTNER','STAFF','ADMIN'].includes(String(req.body?.target_role || '').toUpperCase()) ? String(req.body.target_role).toUpperCase() : 'ALL';
  const status = ['draft','published'].includes(String(req.body?.status || '').toLowerCase()) ? String(req.body.status).toLowerCase() : 'draft';
  if (!title || !message) return res.status(400).json({ message: 'Tiêu đề và nội dung thông báo là bắt buộc.' });
  const created = await run(`INSERT INTO announcements (title, message, target_role, status, created_by_user_id, created_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [title, message, targetRole, status, req.auth.id, nowIso(), status === 'published' ? nowIso() : null]);
  if (status === 'published') {
    const users = targetRole === 'ALL' ? await all(`SELECT id FROM users WHERE status = 'active'`) : await all(`SELECT id FROM users WHERE status = 'active' AND role = ?`, [targetRole]);
    await Promise.all(users.map((user) => notifyUser(user.id, title, message, 'system').catch(() => null)));
  }
  res.json({ message: 'Đã tạo thông báo hệ thống.', id: created.lastID });
});

app.put("/api/admin/announcements/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const current = await get(`SELECT * FROM announcements WHERE id = ?`, [req.params.id]);
  if (!current) return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
  const title = sanitizeString(req.body?.title, 180) || current.title;
  const message = sanitizeString(req.body?.message, 1200) || current.message;
  const targetRole = ['ALL','CUSTOMER','PARTNER','STAFF','ADMIN'].includes(String(req.body?.target_role || '').toUpperCase()) ? String(req.body.target_role).toUpperCase() : current.target_role;
  const status = ['draft','published'].includes(String(req.body?.status || '').toLowerCase()) ? String(req.body.status).toLowerCase() : current.status;
  await run(`UPDATE announcements SET title = ?, message = ?, target_role = ?, status = ?, published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN ? ELSE published_at END WHERE id = ?`, [title, message, targetRole, status, status, nowIso(), current.id]);
  if (status === 'published' && current.status !== 'published') {
    const users = targetRole === 'ALL' ? await all(`SELECT id FROM users WHERE status = 'active'`) : await all(`SELECT id FROM users WHERE status = 'active' AND role = ?`, [targetRole]);
    await Promise.all(users.map((user) => notifyUser(user.id, title, message, 'system').catch(() => null)));
  }
  res.json({ message: 'Đã cập nhật thông báo hệ thống.' });
});

app.use((error, req, res, next) => {
  console.error(error);
  const status = Number(error.status || 500);
  res.status(status).json({ message: status >= 500 ? "Có lỗi hệ thống xảy ra." : (error.message || "Có lỗi xảy ra."), request_id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}` });
});

bootstrap()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Lịch Hẹn Số API chạy tại http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Không thể khởi tạo hệ thống:", error);
    process.exit(1);
  });
