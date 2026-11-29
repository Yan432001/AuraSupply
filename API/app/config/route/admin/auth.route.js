const { 
  profile, 
  register, 
  login, 
  logout,
  activity,
  getSessionPolicy,
  updateSessionPolicy,
  listSessions,
  revokeSessionById,
  logoutOtherSessions,
  token_key_login 
} = require("../../../controller/admin/auth.controller");
const adminAuthCtrl = require("../../../controller/admin/adminAuth.controller");
const { verifyAdminSession } = require("../../../middleware/auth.middleware");

module.exports = (app) => {
  // 1. Admin Login endpoints
  app.post("/api/admin/auth/login", login);
  app.post("/api/admin/login", login);

  // 2. Admin Logout endpoints
  app.post("/api/admin/auth/logout", logout);
  app.post("/api/admin/logout", logout);

  // 3. Admin Profile & Session endpoints
  app.get("/api/admin/auth/session", verifyAdminSession, profile);
  app.get("/api/admin/auth/profile", verifyAdminSession, profile);
  app.post("/api/admin/auth/profile", verifyAdminSession, adminAuthCtrl.updateProfile);
  app.put("/api/admin/auth/profile", verifyAdminSession, adminAuthCtrl.updateProfile);
  app.get("/api/admin/profile", verifyAdminSession, profile);
  app.post("/api/admin/profile", verifyAdminSession, adminAuthCtrl.updateProfile);
  app.put("/api/admin/profile", verifyAdminSession, adminAuthCtrl.updateProfile);
  app.post("/api/admin/auth/change-password", verifyAdminSession, adminAuthCtrl.changePassword);
  app.put("/api/admin/auth/change-password", verifyAdminSession, adminAuthCtrl.changePassword);

  // 4. Admin Session Refresh, Heartbeat Activity, Inactivity Policy & Session Management
  app.post("/api/admin/auth/refresh", adminAuthCtrl.refreshToken);
  app.post("/api/admin/auth/activity", verifyAdminSession, activity);

  // Public read-only session inactivity policy (so login pages show current auto-logout policy)
  app.get("/api/auth/session-policy", getSessionPolicy);
  app.get("/api/admin/auth/session-policy", verifyAdminSession, getSessionPolicy);
  app.put("/api/admin/auth/session-policy", verifyAdminSession, updateSessionPolicy);

  // Active Sessions Listing & Remote Logout Session controls
  app.get("/api/admin/auth/sessions", verifyAdminSession, listSessions);
  app.delete("/api/admin/auth/sessions/:id", verifyAdminSession, revokeSessionById);
  app.post("/api/admin/auth/sessions/logout-others", verifyAdminSession, logoutOtherSessions);
};
