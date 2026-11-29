const crypto = require('crypto');
const authConfig = require('../config/auth.config');
const { db } = require('../config/utill/helper');

/**
 * In-memory fast activity cache:
 * Map of tokenHash -> { userId, area, lastActivity: number, lastDbPersistAt: number, expiresAt: number, remember?: boolean }
 */
const activityCache = new Map();

const DB_PERSIST_THROTTLE_MS = 30 * 1000;
const POLICY_CACHE_TTL_MS = 15 * 1000;

let cachedPolicy = null;
let cachedPolicyAt = 0;

function getDefaultPolicy() {
  const defaultTimeoutMinutes = 1440; // 24 hours
  return normalizePolicy({
    autoLogoutEnabled: false,
    timeoutMinutes: defaultTimeoutMinutes,
    warningSeconds: 60
  });
}

function normalizePolicy(raw = {}) {
  const autoLogoutEnabled = raw.autoLogoutEnabled === undefined
    ? false
    : Boolean(Number(raw.autoLogoutEnabled));

  let timeoutMinutes = Number(raw.timeoutMinutes);
  if (!Number.isFinite(timeoutMinutes) || timeoutMinutes < 1) {
    timeoutMinutes = Math.max(1, Math.round((Number(authConfig.session.inactivityTimeout) || 1200) / 60));
  }
  timeoutMinutes = Math.min(1440, Math.max(1, Math.round(timeoutMinutes)));

  let warningSeconds = Number(raw.warningSeconds);
  if (!Number.isFinite(warningSeconds) || warningSeconds < 10) {
    warningSeconds = 60;
  }
  warningSeconds = Math.min(300, Math.max(10, Math.round(warningSeconds)));

  const timeoutSeconds = timeoutMinutes * 60;
  const effectiveWarningSeconds = Math.min(warningSeconds, Math.max(10, Math.floor(timeoutSeconds / 2)));

  return {
    autoLogoutEnabled,
    timeoutMinutes,
    timeoutSeconds,
    warningSeconds,
    effectiveWarningSeconds
  };
}

/**
 * Load live configurable session inactivity policy from aura_settings (cached 15s)
 */
async function getSessionPolicy(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedPolicy && now - cachedPolicyAt < POLICY_CACHE_TTL_MS) {
    return cachedPolicy;
  }

  try {
    const [rows] = await db.query(`
      SELECT session_auto_logout_enabled, session_timeout_minutes, session_warning_seconds
      FROM aura_settings
      LIMIT 1
    `);

    if (rows && rows.length > 0) {
      const row = rows[0];
      cachedPolicy = normalizePolicy({
        autoLogoutEnabled: row.session_auto_logout_enabled !== null && row.session_auto_logout_enabled !== undefined
          ? Number(row.session_auto_logout_enabled) === 1
          : false,
        timeoutMinutes: row.session_timeout_minutes ?? 1440,
        warningSeconds: row.session_warning_seconds ?? 60
      });
      cachedPolicyAt = now;
      return cachedPolicy;
    }
  } catch (err) {
    // Gracefully fall back if columns/table aren't bootstrapped yet
    if (!cachedPolicy) {
      cachedPolicy = getDefaultPolicy();
    }
  }

  if (!cachedPolicy) {
    cachedPolicy = getDefaultPolicy();
    cachedPolicyAt = now;
  }
  return cachedPolicy;
}

/**
 * Update session inactivity policy in aura_settings and invalidate cache immediately
 */
async function updateSessionPolicy({ autoLogoutEnabled, timeoutMinutes, warningSeconds }) {
  const current = await getSessionPolicy(true);
  const next = normalizePolicy({
    autoLogoutEnabled: autoLogoutEnabled !== undefined ? Boolean(autoLogoutEnabled) : current.autoLogoutEnabled,
    timeoutMinutes: timeoutMinutes !== undefined ? Number(timeoutMinutes) : current.timeoutMinutes,
    warningSeconds: warningSeconds !== undefined ? Number(warningSeconds) : current.warningSeconds
  });

  await db.query(`
    UPDATE aura_settings
    SET session_auto_logout_enabled = ?,
        session_timeout_minutes = ?,
        session_warning_seconds = ?
  `, [
    next.autoLogoutEnabled ? 1 : 0,
    next.timeoutMinutes,
    next.warningSeconds
  ]);

  cachedPolicy = next;
  cachedPolicyAt = Date.now();
  return next;
}

function invalidatePolicyCache() {
  cachedPolicy = null;
  cachedPolicyAt = 0;
}

// Helper to hash token for fast lookups
function hashToken(plainToken) {
  if (!plainToken) return '';
  return crypto.createHash('sha256').update(plainToken).digest('hex');
}

function persistLastSeenThrottled(tokenHash, session, force = false) {
  const now = Date.now();
  if (!force && session && session.lastDbPersistAt && now - session.lastDbPersistAt < DB_PERSIST_THROTTLE_MS) {
    return;
  }
  if (session) {
    session.lastDbPersistAt = now;
  }
  db.query(`
    UPDATE aura_user_sessions
    SET last_seen_at = NOW()
    WHERE session_token = ? AND revoked_at IS NULL
  `, [tokenHash]).catch(() => {});
}

/**
 * Register or update active session in memory and DB
 */
async function registerSession({ userId, token, area = 'admin', remember = false, ipAddress = '', userAgent = '' }) {
  const tokenHash = hashToken(token);
  const now = Date.now();
  const maxAgeSeconds = remember ? authConfig.session.rememberExpiration : authConfig.session.sessExpiration;
  const expiresAt = new Date(now + maxAgeSeconds * 1000);
  const normalizedIp = String(ipAddress || '').slice(0, 64);
  const normalizedUa = String(userAgent || '').slice(0, 500);

  // Store in memory activity tracker
  activityCache.set(tokenHash, {
    userId,
    area,
    lastActivity: now,
    lastDbPersistAt: now,
    expiresAt: expiresAt.getTime(),
    remember
  });

  // Persist session to database (aura_user_sessions)
  try {
    await db.query(`
      INSERT INTO aura_user_sessions (
        user_id, area, session_token, ip_address, user_agent, expires_at, created_at, last_seen_at, revoked_at, logout_reason
      ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW(), NULL, NULL)
      ON DUPLICATE KEY UPDATE
        area = VALUES(area),
        ip_address = VALUES(ip_address),
        user_agent = VALUES(user_agent),
        expires_at = VALUES(expires_at),
        last_seen_at = NOW(),
        revoked_at = NULL,
        logout_reason = NULL
    `, [userId, area, tokenHash, normalizedIp, normalizedUa, expiresAt]);
  } catch (err) {
    console.warn('[SessionService] Warning persisting session to aura_user_sessions:', err.message);
  }
}

/**
 * Validate inactivity timeout & revocation status for an active session
 * @returns {{ valid: boolean, reason?: string, idleSeconds?: number, remainingSeconds?: number, timeoutSeconds?: number, policy?: object }}
 */
async function validateInactivity(token, options = {}) {
  if (!token) {
    return { valid: false, reason: 'NO_TOKEN', message: 'No session token provided.' };
  }

  const { skipTouch = false } = options;
  const tokenHash = hashToken(token);
  const now = Date.now();
  const policy = await getSessionPolicy();
  const timeoutMs = policy.timeoutSeconds * 1000;
  const session = activityCache.get(tokenHash);

  if (session) {
    if (session.expiresAt && now > session.expiresAt) {
      activityCache.delete(tokenHash);
      await revokeSession(token, 'expired');
      return {
        valid: false,
        reason: 'EXPIRED',
        timeoutSeconds: policy.timeoutSeconds,
        policy,
        message: 'Session token has expired. Please log in again.'
      };
    }

    const idleMs = Math.max(0, now - session.lastActivity);
    const idleSeconds = Math.floor(idleMs / 1000);

    if (policy.autoLogoutEnabled && idleMs > timeoutMs) {
      activityCache.delete(tokenHash);
      await revokeSession(token, 'inactivity');
      return {
        valid: false,
        reason: 'INACTIVITY_TIMEOUT',
        idleSeconds,
        remainingSeconds: 0,
        timeoutSeconds: policy.timeoutSeconds,
        policy,
        message: 'Session has expired due to inactivity. Please log in again.'
      };
    }

    if (!skipTouch) {
      session.lastActivity = now;
      persistLastSeenThrottled(tokenHash, session);
    }

    const remainingSeconds = policy.autoLogoutEnabled
      ? Math.max(0, policy.timeoutSeconds - (skipTouch ? idleSeconds : 0))
      : null;

    return {
      valid: true,
      idleSeconds,
      remainingSeconds,
      timeoutSeconds: policy.timeoutSeconds,
      policy
    };
  }

  // Not in memory cache -> Check aura_user_sessions table
  try {
    const [rows] = await db.query(`
      SELECT id, user_id, area, expires_at, revoked_at, logout_reason, last_seen_at
      FROM aura_user_sessions
      WHERE session_token = ?
      LIMIT 1
    `, [tokenHash]);

    if (!rows || rows.length === 0) {
      // Legacy / pre-migration token not present in DB table -> treat as valid JWT unless expired
      return {
        valid: true,
        idleSeconds: 0,
        remainingSeconds: policy.autoLogoutEnabled ? policy.timeoutSeconds : null,
        timeoutSeconds: policy.timeoutSeconds,
        policy
      };
    }

    const dbSession = rows[0];
    if (dbSession.revoked_at) {
      const reason = dbSession.logout_reason === 'inactivity'
        ? 'INACTIVITY_TIMEOUT'
        : dbSession.logout_reason === 'expired'
          ? 'EXPIRED'
          : 'REVOKED';
      const message = reason === 'INACTIVITY_TIMEOUT'
        ? 'Session has expired due to inactivity. Please log in again.'
        : reason === 'EXPIRED'
          ? 'Session token has expired. Please log in again.'
          : 'This session has been logged out or revoked. Please log in again.';
      return { valid: false, reason, timeoutSeconds: policy.timeoutSeconds, policy, message };
    }

    if (dbSession.expires_at && new Date(dbSession.expires_at).getTime() < now) {
      await revokeSession(token, 'expired');
      return {
        valid: false,
        reason: 'EXPIRED',
        timeoutSeconds: policy.timeoutSeconds,
        policy,
        message: 'Session token has expired. Please log in again.'
      };
    }

    const lastSeenTime = dbSession.last_seen_at ? new Date(dbSession.last_seen_at).getTime() : now;
    const idleMs = Math.max(0, now - lastSeenTime);
    const idleSeconds = Math.floor(idleMs / 1000);

    if (policy.autoLogoutEnabled && idleMs > timeoutMs) {
      await revokeSession(token, 'inactivity');
      return {
        valid: false,
        reason: 'INACTIVITY_TIMEOUT',
        idleSeconds,
        remainingSeconds: 0,
        timeoutSeconds: policy.timeoutSeconds,
        policy,
        message: 'Session has expired due to inactivity. Please log in again.'
      };
    }

    // Rehydrate into memory cache
    const cacheEntry = {
      userId: dbSession.user_id,
      area: dbSession.area || 'admin',
      lastActivity: skipTouch ? lastSeenTime : now,
      lastDbPersistAt: skipTouch ? lastSeenTime : now,
      expiresAt: dbSession.expires_at ? new Date(dbSession.expires_at).getTime() : now + authConfig.session.sessExpiration * 1000
    };
    activityCache.set(tokenHash, cacheEntry);

    if (!skipTouch) {
      persistLastSeenThrottled(tokenHash, cacheEntry, true);
    }

    return {
      valid: true,
      idleSeconds,
      remainingSeconds: policy.autoLogoutEnabled
        ? Math.max(0, policy.timeoutSeconds - (skipTouch ? idleSeconds : 0))
        : null,
      timeoutSeconds: policy.timeoutSeconds,
      policy
    };
  } catch (err) {
    console.warn('[SessionService] Inactivity check error:', err.message);
    return {
      valid: true,
      idleSeconds: 0,
      remainingSeconds: policy.autoLogoutEnabled ? policy.timeoutSeconds : null,
      timeoutSeconds: policy.timeoutSeconds,
      policy
    };
  }
}

/**
 * Touch activity to keep session alive during user interaction
 */
function touchActivity(token) {
  if (!token) return;
  const tokenHash = hashToken(token);
  const now = Date.now();
  const session = activityCache.get(tokenHash);
  if (session) {
    session.lastActivity = now;
    persistLastSeenThrottled(tokenHash, session);
  } else {
    persistLastSeenThrottled(tokenHash, null, true);
  }
}

/**
 * Revoke session completely (on logout, inactivity timeout, or admin revoke)
 */
async function revokeSession(token, reason = 'manual') {
  if (!token) return;
  const tokenHash = hashToken(token);
  activityCache.delete(tokenHash);

  const safeReason = String(reason || 'manual').slice(0, 64);

  try {
    await db.query(`
      UPDATE aura_user_sessions
      SET revoked_at = COALESCE(revoked_at, NOW()),
          logout_reason = COALESCE(logout_reason, ?)
      WHERE session_token = ?
    `, [safeReason, tokenHash]);
  } catch (err) {
    console.warn('[SessionService] Revoke DB session warning:', err.message);
  }
}

/**
 * List active sessions (mine or all for Owner/Admin) and auto-expire timed-out DB rows
 */
async function listActiveSessions({ userId, isAdmin = false, scope = 'mine', currentToken = null }) {
  const policy = await getSessionPolicy();
  const currentHash = currentToken ? hashToken(currentToken) : null;
  const showAll = Boolean(isAdmin && scope === 'all');
  const now = Date.now();
  const timeoutMs = policy.timeoutSeconds * 1000;

  const params = [];
  let whereSql = 's.revoked_at IS NULL AND s.expires_at > NOW()';
  if (!showAll) {
    whereSql += ' AND s.user_id = ?';
    params.push(userId);
  }

  const [rows] = await db.query(`
    SELECT
      s.id,
      s.user_id,
      s.area,
      s.session_token,
      s.ip_address,
      s.user_agent,
      s.created_at,
      s.last_seen_at,
      s.expires_at,
      u.username,
      u.email,
      u.first_name,
      u.last_name,
      g.name AS role_name
    FROM aura_user_sessions s
    LEFT JOIN aura_users u ON u.id = s.user_id
    LEFT JOIN aura_groups g ON g.id = u.group_id
    WHERE ${whereSql}
    ORDER BY s.last_seen_at DESC
    LIMIT 200
  `, params);

  const staleIds = [];
  const activeSessions = [];

  for (const row of rows || []) {
    const cached = activityCache.get(row.session_token);
    const dbLastSeen = row.last_seen_at ? new Date(row.last_seen_at).getTime() : now;
    const effectiveLastSeen = cached ? Math.max(dbLastSeen, cached.lastActivity) : dbLastSeen;
    const idleMs = Math.max(0, now - effectiveLastSeen);
    const idleSeconds = Math.floor(idleMs / 1000);

    // If session already exceeded inactivity window, mark it revoked as inactivity
    if (policy.autoLogoutEnabled && idleMs > timeoutMs && row.session_token !== currentHash) {
      staleIds.push(row.id);
      activityCache.delete(row.session_token);
      continue;
    }

    const fullName = `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.username || `User #${row.user_id}`;
    const remainingSeconds = policy.autoLogoutEnabled
      ? Math.max(0, policy.timeoutSeconds - idleSeconds)
      : null;

    activeSessions.push({
      id: row.id,
      user_id: row.user_id,
      username: row.username || '',
      full_name: fullName,
      email: row.email || '',
      role: row.role_name || 'staff',
      area: row.area || 'admin',
      ip_address: row.ip_address || '127.0.0.1',
      user_agent: row.user_agent || 'Unknown',
      created_at: row.created_at,
      last_seen_at: new Date(effectiveLastSeen).toISOString(),
      expires_at: row.expires_at,
      idle_seconds: idleSeconds,
      remaining_seconds: remainingSeconds,
      is_current: Boolean(currentHash && row.session_token === currentHash),
      status: idleSeconds <= 120 ? 'active' : 'idle'
    });
  }

  if (staleIds.length > 0) {
    db.query(`
      UPDATE aura_user_sessions
      SET revoked_at = NOW(), logout_reason = COALESCE(logout_reason, 'inactivity')
      WHERE id IN (${staleIds.map(() => '?').join(',')}) AND revoked_at IS NULL
    `, staleIds).catch(() => {});
  }

  return { sessions: activeSessions, policy };
}

/**
 * Revoke a specific session by DB ID (self or Owner/Admin)
 */
async function revokeSessionById(sessionId, { requesterId, isAdmin = false, reason = null }) {
  const numericId = Number(sessionId);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    return { success: false, status: 400, message: 'Invalid session ID' };
  }

  const [rows] = await db.query(`
    SELECT id, user_id, session_token, revoked_at
    FROM aura_user_sessions
    WHERE id = ?
    LIMIT 1
  `, [numericId]);

  if (!rows || rows.length === 0) {
    return { success: false, status: 404, message: 'Session not found' };
  }

  const row = rows[0];
  const isOwnerOfSession = Number(row.user_id) === Number(requesterId);
  if (!isOwnerOfSession && !isAdmin) {
    return { success: false, status: 403, message: 'Forbidden: You cannot revoke another user\'s session.' };
  }

  const effectiveReason = String(
    reason || (isOwnerOfSession ? 'revoked_by_user' : 'revoked_by_admin')
  ).slice(0, 64);

  // Immediately evict from in-memory activity cache
  activityCache.delete(row.session_token);

  await db.query(`
    UPDATE aura_user_sessions
    SET revoked_at = COALESCE(revoked_at, NOW()),
        logout_reason = COALESCE(logout_reason, ?)
    WHERE id = ?
  `, [effectiveReason, numericId]);

  return {
    success: true,
    status: 200,
    revokedSessionId: numericId,
    revokedTokenHash: row.session_token,
    reason: effectiveReason
  };
}

/**
 * Logout all other active sessions for a user (keep current session)
 */
async function revokeOtherSessions(userId, currentToken, reason = 'revoked_by_user') {
  const currentHash = currentToken ? hashToken(currentToken) : '';
  const safeReason = String(reason || 'revoked_by_user').slice(0, 64);

  const [rows] = await db.query(`
    SELECT id, session_token
    FROM aura_user_sessions
    WHERE user_id = ?
      AND revoked_at IS NULL
      AND session_token != ?
  `, [userId, currentHash]);

  for (const row of rows || []) {
    activityCache.delete(row.session_token);
  }

  const [result] = await db.query(`
    UPDATE aura_user_sessions
    SET revoked_at = NOW(),
        logout_reason = COALESCE(logout_reason, ?)
    WHERE user_id = ?
      AND revoked_at IS NULL
      AND session_token != ?
  `, [safeReason, userId, currentHash]);

  return { revokedCount: result?.affectedRows || 0 };
}

/**
 * Set HttpOnly, Secure, SameSite Cookie on Express Response (Requirement 6)
 */
function setSessionCookie(res, area, token, remember = false) {
  const isProd = authConfig.session.cookieSecure;
  const cookieName = area === 'admin'
    ? authConfig.session.adminCookieName
    : authConfig.session.webCookieName;

  const maxAge = (remember
    ? authConfig.session.rememberExpiration
    : authConfig.session.sessExpiration) * 1000;

  const cookieOptions = {
    httpOnly: authConfig.session.cookieHttpOnly,
    secure: isProd,
    sameSite: authConfig.session.cookieSameSite,
    path: authConfig.session.cookiePath,
    maxAge
  };

  if (authConfig.session.cookieDomain) {
    cookieOptions.domain = authConfig.session.cookieDomain;
  }

  res.cookie(cookieName, token, cookieOptions);
}

/**
 * Clear Session Cookie on Express Response
 */
function clearSessionCookie(res, area) {
  const cookieName = area === 'admin'
    ? authConfig.session.adminCookieName
    : authConfig.session.webCookieName;

  const cookieOptions = {
    httpOnly: authConfig.session.cookieHttpOnly,
    secure: authConfig.session.cookieSecure,
    sameSite: authConfig.session.cookieSameSite,
    path: authConfig.session.cookiePath
  };

  if (authConfig.session.cookieDomain) {
    cookieOptions.domain = authConfig.session.cookieDomain;
  }

  res.clearCookie(cookieName, cookieOptions);
}

/**
 * For test automation: simulate idle timeout in BOTH memory cache & DB
 */
async function expireSessionForTesting(token) {
  if (!token) return;
  const tokenHash = hashToken(token);
  const policy = await getSessionPolicy();
  const offsetSeconds = (policy.timeoutSeconds || 1200) + 120;
  const session = activityCache.get(tokenHash);
  if (session) {
    session.lastActivity = Date.now() - offsetSeconds * 1000;
  }
  try {
    await db.query(`
      UPDATE aura_user_sessions
      SET last_seen_at = DATE_SUB(NOW(), INTERVAL ? SECOND)
      WHERE session_token = ?
    `, [offsetSeconds, tokenHash]);
  } catch (_) {}
}

module.exports = {
  getSessionPolicy,
  updateSessionPolicy,
  invalidatePolicyCache,
  registerSession,
  validateInactivity,
  touchActivity,
  revokeSession,
  listActiveSessions,
  revokeSessionById,
  revokeOtherSessions,
  setSessionCookie,
  clearSessionCookie,
  hashToken,
  expireSessionForTesting
};
