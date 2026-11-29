import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Switch,
  InputNumber,
  Button,
  Table,
  Tag,
  Space,
  Typography,
  Popconfirm,
  Segmented,
  Alert,
  Row,
  Col,
  Tooltip,
  message
} from 'antd';
import {
  SafetyCertificateOutlined,
  FieldTimeOutlined,
  LogoutOutlined,
  ReloadOutlined,
  DesktopOutlined,
  MobileOutlined,
  LaptopOutlined,
  SaveOutlined,
  DisconnectOutlined,
  UserOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminTheme } from '../../hooks/useAdminTheme';

const { Text } = Typography;

const TIMEOUT_PRESETS = [1, 5, 10, 15, 20, 30, 60, 120];
const WARNING_PRESETS = [15, 30, 60, 120];

function parseUserAgent(ua = '') {
  const s = String(ua || '');
  const lower = s.toLowerCase();

  let browser = 'Browser';
  if (lower.includes('edg/')) browser = 'Microsoft Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Google Chrome';
  else if (lower.includes('firefox/')) browser = 'Mozilla Firefox';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('node') || lower.includes('axios') || lower.includes('curl')) browser = 'API Client';

  let os = 'Unknown OS';
  let deviceType = 'desktop';
  if (lower.includes('iphone') || lower.includes('ipad')) {
    os = lower.includes('ipad') ? 'iPadOS' : 'iOS';
    deviceType = 'mobile';
  } else if (lower.includes('android')) {
    os = 'Android';
    deviceType = 'mobile';
  } else if (lower.includes('windows')) {
    os = 'Windows';
  } else if (lower.includes('mac os') || lower.includes('macintosh')) {
    os = 'macOS';
  } else if (lower.includes('linux')) {
    os = 'Linux';
  }

  return { browser, os, deviceType };
}

function formatDurationShort(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function SessionManagementPanel({ showPolicyEditor = true }) {
  const adminTheme = useAdminTheme();
  const { isOwner, isAdmin, sessionPolicy, refreshSessionPolicy, logoutAdmin } = useAuth();
  const canConfigurePolicy = Boolean(showPolicyEditor && (isOwner || isAdmin));
  const canViewAllUsers = Boolean(isOwner || isAdmin);

  const [policyDraft, setPolicyDraft] = useState(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [scope, setScope] = useState('mine');
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const autoLogoutEnabled = policyDraft?.autoLogoutEnabled ?? (sessionPolicy?.autoLogoutEnabled !== false);
  const timeoutMinutes = policyDraft?.timeoutMinutes ?? (Number(sessionPolicy?.timeoutMinutes) || 20);
  const warningSeconds = policyDraft?.warningSeconds ?? (Number(sessionPolicy?.warningSeconds) || 60);

  const setAutoLogoutEnabled = (val) =>
    setPolicyDraft((prev) => ({
      autoLogoutEnabled: Boolean(val),
      timeoutMinutes: prev?.timeoutMinutes ?? (Number(sessionPolicy?.timeoutMinutes) || 20),
      warningSeconds: prev?.warningSeconds ?? (Number(sessionPolicy?.warningSeconds) || 60)
    }));

  const setTimeoutMinutes = (val) =>
    setPolicyDraft((prev) => ({
      autoLogoutEnabled: prev?.autoLogoutEnabled ?? (sessionPolicy?.autoLogoutEnabled !== false),
      timeoutMinutes: Number(val) || 1,
      warningSeconds: prev?.warningSeconds ?? (Number(sessionPolicy?.warningSeconds) || 60)
    }));

  const setWarningSeconds = (val) =>
    setPolicyDraft((prev) => ({
      autoLogoutEnabled: prev?.autoLogoutEnabled ?? (sessionPolicy?.autoLogoutEnabled !== false),
      timeoutMinutes: prev?.timeoutMinutes ?? (Number(sessionPolicy?.timeoutMinutes) || 20),
      warningSeconds: Number(val) || 10
    }));

  const fetchSessions = useCallback(async (targetScope = scope) => {
    setLoadingSessions(true);
    try {
      const res = await axios.get(`/api/admin/auth/sessions?scope=${encodeURIComponent(targetScope)}`);
      const list = res.data?.sessions || res.data?.data || [];
      setSessions(Array.isArray(list) ? list : []);
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to load active sessions');
    } finally {
      setLoadingSessions(false);
    }
  }, [scope]);

  useEffect(() => {
    let active = true;
    axios
      .get(`/api/admin/auth/sessions?scope=${encodeURIComponent(scope)}`)
      .then((res) => {
        if (!active) return;
        const list = res.data?.sessions || res.data?.data || [];
        setSessions(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!active) return;
        message.error(err?.response?.data?.message || 'Failed to load active sessions');
      });
    return () => {
      active = false;
    };
  }, [scope]);

  const handleSavePolicy = async () => {
    setSavingPolicy(true);
    try {
      const res = await axios.put('/api/admin/auth/session-policy', {
        autoLogoutEnabled,
        timeoutMinutes,
        warningSeconds
      });
      if (res.data?.success) {
        await refreshSessionPolicy();
        setPolicyDraft(null);
        message.success('បានរក្សាទុកការកំណត់ Auto-Logout Session ដោយជោគជ័យ!');
        fetchSessions(scope);
      } else {
        message.error(res.data?.message || 'Failed to save session policy');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to update session policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRevokeSession = async (record) => {
    if (record.is_current) {
      await logoutAdmin('manual');
      return;
    }
    setRevokingId(record.id);
    try {
      const res = await axios.delete(`/api/admin/auth/sessions/${record.id}`);
      if (res.data?.success) {
        message.success('បានផ្ដាច់ Session ដោយជោគជ័យ (Session disconnected)');
        setSessions((prev) => prev.filter((item) => item.id !== record.id));
      } else {
        message.error(res.data?.message || 'Failed to disconnect session');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to disconnect session');
    } finally {
      setRevokingId(null);
    }
  };

  const handleLogoutOtherSessions = async () => {
    setRevokingOthers(true);
    try {
      const res = await axios.post('/api/admin/auth/sessions/logout-others');
      if (res.data?.success) {
        const count = res.data?.revokedCount || 0;
        message.success(
          count > 0
            ? `បានផ្ដាច់ Session ផ្សេងៗចំនួន ${count} ដោយជោគជ័យ`
            : 'មិនមាន Session ផ្សេងទៀតកំពុងដំណើរការទេ'
        );
        fetchSessions(scope);
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to disconnect other sessions');
    } finally {
      setRevokingOthers(false);
    }
  };

  const effectiveWarningSec = Math.min(
    Number(warningSeconds) || 60,
    Math.max(10, Math.floor(((Number(timeoutMinutes) || 20) * 60) / 2))
  );

  const otherMineCount = sessions.filter((s) => !s.is_current).length;

  const columns = [
    ...(scope === 'all'
      ? [
          {
            title: 'User / គណនី',
            key: 'user',
            width: 190,
            render: (_, record) => (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    background: adminTheme.isDark ? 'rgba(59,130,246,0.18)' : '#eff6ff',
                    color: adminTheme.primary,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <UserOutlined />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: adminTheme.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {record.full_name || record.username}
                  </div>
                  <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                    @{record.username} &bull; <Tag style={{ margin: 0, fontSize: 10 }}>{record.role}</Tag>
                  </div>
                </div>
              </div>
            )
          }
        ]
      : []),
    {
      title: 'Device & Browser / ឧបករណ៍',
      key: 'device',
      render: (_, record) => {
        const parsed = parseUserAgent(record.user_agent);
        const DeviceIcon = parsed.deviceType === 'mobile' ? MobileOutlined : (parsed.os === 'macOS' ? LaptopOutlined : DesktopOutlined);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: record.is_current
                  ? (adminTheme.isDark ? 'rgba(16,185,129,0.18)' : '#ecfdf5')
                  : (adminTheme.isDark ? 'rgba(148,163,184,0.12)' : '#f1f5f9'),
                color: record.is_current ? '#10b981' : adminTheme.subtext,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
                flexShrink: 0
              }}
            >
              <DeviceIcon />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: adminTheme.text }}>
                  {parsed.browser} on {parsed.os}
                </span>
                {record.is_current && (
                  <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0, borderRadius: 999, fontSize: 11 }}>
                    Current Session
                  </Tag>
                )}
                <Tag color={record.area === 'admin' ? 'blue' : 'purple'} style={{ margin: 0, fontSize: 10, textTransform: 'uppercase' }}>
                  {record.area}
                </Tag>
              </div>
              <Tooltip title={record.user_agent}>
                <div style={{ fontSize: 11, color: adminTheme.subtext, maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  IP: {record.ip_address || '127.0.0.1'}
                </div>
              </Tooltip>
            </div>
          </div>
        );
      }
    },
    {
      title: 'Activity / សកម្មភាព',
      key: 'activity',
      width: 200,
      render: (_, record) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Tag
              color={record.idle_seconds <= 60 ? 'green' : 'gold'}
              icon={<ClockCircleOutlined />}
              style={{ margin: 0, fontSize: 11 }}
            >
              {record.idle_seconds <= 15
                ? 'Active now'
                : `Idle ${formatDurationShort(record.idle_seconds)}`}
            </Tag>
          </div>
          {autoLogoutEnabled && record.remaining_seconds !== null && record.remaining_seconds !== undefined && (
            <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 4 }}>
              Auto-logout in: <strong style={{ color: adminTheme.text }}>{formatDurationShort(record.remaining_seconds)}</strong>
            </div>
          )}
        </div>
      )
    },
    {
      title: 'Login Time / ម៉ោងចូល',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 165,
      render: (val) => (
        <Text style={{ fontSize: 12, color: adminTheme.subtext }}>
          {formatDateTime(val)}
        </Text>
      )
    },
    {
      title: 'Action',
      key: 'action',
      width: 160,
      align: 'right',
      render: (_, record) => (
        <Popconfirm
          title={record.is_current ? 'ចាកចេញពី Session បច្ចុប្បន្ន?' : 'ផ្ដាច់ Session នេះឥឡូវ?'}
          description={
            record.is_current
              ? 'អ្នកនឹងត្រូវបាននាំត្រឡប់ទៅទំព័រ Login វិញ។'
              : 'ឧបករណ៍នេះនឹងត្រូវបាន Logout ភ្លាមៗ។'
          }
          okText="ផ្ដាច់ Session"
          cancelText="បោះបង់"
          okButtonProps={{ danger: true }}
          onConfirm={() => handleRevokeSession(record)}
        >
          <Button
            danger
            size="small"
            icon={<LogoutOutlined />}
            loading={revokingId === record.id}
            style={{ borderRadius: 8, fontWeight: 600 }}
          >
            {record.is_current ? 'Logout Now' : 'Logout Session'}
          </Button>
        </Popconfirm>
      )
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 1. Auto-Logout Inactivity Policy Section */}
      {canConfigurePolicy ? (
        <Card
          style={{
            borderRadius: 14,
            background: adminTheme.cardBg,
            border: `1px solid ${adminTheme.border}`
          }}
          title={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <FieldTimeOutlined style={{ color: adminTheme.primary, fontSize: 18 }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15, color: adminTheme.text }}>
                    Session Auto-Logout Policy (កំណត់ម៉ោងផ្ដាច់ Session ពេលគ្មានសកម្មភាព)
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 400, color: adminTheme.subtext }}>
                    Automatically disconnects inactive users after a configured idle duration (enforced on both browser & server)
                  </div>
                </div>
              </div>
              <Tag color={autoLogoutEnabled ? 'success' : 'default'} style={{ margin: 0, borderRadius: 999, fontWeight: 700 }}>
                {autoLogoutEnabled ? `ACTIVE • ${timeoutMinutes} MIN` : 'DISABLED'}
              </Tag>
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Master Toggle Banner */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                background: autoLogoutEnabled
                  ? (adminTheme.isDark ? 'rgba(37, 99, 235, 0.14)' : 'rgba(37, 99, 235, 0.06)')
                  : adminTheme.subtle,
                border: `1px solid ${autoLogoutEnabled ? `${adminTheme.primary}55` : adminTheme.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: adminTheme.text }}>
                  បើកដំណើរការផ្ដាច់ Session ដោយស្វ័យប្រវត្តិ (Enable Automatic Inactivity Logout)
                </div>
                <div style={{ fontSize: 12, color: adminTheme.subtext, marginTop: 2 }}>
                  នៅពេល User មិនមានសកម្មភាព (មិនចុច មិនវាយ មិនរំកិល) លើសរយៈពេលកំណត់ ប្រព័ន្ធនឹងបង្ហាញការព្រមាន រួច Logout Session ភ្លាមៗ។
                </div>
              </div>
              <Space>
                <Switch
                  checked={autoLogoutEnabled}
                  onChange={setAutoLogoutEnabled}
                />
                <Text strong style={{ color: autoLogoutEnabled ? adminTheme.primary : adminTheme.subtext }}>
                  {autoLogoutEnabled ? 'Enabled (បើក)' : 'Disabled (បិទ)'}
                </Text>
              </Space>
            </div>

            {/* Timeout & Warning Controls */}
            <Row gutter={[20, 16]}>
              <Col xs={24} lg={13}>
                <div style={{ marginBottom: 8, fontWeight: 700, fontSize: 13, color: adminTheme.text }}>
                  រយៈពេលគ្មានសកម្មភាពមុនផ្ដាច់ Session (Inactivity Timeout — Minutes)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  {TIMEOUT_PRESETS.map((min) => {
                    const selected = Number(timeoutMinutes) === min;
                    return (
                      <Button
                        key={min}
                        size="small"
                        type={selected ? 'primary' : 'default'}
                        disabled={!autoLogoutEnabled}
                        onClick={() => setTimeoutMinutes(min)}
                        style={{ borderRadius: 8, fontWeight: 600 }}
                      >
                        {min < 60 ? `${min} នាទី` : `${min / 60} ម៉ោង`}
                      </Button>
                    );
                  })}
                </div>
                <Space align="center">
                  <InputNumber
                    min={1}
                    max={1440}
                    value={timeoutMinutes}
                    disabled={!autoLogoutEnabled}
                    onChange={(v) => setTimeoutMinutes(Number(v) || 1)}
                    style={{ width: 140 }}
                    addonAfter="min"
                  />
                  <Text style={{ fontSize: 12, color: adminTheme.subtext }}>
                    (1 – 1440 នាទី / ចាប់ផ្ដើមអនុវត្តភ្លាមៗដោយមិនចាំបាច់ Restart)
                  </Text>
                </Space>
              </Col>

              <Col xs={24} lg={11}>
                <div style={{ marginBottom: 8, fontWeight: 700, fontSize: 13, color: adminTheme.text }}>
                  រយៈពេលបង្ហាញផ្ទាំងព្រមានមុន Logout (Warning Countdown — Seconds)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  {WARNING_PRESETS.map((sec) => {
                    const selected = Number(warningSeconds) === sec;
                    return (
                      <Button
                        key={sec}
                        size="small"
                        type={selected ? 'primary' : 'default'}
                        disabled={!autoLogoutEnabled}
                        onClick={() => setWarningSeconds(sec)}
                        style={{ borderRadius: 8, fontWeight: 600 }}
                      >
                        {sec}s
                      </Button>
                    );
                  })}
                </div>
                <Space align="center">
                  <InputNumber
                    min={10}
                    max={300}
                    value={warningSeconds}
                    disabled={!autoLogoutEnabled}
                    onChange={(v) => setWarningSeconds(Number(v) || 10)}
                    style={{ width: 140 }}
                    addonAfter="sec"
                  />
                  <Text style={{ fontSize: 12, color: adminTheme.subtext }}>
                    Effective warning: <strong>{effectiveWarningSec}s</strong>
                  </Text>
                </Space>
              </Col>
            </Row>

            <Alert
              type={autoLogoutEnabled ? 'info' : 'warning'}
              showIcon
              message={
                autoLogoutEnabled
                  ? `គោលការណ៍បច្ចុប្បន្ន៖ បើ User មិនមានសកម្មភាពក្នុងរយៈពេល ${timeoutMinutes} នាទី ប្រព័ន្ធនឹងបង្ហាញផ្ទាំងរាប់ថយក្រោយ ${effectiveWarningSec} វិនាទី រួចផ្ដាច់ Session ដោយស្វ័យប្រវត្តិទាំង Client និង Server។`
                  : 'ការផ្ដាច់ Session ដោយស្វ័យប្រវត្តិត្រូវបានបិទ។ User នឹងនៅតែបន្ត Login រហូតដល់ Logout ដោយខ្លួនឯង ឬ Token ផុតកំណត់។'
              }
              style={{ borderRadius: 10 }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={savingPolicy}
                onClick={handleSavePolicy}
                style={{ borderRadius: 10, fontWeight: 700, height: 40, padding: '0 22px' }}
              >
                រក្សាទុកការកំណត់ Session (Save Session Policy)
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Alert
          type={sessionPolicy?.autoLogoutEnabled ? 'info' : 'warning'}
          showIcon
          icon={<SafetyCertificateOutlined />}
          message={
            sessionPolicy?.autoLogoutEnabled
              ? `Auto-Logout Session កំពុងដំណើរការ (${sessionPolicy.timeoutMinutes} នាទី)`
              : 'Auto-Logout Session ត្រូវបានបិទដោយអ្នកគ្រប់គ្រង'
          }
          description={
            sessionPolicy?.autoLogoutEnabled
              ? `ប្រសិនបើអ្នកមិនមានសកម្មភាពក្នុងប្រព័ន្ធលើស ${sessionPolicy.timeoutMinutes} នាទី ប្រព័ន្ធនឹងជូនដំណឹងមុន ${sessionPolicy.effectiveWarningSeconds} វិនាទី រួចផ្ដាច់ Session ដោយស្វ័យប្រវត្តិ។`
              : 'អ្នកអាចគ្រប់គ្រង និងផ្ដាច់ Session របស់អ្នកនៅខាងក្រោមនេះ។'
          }
          style={{ borderRadius: 12 }}
        />
      )}

      {/* 2. Active Sessions Table & Logout Session Controls */}
      <Card
        style={{
          borderRadius: 14,
          background: adminTheme.cardBg,
          border: `1px solid ${adminTheme.border}`
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DisconnectOutlined style={{ color: '#ef4444', fontSize: 17 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: adminTheme.text }}>
                  Active Login Sessions (បញ្ជី Session កំពុងប្រើប្រាស់ &amp; Logout Session)
                </div>
                <div style={{ fontSize: 12, fontWeight: 400, color: adminTheme.subtext }}>
                  Monitor logged-in devices and remotely disconnect any inactive or unauthorized session
                </div>
              </div>
            </div>

            <Space wrap>
              {canViewAllUsers && (
                <Segmented
                  size="small"
                  value={scope}
                  onChange={(val) => setScope(val)}
                  options={[
                    { label: 'My Sessions', value: 'mine' },
                    { label: 'All Users', value: 'all' }
                  ]}
                />
              )}

              <Popconfirm
                title="ផ្ដាច់ Session ផ្សេងៗទាំងអស់?"
                description="ឧបករណ៍ផ្សេងទៀតទាំងអស់ដែល Login ដោយគណនីរបស់អ្នកនឹងត្រូវបាន Logout ភ្លាមៗ (លើកលែងតែឧបករណ៍បច្ចុប្បន្ន)។"
                okText="ផ្ដាច់ទាំងអស់"
                cancelText="បោះបង់"
                okButtonProps={{ danger: true }}
                onConfirm={handleLogoutOtherSessions}
                disabled={scope === 'mine' && otherMineCount === 0}
              >
                <Button
                  danger
                  size="small"
                  icon={<LogoutOutlined />}
                  loading={revokingOthers}
                  disabled={scope === 'mine' && otherMineCount === 0}
                  style={{ borderRadius: 8, fontWeight: 600 }}
                >
                  Logout Other Sessions
                </Button>
              </Popconfirm>

              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={loadingSessions}
                onClick={() => fetchSessions(scope)}
                style={{ borderRadius: 8 }}
              >
                Refresh
              </Button>
            </Space>
          </div>
        }
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={sessions}
          loading={loadingSessions}
          pagination={{ pageSize: 8, hideOnSinglePage: true }}
          scroll={{ x: 760 }}
          size="middle"
          locale={{
            emptyText: 'មិនមាន Active Session កំពុងដំណើរការទេ'
          }}
        />
      </Card>
    </div>
  );
}
