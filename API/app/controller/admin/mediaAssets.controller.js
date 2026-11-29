const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const jwt = require('jsonwebtoken');
const { db, access_token_key } = require('../../config/utill/helper');
const authConfig = require('../../config/auth.config');

const JWT_SECRET = process.env.JWT_SECRET || access_token_key || 'AURA_ERP_SECRET_TOKEN_2026';

// Physical root: c:\AuraSupply\assets
const ASSETS_ROOT = path.resolve(__dirname, '../../../../assets');
// Config persisted safely inside API/app/config (not publicly served)
const CONFIG_FILE = path.resolve(__dirname, '../../config/mediaAssetsConfig.json');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.bmp', '.avif']);
const DOCUMENT_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.rtf', '.ppt', '.pptx', '.zip', '.rar',
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'
]);

const PROTECTED_FOLDERS = new Set([
  'logos',
  'products',
  'categories',
  'banners',
  'avatars',
  'equipment',
  'files',
  'files/contracts',
  'files/documents',
  'uploads'
]);

const DEFAULT_CONFIG = {
  ownerOnlyCrop: true,
  autoOpenCropOnUpload: false,
  defaultImageQuality: 0.92,
  maxUploadSizeMB: 25,
  sectionMappings: {
    logo: 'logos',
    product: 'products',
    category: 'categories',
    banner: 'banners',
    wallpaper: 'banners',
    avatar: 'avatars',
    equipment: 'equipment',
    file: 'files',
    contract: 'files/contracts',
    document: 'files/documents'
  },
  folders: {
    logos: {
      key: 'logos',
      label: 'Logos (ឡូហ្គោ)',
      description: 'Company, branch/biller, receipt, and brand logos only.',
      allowedTypes: 'image',
      width: 400,
      height: 160,
      aspectRatio: 'free',
      autoResize: false,
      maxSizeMB: 10,
      system: true
    },
    products: {
      key: 'products',
      label: 'Products (រូបភាពទំនិញ)',
      description: 'Product cover photos and product gallery images only.',
      allowedTypes: 'image',
      width: 800,
      height: 800,
      aspectRatio: '1:1',
      autoResize: false,
      maxSizeMB: 10,
      system: true
    },
    categories: {
      key: 'categories',
      label: 'Categories & Brands (ប្រភេទទំនិញ)',
      description: 'Category icons, thumbnails, and brand badges.',
      allowedTypes: 'image',
      width: 500,
      height: 500,
      aspectRatio: '1:1',
      autoResize: false,
      maxSizeMB: 8,
      system: true
    },
    banners: {
      key: 'banners',
      label: 'Banners & Wallpapers (បដា និងផ្ទាំងខាងក្រោយ)',
      description: 'Website hero sliders, promotional banners, and theme wallpapers.',
      allowedTypes: 'image',
      width: 1600,
      height: 600,
      aspectRatio: '16:9',
      autoResize: false,
      maxSizeMB: 15,
      system: true
    },
    avatars: {
      key: 'avatars',
      label: 'Avatars & Profiles (រូបភាពគណនី)',
      description: 'User, staff, team member, and customer profile photos.',
      allowedTypes: 'image',
      width: 400,
      height: 400,
      aspectRatio: '1:1',
      autoResize: false,
      maxSizeMB: 8,
      system: true
    },
    equipment: {
      key: 'equipment',
      label: 'Fixed Assets & Equipment (ទ្រព្យសកម្ម)',
      description: 'Registered capital equipment and maintenance inspection photos.',
      allowedTypes: 'image',
      width: 1000,
      height: 750,
      aspectRatio: '4:3',
      autoResize: false,
      maxSizeMB: 12,
      system: true
    },
    files: {
      key: 'files',
      label: 'General Files (ឯកសារទូទៅ)',
      description: 'General uploaded attachments and reference files.',
      allowedTypes: 'all',
      width: 0,
      height: 0,
      aspectRatio: 'free',
      autoResize: false,
      maxSizeMB: 25,
      system: true
    },
    'files/contracts': {
      key: 'files/contracts',
      label: 'Contracts & Agreements (កិច្ចសន្យា)',
      description: 'Signed contracts, supplier/customer agreements, and legal PDFs.',
      allowedTypes: 'document',
      width: 0,
      height: 0,
      aspectRatio: 'free',
      autoResize: false,
      maxSizeMB: 25,
      system: true
    },
    'files/documents': {
      key: 'files/documents',
      label: 'Documentary & Vouchers (ឯកសារយោង)',
      description: 'Documentary records, invoices, customs clearances, and supporting slips.',
      allowedTypes: 'document',
      width: 0,
      height: 0,
      aspectRatio: 'free',
      autoResize: false,
      maxSizeMB: 25,
      system: true
    },
    uploads: {
      key: 'uploads',
      label: 'Legacy Uploads (ឯកសារចាស់ៗ)',
      description: 'Legacy system uploads and default placeholder images.',
      allowedTypes: 'all',
      width: 0,
      height: 0,
      aspectRatio: 'free',
      autoResize: false,
      maxSizeMB: 15,
      system: true
    }
  }
};

/**
 * Generates a valid, clean 120x120 light-gray PNG buffer with zero external dependencies
 */
function createPlaceholderPngBuffer(width = 120, height = 120) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function makeChunk(typeStr, dataBuf) {
    const typeBuf = Buffer.from(typeStr, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(dataBuf.length, 0);
    const crcInput = Buffer.concat([typeBuf, dataBuf]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Draw subtle soft slate card with inner frame
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    raw[rowOffset] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const px = rowOffset + 1 + x * 3;
      const isBorder = x < 3 || x >= width - 3 || y < 3 || y >= height - 3;
      const isCenterIcon =
        (x >= 42 && x <= 78 && (y === 44 || y === 76)) ||
        (y >= 44 && y <= 76 && (x === 42 || x === 78)) ||
        (x >= 46 && x <= 74 && y === 68 - Math.abs(x - 58));
      if (isBorder) {
        raw[px] = 203; raw[px + 1] = 213; raw[px + 2] = 225; // #cbd5e1
      } else if (isCenterIcon) {
        raw[px] = 148; raw[px + 1] = 163; raw[px + 2] = 184; // #94a3b8
      } else {
        raw[px] = 241; raw[px + 1] = 245; raw[px + 2] = 249; // #f1f5f9
      }
    }
  }

  const idatData = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idatData),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

/**
 * Sanitize relative subfolder path inside c:\AuraSupply\assets
 */
function sanitizeSubfolderPath(rawFolder) {
  if (!rawFolder || typeof rawFolder !== 'string') return null;
  const normalized = rawFolder.replace(/\\/g, '/').trim().replace(/^\/+|\/+$/g, '');
  if (!normalized) return null;

  const segments = normalized.split('/');
  if (segments.length > 3) return null;

  const cleanSegments = [];
  for (const seg of segments) {
    const s = seg.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    if (!s || s === '.' || s === '..') return null;
    cleanSegments.push(s);
  }

  const relPath = cleanSegments.join('/');
  const absPath = path.resolve(ASSETS_ROOT, relPath);
  const rootWithSep = ASSETS_ROOT.endsWith(path.sep) ? ASSETS_ROOT : ASSETS_ROOT + path.sep;
  if (!absPath.startsWith(rootWithSep)) return null;

  return relPath;
}

/**
 * Load & merge configuration with physical folders inside c:\AuraSupply\assets
 */
function loadConfig() {
  let saved = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (err) {
    console.warn('[MediaAssets] Could not parse mediaAssetsConfig.json, using defaults:', err.message);
  }

  const mergedFolders = {};
  for (const [k, defVal] of Object.entries(DEFAULT_CONFIG.folders)) {
    mergedFolders[k] = {
      ...defVal,
      ...(saved.folders?.[k] || {}),
      key: k,
      system: true
    };
  }

  if (saved.folders && typeof saved.folders === 'object') {
    for (const [k, customVal] of Object.entries(saved.folders)) {
      const cleanKey = sanitizeSubfolderPath(k);
      if (cleanKey && !mergedFolders[cleanKey]) {
        mergedFolders[cleanKey] = {
          key: cleanKey,
          label: customVal.label || cleanKey,
          description: customVal.description || 'Custom asset subfolder created by Owner.',
          allowedTypes: customVal.allowedTypes || 'image',
          width: Number(customVal.width) || 0,
          height: Number(customVal.height) || 0,
          aspectRatio: customVal.aspectRatio || 'free',
          autoResize: Boolean(customVal.autoResize),
          maxSizeMB: Number(customVal.maxSizeMB) || 15,
          system: false
        };
      }
    }
  }

  const config = {
    ownerOnlyCrop: saved.ownerOnlyCrop !== undefined ? Boolean(saved.ownerOnlyCrop) : DEFAULT_CONFIG.ownerOnlyCrop,
    autoOpenCropOnUpload: saved.autoOpenCropOnUpload !== undefined ? Boolean(saved.autoOpenCropOnUpload) : DEFAULT_CONFIG.autoOpenCropOnUpload,
    defaultImageQuality: Number(saved.defaultImageQuality) || DEFAULT_CONFIG.defaultImageQuality,
    maxUploadSizeMB: Number(saved.maxUploadSizeMB) || DEFAULT_CONFIG.maxUploadSizeMB,
    sectionMappings: {
      ...DEFAULT_CONFIG.sectionMappings,
      ...(saved.sectionMappings || {})
    },
    folders: mergedFolders
  };

  return config;
}

function saveConfig(config) {
  const dir = path.dirname(CONFIG_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
}

/**
 * Bootstrap physical directories inside c:\AuraSupply\assets and default placeholder PNG
 */
function ensureAssetsStructure() {
  try {
    if (!fs.existsSync(ASSETS_ROOT)) {
      fs.mkdirSync(ASSETS_ROOT, { recursive: true });
    }
    const config = loadConfig();
    for (const folderKey of Object.keys(config.folders)) {
      const cleanRel = sanitizeSubfolderPath(folderKey);
      if (cleanRel) {
        const dirPath = path.resolve(ASSETS_ROOT, cleanRel);
        if (!fs.existsSync(dirPath)) {
          fs.mkdirSync(dirPath, { recursive: true });
        }
      }
    }

    // Create default placeholder no_image.png if missing
    const noImagePath = path.resolve(ASSETS_ROOT, 'uploads/no_image.png');
    if (!fs.existsSync(noImagePath)) {
      const pngBuf = createPlaceholderPngBuffer(120, 120);
      fs.writeFileSync(noImagePath, pngBuf);
    }

    // Discover any physical directories in c:\AuraSupply\assets (1-2 levels deep) not yet in config
    let discoveredNew = false;
    const scanDir = (baseDir, prefix = '', depth = 0) => {
      if (depth > 1 || !fs.existsSync(baseDir)) return;
      const entries = fs.readdirSync(baseDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        const cleanRel = sanitizeSubfolderPath(rel);
        if (!cleanRel) continue;
        if (!config.folders[cleanRel]) {
          config.folders[cleanRel] = {
            key: cleanRel,
            label: entry.name.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            description: `Subfolder assets/${cleanRel}`,
            allowedTypes: cleanRel.startsWith('files') ? 'document' : 'image',
            width: 0,
            height: 0,
            aspectRatio: 'free',
            autoResize: false,
            maxSizeMB: 15,
            system: PROTECTED_FOLDERS.has(cleanRel)
          };
          discoveredNew = true;
        }
        scanDir(path.join(baseDir, entry.name), cleanRel, depth + 1);
      }
    };
    scanDir(ASSETS_ROOT);

    if (!fs.existsSync(CONFIG_FILE) || discoveredNew) {
      saveConfig(config);
    }
    return config;
  } catch (err) {
    console.error('[MediaAssets] Bootstrap error:', err);
    return loadConfig();
  }
}

// Run bootstrap immediately on server load
ensureAssetsStructure();

/**
 * Extract authenticated user and verify whether user is Owner
 */
async function resolveRequestActor(req) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies) {
      const adminCookie = authConfig?.session?.adminCookieName || 'aura_admin_session';
      token = req.cookies[adminCookie] || req.cookies.token || null;
    }

    if (!token) {
      return { authenticated: false, isOwner: false, user: null };
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (_) {
      return { authenticated: false, isOwner: false, user: null };
    }

    const userId = decoded?.data?.profile?.id || decoded?.id || decoded?.user_id || decoded?.data?.id;
    let user = decoded?.data?.profile || decoded?.user || decoded;

    if (userId) {
      try {
        const [rows] = await db.query(
          `SELECT u.id, u.username, u.group_id, g.name AS role, g.name AS group_name, g.level
           FROM aura_users u
           LEFT JOIN aura_groups g ON u.group_id = g.id
           WHERE u.id = ? AND u.deleted_at IS NULL
           LIMIT 1`,
          [userId]
        );
        if (rows && rows.length > 0) {
          user = rows[0];
        }
      } catch (_) {
        // Fallback to JWT payload if DB query fails transiently
      }
    }

    const roleName = String(user?.role || user?.group_name || '').toLowerCase();
    const username = String(user?.username || '').toLowerCase();
    const groupId = Number(user?.group_id || 0);
    const level = Number(user?.level || 0);

    const isOwner = Boolean(
      groupId === 1 ||
      level === 1 ||
      roleName === 'owner' ||
      username === 'owner' ||
      username === 'admin' ||
      Number(user?.id) === 1
    );

    return {
      authenticated: true,
      isOwner,
      user
    };
  } catch (_) {
    return { authenticated: false, isOwner: false, user: null };
  }
}

/**
 * Compute file count & total bytes for a subfolder (non-recursive direct files)
 */
function getFolderStats(relFolder) {
  const absDir = path.resolve(ASSETS_ROOT, relFolder);
  if (!fs.existsSync(absDir)) return { fileCount: 0, totalBytes: 0 };
  let fileCount = 0;
  let totalBytes = 0;
  try {
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      fileCount += 1;
      try {
        const st = fs.statSync(path.join(absDir, entry.name));
        totalBytes += st.size;
      } catch (_) {}
    }
  } catch (_) {}
  return { fileCount, totalBytes };
}

/**
 * Zero-dependency RFC 2046 multipart/form-data binary parser
 */
function parseMultipartRequest(req, maxBytes = 50 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      return reject(new Error('Missing multipart boundary'));
    }
    const boundaryStr = match[1] || match[2];
    const boundary = Buffer.from(`--${boundaryStr}`);
    const headerSep = Buffer.from('\r\n\r\n');

    const chunks = [];
    let totalLen = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalLen += chunk.length;
      if (totalLen > maxBytes) {
        aborted = true;
        return reject(new Error(`Uploaded payload exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`));
      }
      chunks.push(chunk);
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        const buffer = Buffer.concat(chunks);
        const fields = {};
        const files = [];

        let pos = buffer.indexOf(boundary);
        while (pos !== -1) {
          const partStart = pos + boundary.length;
          if (buffer[partStart] === 45 && buffer[partStart + 1] === 45) {
            break; // '--' closing boundary
          }
          const contentStart = (buffer[partStart] === 13 && buffer[partStart + 1] === 10)
            ? partStart + 2
            : partStart;

          const nextBoundary = buffer.indexOf(boundary, contentStart);
          if (nextBoundary === -1) break;

          const headerEnd = buffer.indexOf(headerSep, contentStart);
          if (headerEnd !== -1 && headerEnd < nextBoundary) {
            const rawHeaders = buffer.slice(contentStart, headerEnd).toString('utf8');
            let bodyEnd = nextBoundary;
            if (buffer[bodyEnd - 2] === 13 && buffer[bodyEnd - 1] === 10) {
              bodyEnd -= 2;
            }
            const partBody = buffer.slice(headerEnd + 4, bodyEnd);

            const nameMatch = rawHeaders.match(/name="([^"]+)"/i);
            const filenameMatch = rawHeaders.match(/filename="([^"]*)"/i);
            const mimeMatch = rawHeaders.match(/Content-Type:\s*([^\r\n;]+)/i);

            const fieldName = nameMatch ? nameMatch[1] : 'file';
            if (filenameMatch && filenameMatch[1]) {
              files.push({
                fieldName,
                originalName: path.basename(filenameMatch[1]),
                mimeType: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
                buffer: partBody,
                size: partBody.length
              });
            } else {
              fields[fieldName] = partBody.toString('utf8');
            }
          }
          pos = nextBoundary;
        }

        resolve({ fields, files });
      } catch (err) {
        reject(err);
      }
    });
  });
}

/**
 * Sanitize uploaded file basename and build clean unique filename
 */
function buildCleanFilename(rawOriginalName, fallbackExt = '.png', keepExact = false) {
  const parsed = path.parse(path.basename(rawOriginalName || `asset${fallbackExt}`));
  let ext = (parsed.ext || fallbackExt).toLowerCase();
  if (!ext.startsWith('.')) ext = `.${ext}`;

  const cleanBase = (parsed.name || 'asset')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'asset';

  if (keepExact) {
    return `${cleanBase}${ext}`;
  }
  const stamp = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  return `${cleanBase}_${stamp}${ext}`;
}

function isAllowedExtension(ext, allowedTypes = 'image') {
  const lower = String(ext || '').toLowerCase();
  if (allowedTypes === 'image') {
    return IMAGE_EXTENSIONS.has(lower);
  }
  if (allowedTypes === 'document' || allowedTypes === 'all') {
    return DOCUMENT_EXTENSIONS.has(lower) || IMAGE_EXTENSIONS.has(lower);
  }
  return IMAGE_EXTENSIONS.has(lower);
}

function mimeToExt(mime = '') {
  const m = mime.toLowerCase();
  if (m.includes('png')) return '.png';
  if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
  if (m.includes('webp')) return '.webp';
  if (m.includes('gif')) return '.gif';
  if (m.includes('svg')) return '.svg';
  if (m.includes('icon') || m.includes('ico')) return '.ico';
  if (m.includes('pdf')) return '.pdf';
  return '.png';
}

/**
 * GET /api/admin/media-assets/config
 */
exports.getMediaConfig = async (req, res) => {
  try {
    const config = ensureAssetsStructure();
    const actor = await resolveRequestActor(req);

    const foldersList = Object.values(config.folders).map((f) => {
      const stats = getFolderStats(f.key);
      return {
        ...f,
        ...stats,
        publicPrefix: `/assets/${f.key}`
      };
    });

    res.json({
      status: true,
      success: true,
      isOwner: actor.isOwner,
      canCrop: actor.isOwner || !config.ownerOnlyCrop,
      assetsRoot: 'assets',
      config,
      folders: foldersList
    });
  } catch (err) {
    console.error('[MediaAssets.getMediaConfig]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * PUT /api/admin/media-assets/config (Owner Only)
 */
exports.updateMediaConfig = async (req, res) => {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.isOwner) {
      return res.status(403).json({
        status: false,
        code: 'OWNER_ONLY',
        message: 'មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិកែប្រែការកំណត់ទំហំរូបភាព និងហ្វូលឌ័រ assets។ (Owner permission required)'
      });
    }

    const current = ensureAssetsStructure();
    const body = req.body || {};

    if (body.ownerOnlyCrop !== undefined) current.ownerOnlyCrop = Boolean(body.ownerOnlyCrop);
    if (body.autoOpenCropOnUpload !== undefined) current.autoOpenCropOnUpload = Boolean(body.autoOpenCropOnUpload);
    if (body.defaultImageQuality !== undefined) {
      current.defaultImageQuality = Math.min(1, Math.max(0.3, Number(body.defaultImageQuality) || 0.92));
    }
    if (body.maxUploadSizeMB !== undefined) {
      current.maxUploadSizeMB = Math.min(100, Math.max(1, Number(body.maxUploadSizeMB) || 25));
    }

    if (body.sectionMappings && typeof body.sectionMappings === 'object') {
      for (const [sec, targetFolder] of Object.entries(body.sectionMappings)) {
        const cleanFolder = sanitizeSubfolderPath(targetFolder);
        if (cleanFolder) {
          current.sectionMappings[sec] = cleanFolder;
          const absDir = path.resolve(ASSETS_ROOT, cleanFolder);
          if (!fs.existsSync(absDir)) fs.mkdirSync(absDir, { recursive: true });
        }
      }
    }

    if (body.folders && typeof body.folders === 'object') {
      for (const [folderKey, cfg] of Object.entries(body.folders)) {
        const cleanKey = sanitizeSubfolderPath(folderKey);
        if (!cleanKey || !current.folders[cleanKey]) continue;
        current.folders[cleanKey] = {
          ...current.folders[cleanKey],
          label: cfg.label !== undefined ? String(cfg.label).trim() || current.folders[cleanKey].label : current.folders[cleanKey].label,
          description: cfg.description !== undefined ? String(cfg.description) : current.folders[cleanKey].description,
          allowedTypes: ['image', 'document', 'all'].includes(cfg.allowedTypes) ? cfg.allowedTypes : current.folders[cleanKey].allowedTypes,
          width: Math.max(0, parseInt(cfg.width, 10) || 0),
          height: Math.max(0, parseInt(cfg.height, 10) || 0),
          aspectRatio: cfg.aspectRatio || current.folders[cleanKey].aspectRatio || 'free',
          autoResize: cfg.autoResize !== undefined ? Boolean(cfg.autoResize) : current.folders[cleanKey].autoResize,
          maxSizeMB: Math.min(100, Math.max(1, Number(cfg.maxSizeMB) || current.folders[cleanKey].maxSizeMB || 15))
        };
      }
    }

    saveConfig(current);
    res.json({
      status: true,
      success: true,
      message: 'រក្សាទុកការកំណត់ផ្នែករូបភាព និងហ្វូលឌ័រ assets បានជោគជ័យ!',
      config: current
    });
  } catch (err) {
    console.error('[MediaAssets.updateMediaConfig]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * POST /api/admin/media-assets/folders (Owner Only)
 */
exports.createSubfolder = async (req, res) => {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.isOwner) {
      return res.status(403).json({
        status: false,
        code: 'OWNER_ONLY',
        message: 'មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិបង្កើតសាប់ហ្វូលឌ័រថ្មីនៅក្នុង assets។ (Owner permission required)'
      });
    }

    const { parentFolder = '', folderName = '', label = '', description = '', allowedTypes = 'image', width = 0, height = 0, aspectRatio = 'free', autoResize = false, maxSizeMB = 15 } = req.body || {};

    const combined = parentFolder ? `${parentFolder}/${folderName}` : folderName;
    const cleanRel = sanitizeSubfolderPath(combined);
    if (!cleanRel) {
      return res.status(400).json({
        status: false,
        message: 'ឈ្មោះសាប់ហ្វូលឌ័រមិនត្រឹមត្រូវទេ (ប្រើអក្សរឡាតាំង លេខ ឬសញ្ញា _ - ប៉ុណ្ណោះ)។'
      });
    }

    const config = ensureAssetsStructure();
    const absDir = path.resolve(ASSETS_ROOT, cleanRel);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
    }

    config.folders[cleanRel] = {
      key: cleanRel,
      label: String(label || folderName || cleanRel).trim(),
      description: String(description || `Custom subfolder assets/${cleanRel}`),
      allowedTypes: ['image', 'document', 'all'].includes(allowedTypes) ? allowedTypes : 'image',
      width: Math.max(0, parseInt(width, 10) || 0),
      height: Math.max(0, parseInt(height, 10) || 0),
      aspectRatio: aspectRatio || 'free',
      autoResize: Boolean(autoResize),
      maxSizeMB: Math.min(100, Math.max(1, Number(maxSizeMB) || 15)),
      system: PROTECTED_FOLDERS.has(cleanRel)
    };

    saveConfig(config);

    res.status(201).json({
      status: true,
      success: true,
      message: `បានបង្កើតសាប់ហ្វូលឌ័រ assets/${cleanRel} ដោយជោគជ័យ!`,
      folder: {
        ...config.folders[cleanRel],
        fileCount: 0,
        totalBytes: 0,
        publicPrefix: `/assets/${cleanRel}`
      },
      config
    });
  } catch (err) {
    console.error('[MediaAssets.createSubfolder]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * DELETE /api/admin/media-assets/folders (Owner Only)
 */
exports.deleteSubfolder = async (req, res) => {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.isOwner) {
      return res.status(403).json({
        status: false,
        code: 'OWNER_ONLY',
        message: 'មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិលុបសាប់ហ្វូលឌ័រ។'
      });
    }

    const rawFolder = req.query.folder || req.body?.folder;
    const cleanRel = sanitizeSubfolderPath(rawFolder);
    if (!cleanRel) {
      return res.status(400).json({ status: false, message: 'Invalid folder path' });
    }
    if (PROTECTED_FOLDERS.has(cleanRel)) {
      return res.status(400).json({
        status: false,
        message: `ហ្វូលឌ័រគោលរបស់ប្រព័ន្ធ (assets/${cleanRel}) មិនអាចលុបបានទេ។`
      });
    }

    const absDir = path.resolve(ASSETS_ROOT, cleanRel);
    if (fs.existsSync(absDir)) {
      const entries = fs.readdirSync(absDir);
      if (entries.length > 0 && req.query.force !== 'true' && !req.body?.force) {
        return res.status(400).json({
          status: false,
          message: `សាប់ហ្វូលឌ័រ assets/${cleanRel} មានឯកសារចំនួន ${entries.length} នៅខាងក្នុង។ សូមលុបឯកសារជាមុនសិន។`
        });
      }
      fs.rmSync(absDir, { recursive: true, force: true });
    }

    const config = loadConfig();
    delete config.folders[cleanRel];
    // Reset any section mappings pointing to deleted folder back to default
    for (const [sec, mapped] of Object.entries(config.sectionMappings)) {
      if (mapped === cleanRel) {
        config.sectionMappings[sec] = DEFAULT_CONFIG.sectionMappings[sec] || 'files';
      }
    }
    saveConfig(config);

    res.json({
      status: true,
      success: true,
      message: `បានលុបសាប់ហ្វូលឌ័រ assets/${cleanRel} រួចរាល់។`,
      config
    });
  } catch (err) {
    console.error('[MediaAssets.deleteSubfolder]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * GET /api/admin/media-assets/files?folder=logos
 */
exports.listFiles = async (req, res) => {
  try {
    const config = ensureAssetsStructure();
    const rawFolder = req.query.folder || 'products';
    const search = String(req.query.search || '').trim().toLowerCase();

    const targetFolders = rawFolder === 'all'
      ? Object.keys(config.folders)
      : [sanitizeSubfolderPath(rawFolder)].filter(Boolean);

    if (targetFolders.length === 0) {
      return res.status(400).json({ status: false, message: 'Invalid folder parameter' });
    }

    const items = [];
    for (const relFolder of targetFolders) {
      const absDir = path.resolve(ASSETS_ROOT, relFolder);
      if (!fs.existsSync(absDir)) continue;
      const entries = fs.readdirSync(absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        if (search && !entry.name.toLowerCase().includes(search)) continue;

        const fullPath = path.join(absDir, entry.name);
        let stat;
        try {
          stat = fs.statSync(fullPath);
        } catch (_) {
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        items.push({
          name: entry.name,
          folder: relFolder,
          url: `/assets/${relFolder}/${entry.name}`,
          size: stat.size,
          ext,
          isImage: IMAGE_EXTENSIONS.has(ext),
          modifiedAt: stat.mtime.toISOString()
        });
      }
    }

    items.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));

    res.json({
      status: true,
      success: true,
      folder: rawFolder,
      total: items.length,
      data: items
    });
  } catch (err) {
    console.error('[MediaAssets.listFiles]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * POST /api/admin/media-assets/upload
 * Supports BOTH multipart/form-data (binary files from computer browse) AND JSON base64 dataUrl (cropped image)
 */
exports.uploadAsset = async (req, res) => {
  try {
    const config = ensureAssetsStructure();
    const contentType = req.headers['content-type'] || '';

    let rawFolder = '';
    let section = '';
    let filePayloads = [];

    if (contentType.includes('multipart/form-data')) {
      const maxBytes = (config.maxUploadSizeMB || 25) * 1024 * 1024;
      const parsed = await parseMultipartRequest(req, maxBytes);
      rawFolder = parsed.fields.folder || '';
      section = parsed.fields.section || '';
      filePayloads = parsed.files.map((f) => ({
        originalName: f.originalName,
        mimeType: f.mimeType,
        buffer: f.buffer
      }));
    } else {
      // JSON body (e.g., cropped canvas dataUrl)
      const body = req.body || {};
      rawFolder = body.folder || '';
      section = body.section || '';

      const items = Array.isArray(body.files)
        ? body.files
        : body.dataUrl
        ? [{ originalName: body.filename || 'image.png', dataUrl: body.dataUrl }]
        : [];

      for (const item of items) {
        if (!item.dataUrl || typeof item.dataUrl !== 'string') continue;
        const match = item.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) continue;
        const mimeType = match[1];
        const buf = Buffer.from(match[2], 'base64');
        const ext = path.extname(item.originalName || '') || mimeToExt(mimeType);
        const baseName = item.originalName
          ? (path.extname(item.originalName) ? item.originalName : `${item.originalName}${ext}`)
          : `asset${ext}`;
        filePayloads.push({
          originalName: baseName,
          mimeType,
          buffer: buf
        });
      }
    }

    if (filePayloads.length === 0) {
      return res.status(400).json({
        status: false,
        message: 'មិនមានឯកសារត្រូវបានជ្រើសរើសសម្រាប់បញ្ចូលទេ។ (No file selected for upload)'
      });
    }

    // Resolve target subfolder: explicit folder OR mapped section folder OR fallback
    let resolvedFolder = sanitizeSubfolderPath(rawFolder);
    if (!resolvedFolder && section && config.sectionMappings[section]) {
      resolvedFolder = sanitizeSubfolderPath(config.sectionMappings[section]);
    }
    if (!resolvedFolder) {
      resolvedFolder = 'products';
    }

    const folderCfg = config.folders[resolvedFolder] || {
      key: resolvedFolder,
      allowedTypes: resolvedFolder.startsWith('files') ? 'document' : 'image',
      maxSizeMB: config.maxUploadSizeMB || 25
    };

    const absDir = path.resolve(ASSETS_ROOT, resolvedFolder);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
    }

    const maxBytesPerFile = (Number(folderCfg.maxSizeMB) || config.maxUploadSizeMB || 25) * 1024 * 1024;
    const savedResults = [];

    for (const f of filePayloads) {
      const ext = (path.extname(f.originalName) || mimeToExt(f.mimeType)).toLowerCase();
      if (!isAllowedExtension(ext, folderCfg.allowedTypes)) {
        return res.status(400).json({
          status: false,
          message: `ប្រភេទឯកសារ "${ext}" មិនត្រូវបានអនុញ្ញាតនៅក្នុងហ្វូលឌ័រ assets/${resolvedFolder} ទេ។`
        });
      }
      if (f.buffer.length > maxBytesPerFile) {
        return res.status(400).json({
          status: false,
          message: `ទំហំឯកសារធំជាងកម្រិតកំណត់ (${folderCfg.maxSizeMB || 25}MB) សម្រាប់ហ្វូលឌ័រ assets/${resolvedFolder}។`
        });
      }

      const finalName = buildCleanFilename(f.originalName, ext, false);
      const destPath = path.join(absDir, finalName);
      fs.writeFileSync(destPath, f.buffer);

      savedResults.push({
        filename: finalName,
        originalName: f.originalName,
        folder: resolvedFolder,
        url: `/assets/${resolvedFolder}/${finalName}`,
        size: f.buffer.length,
        ext,
        isImage: IMAGE_EXTENSIONS.has(ext)
      });
    }

    res.status(201).json({
      status: true,
      success: true,
      message: `បានរក្សាទុកក្នុង assets/${resolvedFolder} ដោយជោគជ័យ!`,
      data: savedResults[0],
      files: savedResults
    });
  } catch (err) {
    console.error('[MediaAssets.uploadAsset]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * POST /api/admin/media-assets/crop (Owner Crop Permission Enforced)
 */
exports.cropAsset = async (req, res) => {
  try {
    const config = ensureAssetsStructure();
    const actor = await resolveRequestActor(req);

    if (config.ownerOnlyCrop && !actor.isOwner) {
      return res.status(403).json({
        status: false,
        code: 'OWNER_ONLY',
        message: 'មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិកាត់តម្រឹមទំហំរូបភាព (Crop/Resize)។'
      });
    }

    const { folder = 'products', section = '', targetFilename = '', saveMode = 'copy', dataUrl = '' } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string') {
      return res.status(400).json({ status: false, message: 'Missing cropped image dataUrl' });
    }

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ status: false, message: 'Invalid base64 image dataUrl' });
    }

    const mimeType = match[1];
    const buf = Buffer.from(match[2], 'base64');
    const ext = mimeToExt(mimeType);
    if (!IMAGE_EXTENSIONS.has(ext)) {
      return res.status(400).json({ status: false, message: 'Cropped output must be a valid image format' });
    }

    let resolvedFolder = sanitizeSubfolderPath(folder);
    if (!resolvedFolder && section && config.sectionMappings[section]) {
      resolvedFolder = sanitizeSubfolderPath(config.sectionMappings[section]);
    }
    if (!resolvedFolder) resolvedFolder = 'products';

    const absDir = path.resolve(ASSETS_ROOT, resolvedFolder);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
    }

    let finalName;
    if (saveMode === 'overwrite' && targetFilename) {
      const safeBase = path.basename(targetFilename);
      const currentExt = path.extname(safeBase).toLowerCase();
      // Keep exact filename if extension matches so existing DB references update automatically
      if (currentExt && IMAGE_EXTENSIONS.has(currentExt)) {
        finalName = safeBase;
      } else {
        finalName = buildCleanFilename(safeBase, ext, true);
      }
    } else {
      finalName = buildCleanFilename(targetFilename || `cropped${ext}`, ext, false);
    }

    const destPath = path.join(absDir, finalName);
    const rootWithSep = absDir.endsWith(path.sep) ? absDir : absDir + path.sep;
    if (!destPath.startsWith(rootWithSep)) {
      return res.status(400).json({ status: false, message: 'Invalid target filename' });
    }

    fs.writeFileSync(destPath, buf);

    const publicUrl = `/assets/${resolvedFolder}/${finalName}`;
    res.json({
      status: true,
      success: true,
      message: `បានកាត់តម្រឹមរូបភាព និងរក្សាទុកក្នុង assets/${resolvedFolder}/${finalName} រួចរាល់!`,
      data: {
        filename: finalName,
        folder: resolvedFolder,
        url: publicUrl,
        previewUrl: `${publicUrl}?v=${Date.now()}`,
        size: buf.length,
        isImage: true
      }
    });
  } catch (err) {
    console.error('[MediaAssets.cropAsset]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

/**
 * DELETE /api/admin/media-assets/files (Owner Only)
 */
exports.deleteAssetFile = async (req, res) => {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.isOwner) {
      return res.status(403).json({
        status: false,
        code: 'OWNER_ONLY',
        message: 'មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិលុបឯកសារចេញពី assets។'
      });
    }

    const rawFolder = req.query.folder || req.body?.folder;
    const rawName = req.query.filename || req.body?.filename;

    const cleanRel = sanitizeSubfolderPath(rawFolder);
    if (!cleanRel || !rawName) {
      return res.status(400).json({ status: false, message: 'folder and filename are required' });
    }

    const safeFile = path.basename(rawName);
    if (safeFile === 'no_image.png' && cleanRel === 'uploads') {
      return res.status(400).json({ status: false, message: 'Default placeholder no_image.png cannot be deleted' });
    }

    const absDir = path.resolve(ASSETS_ROOT, cleanRel);
    const targetPath = path.resolve(absDir, safeFile);
    const dirWithSep = absDir.endsWith(path.sep) ? absDir : absDir + path.sep;
    if (!targetPath.startsWith(dirWithSep)) {
      return res.status(400).json({ status: false, message: 'Invalid file path' });
    }

    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }

    res.json({
      status: true,
      success: true,
      message: `បានលុបឯកសារ ${safeFile} ចេញពី assets/${cleanRel} រួចរាល់។`
    });
  } catch (err) {
    console.error('[MediaAssets.deleteAssetFile]', err);
    res.status(500).json({ status: false, message: err.message });
  }
};

exports.ensureAssetsStructure = ensureAssetsStructure;
exports.ASSETS_ROOT = ASSETS_ROOT;
