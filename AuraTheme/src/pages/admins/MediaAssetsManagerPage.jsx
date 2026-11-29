import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Card,
  Row,
  Col,
  Button,
  Tabs,
  Tag,
  Space,
  Typography,
  Input,
  InputNumber,
  Select,
  Switch,
  Modal,
  Popconfirm,
  Empty,
  Spin,
  Alert,
  Badge,
  Divider,
  Tooltip,
  Table,
  Pagination,
  Popover,
  Checkbox,
  Segmented,
  Image,
  message
} from 'antd';
import {
  FolderOpenOutlined,
  FolderAddOutlined,
  UploadOutlined,
  ScissorOutlined,
  DeleteOutlined,
  SettingOutlined,
  ReloadOutlined,
  EyeOutlined,
  CopyOutlined,
  PictureOutlined,
  FilePdfOutlined,
  FileWordOutlined,
  FileExcelOutlined,
  FileTextOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  TableOutlined,
  AppstoreOutlined,
  ControlOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import AuraImageCropperModal from '../../components/common/AuraImageCropperModal';
import { invalidateSharedMediaConfig } from '../../components/common/AuraAssetUploader';

const { Title, Text } = Typography;

const SECTION_LABELS = {
  logo: 'ឡូហ្គោក្រុមហ៊ុន / សាខា (Logos)',
  product: 'រូបភាពទំនិញ (Products)',
  category: 'រូបភាពប្រភេទទំនិញ (Categories & Brands)',
  banner: 'បដាផ្សព្វផ្សាយ (Hero Banners & Sliders)',
  wallpaper: 'ផ្ទាំងខាងក្រោយប្រព័ន្ធ (Theme Wallpapers)',
  avatar: 'រូបភាពគណនីបុគ្គលិក/អ្នកប្រើ (Avatars)',
  equipment: 'រូបភាពទ្រព្យសកម្ម (Fixed Assets)',
  contract: 'កិច្ចសន្យាផ្សេងៗ (Contracts & Agreements)',
  document: 'ឯកសារយោង និងវិក្កយបត្រ (Documentary Files)',
  file: 'ឯកសារទូទៅ (General Files)'
};

function formatFileSize(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function renderDocIcon(ext = '') {
  const e = String(ext).toLowerCase();
  if (e === '.pdf') return <FilePdfOutlined style={{ fontSize: 34, color: '#dc2626' }} />;
  if (e === '.doc' || e === '.docx') return <FileWordOutlined style={{ fontSize: 34, color: '#2563eb' }} />;
  if (e === '.xls' || e === '.xlsx' || e === '.csv') return <FileExcelOutlined style={{ fontSize: 34, color: '#16a34a' }} />;
  return <FileTextOutlined style={{ fontSize: 34, color: '#64748b' }} />;
}

const MediaAssetsManagerPage = () => {
  const { isOwner } = useAuth();
  const adminTheme = useAdminTheme();
  const uploadInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('explorer');
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [serverIsOwner, setServerIsOwner] = useState(false);
  const [config, setConfig] = useState(null);
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState('logos');
  const [files, setFiles] = useState([]);
  const assetSelection = useTableBulkSelection({ dataSource: files, rowKey: (r) => r.url });
  const [searchTerm, setSearchTerm] = useState('');
  const [cacheVersion, setCacheVersion] = useState(Date.now());
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [visibleCols, setVisibleCols] = useState([
    'index',
    'preview',
    'name',
    'folder',
    'type',
    'size',
    'url',
    'modifiedAt',
    'actions',
  ]);

  // Create Subfolder Modal State
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderForm, setNewFolderForm] = useState({
    parentFolder: '',
    folderName: '',
    label: '',
    description: '',
    allowedTypes: 'image',
    width: 800,
    height: 800,
    aspectRatio: 'free',
    maxSizeMB: 15
  });

  // Crop Modal State
  const [cropOpen, setCropOpen] = useState(false);
  const [cropFileItem, setCropFileItem] = useState(null);

  const effectiveOwner = Boolean(isOwner || serverIsOwner);
  const canCrop = Boolean(effectiveOwner || (config && !config.ownerOnlyCrop));

  const loadMediaConfig = async () => {
    try {
      setLoadingConfig(true);
      const res = await axios.get('/api/admin/media-assets/config');
      if (res.data?.status) {
        setServerIsOwner(Boolean(res.data.isOwner));
        setConfig(res.data.config);
        setFolders(res.data.folders || []);
      }
    } catch (err) {
      message.error('បរាជ័យក្នុងការទាញយកការកំណត់ហ្វូលឌ័រ assets');
    } finally {
      setLoadingConfig(false);
    }
  };

  const loadFolderFiles = async (folderKey = selectedFolder) => {
    try {
      setLoadingFiles(true);
      const res = await axios.get('/api/admin/media-assets/files', {
        params: { folder: folderKey }
      });
      if (res.data?.status) {
        setFiles(res.data.data || []);
      }
    } catch (err) {
      message.error('បរាជ័យក្នុងការទាញបញ្ជីឯកសារ');
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    loadMediaConfig();
  }, []);

  useEffect(() => {
    if (selectedFolder) {
      setCurrentPage(1);
      loadFolderFiles(selectedFolder);
    }
  }, [selectedFolder]);

  const currentFolderObj = useMemo(() => {
    if (selectedFolder === 'all') {
      return {
        key: 'all',
        label: 'រូបភាព និងឯកសារទាំងអស់ (All Assets)',
        description: 'បង្ហាញឯកសារទាំងអស់ពីគ្រប់ហ្វូលឌ័រនៅក្នុងប្រព័ន្ធ',
        allowedTypes: 'all',
        width: 800,
        height: 800
      };
    }
    return folders.find((f) => f.key === selectedFolder) || config?.folders?.[selectedFolder] || {
      key: selectedFolder,
      label: selectedFolder,
      allowedTypes: 'image',
      width: 800,
      height: 800
    };
  }, [folders, config, selectedFolder]);

  const totalAssetsCount = useMemo(
    () => folders.reduce((sum, f) => sum + Number(f.fileCount || 0), 0),
    [folders]
  );

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) => f.name.toLowerCase().includes(q) || String(f.folder || '').toLowerCase().includes(q)
    );
  }, [files, searchTerm]);

  const paginatedFiles = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFiles.slice(start, start + pageSize);
  }, [filteredFiles, currentPage, pageSize]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredFiles.length / pageSize));
    if (currentPage > maxPage) setCurrentPage(1);
  }, [filteredFiles.length, pageSize, currentPage]);

  const handleUploadFromDevice = async (e) => {
    const chosen = Array.from(e.target.files || []);
    if (!chosen.length) return;
    try {
      setUploading(true);
      const targetFolder = selectedFolder === 'all' ? 'products' : selectedFolder;
      const formData = new FormData();
      formData.append('folder', targetFolder);
      chosen.forEach((f) => formData.append('files', f));

      const res = await axios.post('/api/admin/media-assets/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.status) {
        invalidateSharedMediaConfig();
        message.success(res.data.message || 'បញ្ចូលឯកសារបានជោគជ័យ!');
        await Promise.all([loadMediaConfig(), loadFolderFiles(selectedFolder)]);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការបញ្ចូលឯកសារ');
    } finally {
      setUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const handleCreateSubfolder = async () => {
    if (!newFolderForm.folderName.trim()) {
      message.warning('សូមបញ្ចូលឈ្មោះ Subfolder ជាអក្សរឡាតាំង (ឧ. receipts, contracts_vip)');
      return;
    }
    try {
      setCreatingFolder(true);
      const res = await axios.post('/api/admin/media-assets/folders', newFolderForm);
      if (res.data?.status) {
        invalidateSharedMediaConfig();
        message.success(res.data.message);
        setCreateFolderOpen(false);
        setNewFolderForm({
          parentFolder: '',
          folderName: '',
          label: '',
          description: '',
          allowedTypes: 'image',
          width: 800,
          height: 800,
          aspectRatio: 'free',
          maxSizeMB: 15
        });
        await loadMediaConfig();
        if (res.data.folder?.key) {
          setSelectedFolder(res.data.folder.key);
        }
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការបង្កើត Subfolder');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteSubfolder = async (folderKey) => {
    try {
      const res = await axios.delete('/api/admin/media-assets/folders', {
        params: { folder: folderKey }
      });
      if (res.data?.status) {
        invalidateSharedMediaConfig();
        message.success(res.data.message);
        setSelectedFolder('logos');
        await loadMediaConfig();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'មិនអាចលុប Subfolder នេះបានទេ');
    }
  };

  const handleDeleteFile = async (fileItem) => {
    try {
      const res = await axios.delete('/api/admin/media-assets/files', {
        params: { folder: fileItem.folder, filename: fileItem.name }
      });
      if (res.data?.status) {
        message.success(res.data.message);
        await Promise.all([loadMediaConfig(), loadFolderFiles(selectedFolder)]);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'មិនអាចលុបឯកសារបានទេ');
    }
  };

  const handleCropComplete = async ({ dataUrl, saveMode }) => {
    if (!cropFileItem) return;
    const res = await axios.post('/api/admin/media-assets/crop', {
      folder: cropFileItem.folder,
      targetFilename: cropFileItem.name,
      saveMode,
      dataUrl
    });
    if (res.data?.status) {
      setCropOpen(false);
      setCropFileItem(null);
      setCacheVersion(Date.now());
      message.success(res.data.message);
      await Promise.all([loadMediaConfig(), loadFolderFiles(selectedFolder)]);
    }
  };

  const handleSaveOwnerSettings = async () => {
    if (!config) return;
    try {
      setSavingSettings(true);
      const res = await axios.put('/api/admin/media-assets/config', config);
      if (res.data?.status) {
        invalidateSharedMediaConfig();
        setConfig(res.data.config);
        message.success(res.data.message);
        await loadMediaConfig();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការរក្សាទុកការកំណត់ Owner');
    } finally {
      setSavingSettings(false);
    }
  };

  const updateFolderDimField = (folderKey, field, val) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        folders: {
          ...prev.folders,
          [folderKey]: {
            ...prev.folders[folderKey],
            [field]: val
          }
        }
      };
    });
  };

  const acceptTypes = currentFolderObj.allowedTypes === 'image'
    ? 'image/*'
    : '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.rtf,.ppt,.pptx,.zip,.rar,image/*';

  const columnControlOptions = [
    { label: 'ល.រ (#)', value: 'index' },
    { label: 'រូបភាព (Preview)', value: 'preview' },
    { label: 'ឈ្មោះឯកសារ (Name)', value: 'name' },
    { label: 'ហ្វូលឌ័រ (Folder)', value: 'folder' },
    { label: 'ប្រភេទ (Type)', value: 'type' },
    { label: 'ទំហំ (Size)', value: 'size' },
    { label: 'ទីតាំង (URL)', value: 'url' },
    { label: 'ថ្ងៃកែប្រែ (Updated)', value: 'modifiedAt' },
    { label: 'សកម្មភាព (Actions)', value: 'actions' },
  ];

  const allAssetColumns = useMemo(
    () => [
      {
        title: '#',
        key: 'index',
        width: 60,
        align: 'center',
        render: (_, __, idx) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {(currentPage - 1) * pageSize + idx + 1}
          </Text>
        ),
      },
      {
        title: 'រូបភាព / Preview',
        key: 'preview',
        width: 96,
        align: 'center',
        render: (_, item) =>
          item.isImage ? (
            <Image
              src={`${item.url}?v=${cacheVersion}`}
              alt={item.name}
              width={52}
              height={52}
              loading="lazy"
              style={{
                objectFit: 'contain',
                borderRadius: 8,
                background: adminTheme.cardMuted,
                border: `1px solid ${adminTheme.border}`,
                padding: 3,
              }}
            />
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              {renderDocIcon(item.ext)}
            </div>
          ),
      },
      {
        title: 'ឈ្មោះឯកសារ (File Name)',
        dataIndex: 'name',
        key: 'name',
        sorter: (a, b) => String(a.name || '').localeCompare(String(b.name || '')),
        render: (name) => (
          <Text strong style={{ color: adminTheme.text, fontSize: 13 }}>
            {name}
          </Text>
        ),
      },
      {
        title: 'ហ្វូលឌ័រ',
        dataIndex: 'folder',
        key: 'folder',
        width: 140,
        sorter: (a, b) => String(a.folder || '').localeCompare(String(b.folder || '')),
        render: (f) => (
          <Tag color="blue" style={{ borderRadius: 6, fontFamily: 'monospace' }}>
            assets/{f}
          </Tag>
        ),
      },
      {
        title: 'ប្រភេទ',
        dataIndex: 'ext',
        key: 'type',
        width: 100,
        render: (ext, item) => (
          <Tag color={item.isImage ? 'cyan' : 'purple'} style={{ borderRadius: 6, margin: 0 }}>
            {(ext || (item.isImage ? 'IMG' : 'FILE')).replace('.', '').toUpperCase()}
          </Tag>
        ),
      },
      {
        title: 'ទំហំ',
        dataIndex: 'size',
        key: 'size',
        width: 110,
        align: 'right',
        sorter: (a, b) => Number(a.size || 0) - Number(b.size || 0),
        render: (sz) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {formatFileSize(sz)}
          </Text>
        ),
      },
      {
        title: 'ទីតាំង URL',
        dataIndex: 'url',
        key: 'url',
        width: 240,
        ellipsis: true,
        render: (url) => (
          <Tooltip title={url}>
            <Text code copyable={{ text: url }} style={{ fontSize: 11.5 }}>
              {url}
            </Text>
          </Tooltip>
        ),
      },
      {
        title: 'ថ្ងៃកែប្រែ',
        dataIndex: 'modifiedAt',
        key: 'modifiedAt',
        width: 165,
        sorter: (a, b) => new Date(a.modifiedAt || 0) - new Date(b.modifiedAt || 0),
        render: (d) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {d ? new Date(d).toLocaleString('en-GB') : '-'}
          </Text>
        ),
      },
      {
        title: 'សកម្មភាព',
        key: 'actions',
        width: 170,
        align: 'right',
        fixed: 'right',
        render: (_, item) => (
          <Space size={4}>
            <Tooltip title="មើល / ទាញយក">
              <Button
                size="small"
                icon={<EyeOutlined />}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
              />
            </Tooltip>
            <Tooltip title="ចម្លងទីតាំងក្នុងប្រព័ន្ធ">
              <Button
                size="small"
                icon={<CopyOutlined />}
                onClick={() => {
                  navigator.clipboard?.writeText(item.url);
                  message.success(`បានចម្លង ${item.url}`);
                }}
              />
            </Tooltip>
            {item.isImage && canCrop && (
              <Tooltip title="កាត់តម្រឹមទំហំរូបភាព (Owner Crop)">
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<ScissorOutlined />}
                  onClick={() => {
                    setCropFileItem(item);
                    setCropOpen(true);
                  }}
                />
              </Tooltip>
            )}
            {effectiveOwner && (
              <Popconfirm
                title={`លុបឯកសារ "${item.name}" មែនទេ?`}
                onConfirm={() => handleDeleteFile(item)}
                okText="លុប"
                okType="danger"
                cancelText="បោះបង់"
              >
                <Button size="small" danger type="text" icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    [currentPage, pageSize, cacheVersion, adminTheme, canCrop, effectiveOwner]
  );

  const visibleAssetColumns = useMemo(
    () => allAssetColumns.filter((col) => visibleCols.includes(col.key)),
    [allAssetColumns, visibleCols]
  );

  return (
    <div style={{ paddingBottom: 32 }}>
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept={acceptTypes}
        style={{ display: 'none' }}
        onChange={handleUploadFromDevice}
      />

      {/* Page Header */}
      <Card
        style={{
          borderRadius: 14,
          marginBottom: 18,
          background: adminTheme.card,
          border: `1px solid ${adminTheme.border}`
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Space align="center" size={10}>
              <FolderOpenOutlined style={{ fontSize: 24, color: '#2563eb' }} />
              <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
                គ្រប់គ្រងហ្វូលឌ័រ Assets និងការកំណត់រូបភាព (Assets &amp; Owner Media Settings)
              </Title>
              {effectiveOwner ? (
                <Tag icon={<SafetyCertificateOutlined />} color="gold" style={{ fontWeight: 700 }}>
                  OWNER ACCESS
                </Tag>
              ) : (
                <Tag icon={<LockOutlined />} color="default">
                  STAFF VIEW
                </Tag>
              )}
            </Space>
            <div style={{ color: adminTheme.subtext, marginTop: 4, fontSize: 13 }}>
              រក្សាទុករូបភាព និងឯកសារកិច្ចសន្យាដោយផ្ទាល់ពីកុំព្យូទ័រទៅក្នុងហ្វូលឌ័រ <code>c:\AuraSupply\assets\</code> ទៅតាមផ្នែកនីមួយៗ (ដោយមិនប្រើ Link រូបភាពពីក្រៅ)។
            </div>
          </div>

          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => { loadMediaConfig(); loadFolderFiles(selectedFolder); }}>
              Refresh
            </Button>
            {effectiveOwner && (
              <Button
                type="primary"
                icon={<FolderAddOutlined />}
                onClick={() => setCreateFolderOpen(true)}
                style={{ background: '#2563eb', borderColor: '#2563eb', fontWeight: 600 }}
              >
                + បង្កើត Subfolder ថ្មី
              </Button>
            )}
          </Space>
        </div>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        size="large"
        items={[
          {
            key: 'explorer',
            label: (
              <span>
                <FolderOpenOutlined /> ហ្វូលឌ័ររូបភាព និងឯកសារ (assets/* Explorer)
              </span>
            ),
            children: (
              <Row gutter={[18, 18]}>
                {/* Left Column: Subfolders inside c:\AuraSupply\assets */}
                <Col xs={24} md={7} lg={6}>
                  <Card
                    title={<span style={{ fontWeight: 700, color: adminTheme.text }}>📂 សាប់ហ្វូលឌ័រក្នុង assets/</span>}
                    size="small"
                    style={{ borderRadius: 12, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}
                  >
                    <Spin spinning={loadingConfig}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div
                          onClick={() => setSelectedFolder('all')}
                          style={{
                            padding: '9px 11px',
                            borderRadius: 9,
                            cursor: 'pointer',
                            border: selectedFolder === 'all' ? '1.5px solid #2563eb' : `1px solid ${adminTheme.border}`,
                            background: selectedFolder === 'all' ? (adminTheme.isDark ? 'rgba(37,99,235,0.18)' : '#eff6ff') : adminTheme.cardMuted,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.15s'
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: 12.5, color: selectedFolder === 'all' ? '#2563eb' : adminTheme.text }}>
                              🗂️ ឯកសារ &amp; រូបភាពទាំងអស់ (All Assets)
                            </div>
                            <div style={{ fontSize: 11, color: adminTheme.subtext, fontFamily: 'monospace' }}>
                              assets/* (All Folders)
                            </div>
                          </div>
                          <Badge count={totalAssetsCount} overflowCount={9999} showZero color={selectedFolder === 'all' ? '#2563eb' : '#64748b'} />
                        </div>
                        {folders.map((f) => {
                          const active = f.key === selectedFolder;
                          const isDocFolder = f.allowedTypes === 'document' || f.key.startsWith('files');
                          return (
                            <div
                              key={f.key}
                              onClick={() => setSelectedFolder(f.key)}
                              style={{
                                padding: '9px 11px',
                                borderRadius: 9,
                                cursor: 'pointer',
                                border: active ? '1.5px solid #2563eb' : `1px solid ${adminTheme.border}`,
                                background: active ? (adminTheme.isDark ? 'rgba(37,99,235,0.18)' : '#eff6ff') : adminTheme.cardMuted,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                transition: 'all 0.15s'
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 12.5, color: active ? '#2563eb' : adminTheme.text }}>
                                  {isDocFolder ? '📄' : '🖼️'} {f.label}
                                </div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext, fontFamily: 'monospace' }}>
                                  assets/{f.key}
                                </div>
                              </div>
                              <Space size={4}>
                                <Badge
                                  count={f.fileCount || 0}
                                  showZero
                                  color={active ? '#2563eb' : '#64748b'}
                                />
                                {effectiveOwner && !f.system && (
                                  <Popconfirm
                                    title={`លុបសាប់ហ្វូលឌ័រ assets/${f.key}?`}
                                    onConfirm={(e) => {
                                      e?.stopPropagation?.();
                                      handleDeleteSubfolder(f.key);
                                    }}
                                    okText="លុប"
                                    cancelText="បោះបង់"
                                  >
                                    <Button
                                      size="small"
                                      danger
                                      type="text"
                                      icon={<DeleteOutlined />}
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  </Popconfirm>
                                )}
                              </Space>
                            </div>
                          );
                        })}
                      </div>
                    </Spin>
                  </Card>
                </Col>

                {/* Right Column: Files inside Selected Subfolder */}
                <Col xs={24} md={17} lg={18}>
                  <Card
                    style={{ borderRadius: 12, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}
                    title={
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <Space wrap>
                          <Tag color="blue" style={{ fontSize: 12.5, padding: '2px 10px', borderRadius: 6, fontWeight: 700 }}>
                            c:\AuraSupply\assets\{selectedFolder === 'all' ? '*' : selectedFolder}
                          </Tag>
                          {currentFolderObj.allowedTypes === 'image' && currentFolderObj.width > 0 && (
                            <Tag color="cyan">
                              ទំហំស្តង់ដារ: {currentFolderObj.width}×{currentFolderObj.height}px
                            </Tag>
                          )}
                          <Tag color="geekblue">
                            សរុប: {filteredFiles.length} ឯកសារ
                          </Tag>
                          <Text style={{ fontSize: 12, color: adminTheme.subtext }}>
                            {currentFolderObj.description}
                          </Text>
                        </Space>

                        <Space wrap>
                          <Segmented
                            size="middle"
                            value={viewMode}
                            onChange={setViewMode}
                            options={[
                              { value: 'table', icon: <TableOutlined />, label: 'តារាង (Table)' },
                              { value: 'grid', icon: <AppstoreOutlined />, label: 'រូបភាព (Grid)' },
                            ]}
                          />
                          <Select
                            value={pageSize}
                            onChange={(val) => {
                              setPageSize(Number(val) || 20);
                              setCurrentPage(1);
                            }}
                            style={{ width: 145 }}
                            options={[10, 20, 50, 100, 200, 500].map((sz) => ({
                              value: sz,
                              label: `បង្ហាញ ${sz} / ទំព័រ`,
                            }))}
                          />
                          {viewMode === 'table' && (
                            <Popover
                              trigger="click"
                              placement="bottomRight"
                              title={
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                                  <span>គ្រប់គ្រងការបង្ហាញ Column</span>
                                  <Button
                                    type="link"
                                    size="small"
                                    style={{ padding: 0 }}
                                    onClick={() => setVisibleCols(columnControlOptions.map((c) => c.value))}
                                  >
                                    បង្ហាញទាំងអស់
                                  </Button>
                                </div>
                              }
                              content={
                                <Checkbox.Group
                                  value={visibleCols}
                                  onChange={(vals) => {
                                    if (vals.length > 0) setVisibleCols(vals);
                                  }}
                                  style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                                  options={columnControlOptions}
                                />
                              }
                            >
                              <Button icon={<ControlOutlined />}>
                                Columns ({visibleCols.length})
                              </Button>
                            </Popover>
                          )}
                          <Input.Search
                            placeholder="ស្វែងរកឈ្មោះឯកសារ..."
                            allowClear
                            value={searchTerm}
                            onChange={(e) => {
                              setSearchTerm(e.target.value);
                              setCurrentPage(1);
                            }}
                            style={{ width: 210 }}
                          />
                          <Button
                            type="primary"
                            icon={<UploadOutlined />}
                            loading={uploading}
                            onClick={() => uploadInputRef.current?.click()}
                            style={{ fontWeight: 600 }}
                          >
                            Browse បញ្ចូលពីកុំព្យូទ័រ
                          </Button>
                        </Space>
                      </div>
                    }
                  >
                    <Spin spinning={loadingFiles}>
                      {filteredFiles.length === 0 ? (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={
                            <span>
                              មិនទាន់មានឯកសារក្នុង <code>assets/{selectedFolder === 'all' ? '*' : selectedFolder}</code> ទេ។ ចុច <strong>Browse បញ្ចូលពីកុំព្យូទ័រ</strong> ដើម្បីដាក់រូបភាព ឬឯកសារ។
                            </span>
                          }
                        >
                          <Button type="primary" icon={<UploadOutlined />} onClick={() => uploadInputRef.current?.click()}>
                            Browse ពីកុំព្យូទ័រឥឡូវនេះ
                          </Button>
                        </Empty>
                      ) : viewMode === 'table' ? (
                        <>
                          <ListBulkActionsBar
                            selectedCount={assetSelection.selectedCount}
                            totalCount={filteredFiles.length}
                            itemLabel="media assets"
                            onExportSelected={() => assetSelection.exportSelected({ columns: visibleAssetColumns, fileName: `aura_assets_${selectedFolder}` })}
                            onBulkDelete={() =>
                              assetSelection.runBulkDelete(
                                (_, fileRow) =>
                                  axios.delete('/api/admin/media-assets/files', {
                                    params: { folder: fileRow.folder, filename: fileRow.name }
                                  }),
                                {
                                  onRefresh: async () => {
                                    await Promise.all([loadMediaConfig(), loadFolderFiles(selectedFolder)]);
                                  },
                                  entityLabel: 'media file'
                                }
                              )
                            }
                            bulkDeleting={assetSelection.bulkDeleting}
                            onClear={assetSelection.clearSelection}
                          />
                          <Table
                            rowKey={(r) => r.url}
                            rowSelection={assetSelection.rowSelection}
                            columns={visibleAssetColumns}
                            dataSource={filteredFiles}
                            size="small"
                            scroll={{ x: 'max-content' }}
                            pagination={{
                              current: currentPage,
                              pageSize,
                              total: filteredFiles.length,
                              showSizeChanger: true,
                              pageSizeOptions: ['10', '20', '50', '100', '200', '500'],
                              showQuickJumper: true,
                              showTotal: (total, range) => `${range[0]}-${range[1]} នៃ ${total} ឯកសារ`,
                              onChange: (page, nextSize) => {
                                setCurrentPage(page);
                                if (nextSize && nextSize !== pageSize) {
                                  setPageSize(nextSize);
                                }
                              },
                            }}
                          />
                        </>
                      ) : (
                        <>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                              gap: 14
                            }}
                          >
                            {paginatedFiles.map((item) => (
                            <div
                              key={item.url}
                              style={{
                                borderRadius: 10,
                                border: `1px solid ${adminTheme.border}`,
                                background: adminTheme.cardMuted,
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between'
                              }}
                            >
                              <div
                                style={{
                                  height: 135,
                                  background: adminTheme.card,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  overflow: 'hidden',
                                  position: 'relative',
                                  borderBottom: `1px solid ${adminTheme.border}`
                                }}
                              >
                                {item.isImage ? (
                                  <img
                                    src={`${item.url}?v=${cacheVersion}`}
                                    alt={item.name}
                                    loading="lazy"
                                    style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 6 }}
                                  />
                                ) : (
                                  <div style={{ textAlign: 'center' }}>
                                    {renderDocIcon(item.ext)}
                                    <div style={{ marginTop: 4 }}>
                                      <Tag color="purple" style={{ margin: 0 }}>
                                        {(item.ext || 'FILE').replace('.', '').toUpperCase()}
                                      </Tag>
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div style={{ padding: '8px 10px' }}>
                                <Tooltip title={item.name}>
                                  <div
                                    style={{
                                      fontWeight: 600,
                                      fontSize: 12,
                                      color: adminTheme.text,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis'
                                    }}
                                  >
                                    {item.name}
                                  </div>
                                </Tooltip>
                                <div style={{ fontSize: 11, color: adminTheme.subtext, marginBottom: 8 }}>
                                  {formatFileSize(item.size)}
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Space size={4}>
                                    <Tooltip title="មើល / ទាញយក">
                                      <Button
                                        size="small"
                                        icon={<EyeOutlined />}
                                        href={item.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      />
                                    </Tooltip>
                                    <Tooltip title="ចម្លងទីតាំងក្នុងប្រព័ន្ធ">
                                      <Button
                                        size="small"
                                        icon={<CopyOutlined />}
                                        onClick={() => {
                                          navigator.clipboard?.writeText(item.url);
                                          message.success(`បានចម្លង ${item.url}`);
                                        }}
                                      />
                                    </Tooltip>
                                    {item.isImage && canCrop && (
                                      <Tooltip title="កាត់តម្រឹមទំហំរូបភាព (Owner Crop)">
                                        <Button
                                          size="small"
                                          type="primary"
                                          ghost
                                          icon={<ScissorOutlined />}
                                          onClick={() => {
                                            setCropFileItem(item);
                                            setCropOpen(true);
                                          }}
                                        />
                                      </Tooltip>
                                    )}
                                  </Space>

                                  {effectiveOwner && (
                                    <Popconfirm
                                      title={`លុបឯកសារ "${item.name}" មែនទេ?`}
                                      onConfirm={() => handleDeleteFile(item)}
                                      okText="លុប"
                                      okType="danger"
                                      cancelText="បោះបង់"
                                    >
                                      <Button size="small" danger type="text" icon={<DeleteOutlined />} />
                                    </Popconfirm>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                          </div>
                          {filteredFiles.length > pageSize && (
                            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
                              <Pagination
                                current={currentPage}
                                pageSize={pageSize}
                                total={filteredFiles.length}
                                showSizeChanger
                                pageSizeOptions={['10', '20', '50', '100', '200', '500']}
                                showQuickJumper
                                showTotal={(total, range) => `${range[0]}-${range[1]} នៃ ${total} ឯកសារ`}
                                onChange={(page, nextSize) => {
                                  setCurrentPage(page);
                                  if (nextSize && nextSize !== pageSize) {
                                    setPageSize(nextSize);
                                  }
                                }}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </Spin>
                  </Card>
                </Col>
              </Row>
            )
          },
          {
            key: 'owner_settings',
            label: (
              <span>
                <SettingOutlined /> ការកំណត់ផ្នែក Owner (Crop Dimensions &amp; Subfolder Mapping)
              </span>
            ),
            children: (
              <Card
                style={{ borderRadius: 12, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}
              >
                {!effectiveOwner ? (
                  <Alert
                    type="warning"
                    showIcon
                    icon={<LockOutlined />}
                    message="សម្រាប់តែគណនី Owner ប៉ុណ្ណោះ (Owner Permission Required)"
                    description="មានតែគណនី Owner ប៉ុណ្ណោះដែលមានសិទ្ធិកំណត់ទំហំកាត់រូបភាព (Crop Dimensions) បង្កើតសាប់ហ្វូលឌ័រថ្មី និងកំណត់ទីតាំងរក្សាទុកទៅតាមផ្នែកនីមួយៗ។"
                  />
                ) : (
                  config && (
                    <div>
                      <Alert
                        type="info"
                        showIcon
                        message="សិទ្ធិគ្រប់គ្រងរូបភាព និងហ្វូលឌ័រ Assets របស់ផ្នែក Owner"
                        description="កំណត់សិទ្ធិកាត់រូបភាព (Crop) ទំហំស្តង់ដារតាមផ្នែកនីមួយៗ (Width × Height px) និងកំណត់ហ្វូលឌ័រដាច់ដោយឡែកសម្រាប់ ឡូហ្គោ (logos), ទំនិញ (products), និងឯកសារកិច្ចសន្យា (files/contracts, files/documents)។"
                        style={{ marginBottom: 20, borderRadius: 10 }}
                      />

                      {/* 1. Global Crop Governance */}
                      <Row gutter={[20, 16]} style={{ marginBottom: 20 }}>
                        <Col xs={24} md={8}>
                          <Card size="small" style={{ borderRadius: 10, background: adminTheme.cardMuted }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <div style={{ fontWeight: 700, color: adminTheme.text }}>សិទ្ធិកាត់រូបភាពសម្រាប់តែ Owner</div>
                                <div style={{ fontSize: 12, color: adminTheme.subtext }}>
                                  បើក = មានតែ Owner ទើបអាចកាត់ទំហំរូបភាពបាន
                                </div>
                              </div>
                              <Switch
                                checked={config.ownerOnlyCrop}
                                onChange={(checked) => setConfig({ ...config, ownerOnlyCrop: checked })}
                              />
                            </div>
                          </Card>
                        </Col>

                        <Col xs={24} md={8}>
                          <Card size="small" style={{ borderRadius: 10, background: adminTheme.cardMuted }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <div style={{ fontWeight: 700, color: adminTheme.text }}>បើកផ្ទាំង Crop ស្វ័យប្រវត្តិពេល Browse</div>
                                <div style={{ fontSize: 12, color: adminTheme.subtext }}>
                                  កាត់តម្រឹមទំហំភ្លាមៗពេលជ្រើសរូបភាពពីកុំព្យូទ័រ
                                </div>
                              </div>
                              <Switch
                                checked={config.autoOpenCropOnUpload}
                                onChange={(checked) => setConfig({ ...config, autoOpenCropOnUpload: checked })}
                              />
                            </div>
                          </Card>
                        </Col>

                        <Col xs={24} md={8}>
                          <Card size="small" style={{ borderRadius: 10, background: adminTheme.cardMuted }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <div style={{ fontWeight: 700, color: adminTheme.text }}>ទំហំឯកសារអតិបរមា (Max MB)</div>
                                <div style={{ fontSize: 12, color: adminTheme.subtext }}>កម្រិតទំហំអតិបរមាពេល Upload</div>
                              </div>
                              <InputNumber
                                min={1}
                                max={100}
                                value={config.maxUploadSizeMB}
                                onChange={(v) => setConfig({ ...config, maxUploadSizeMB: Number(v) || 25 })}
                                addonAfter="MB"
                                style={{ width: 110 }}
                              />
                            </div>
                          </Card>
                        </Col>
                      </Row>

                      {/* 2. Section -> Subfolder Mapping */}
                      <Divider orientation="left">ការបែងចែកហ្វូលឌ័រទៅតាមផ្នែកនីមួយៗ (Module Subfolder Mapping)</Divider>
                      <Row gutter={[16, 12]} style={{ marginBottom: 24 }}>
                        {Object.entries(SECTION_LABELS).map(([secKey, secTitle]) => (
                          <Col xs={24} sm={12} md={8} key={secKey}>
                            <div
                              style={{
                                padding: '10px 12px',
                                borderRadius: 10,
                                border: `1px solid ${adminTheme.border}`,
                                background: adminTheme.cardMuted
                              }}
                            >
                              <div style={{ fontWeight: 600, fontSize: 12.5, color: adminTheme.text, marginBottom: 6 }}>
                                {secTitle}
                              </div>
                              <Select
                                style={{ width: '100%' }}
                                value={config.sectionMappings?.[secKey] || 'products'}
                                onChange={(val) =>
                                  setConfig({
                                    ...config,
                                    sectionMappings: {
                                      ...config.sectionMappings,
                                      [secKey]: val
                                    }
                                  })
                                }
                                options={Object.keys(config.folders || {}).map((fk) => ({
                                  value: fk,
                                  label: `assets/${fk}`
                                }))}
                              />
                            </div>
                          </Col>
                        ))}
                      </Row>

                      {/* 3. Per-Folder Crop Dimensions */}
                      <Divider orientation="left">ទំហំកាត់រូបភាពស្តង់ដារតាមហ្វូលឌ័រនីមួយៗ (Folder Crop Dimensions)</Divider>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
                        {Object.values(config.folders || {})
                          .filter((f) => f.allowedTypes === 'image' || f.allowedTypes === 'all')
                          .map((f) => (
                            <Row
                              key={f.key}
                              gutter={[12, 8]}
                              align="middle"
                              style={{
                                padding: '10px 14px',
                                borderRadius: 10,
                                border: `1px solid ${adminTheme.border}`,
                                background: adminTheme.cardMuted
                              }}
                            >
                              <Col xs={24} md={7}>
                                <div style={{ fontWeight: 700, color: adminTheme.text }}>{f.label}</div>
                                <Tag color="blue" style={{ marginTop: 2 }}>assets/{f.key}</Tag>
                              </Col>
                              <Col xs={12} sm={6} md={5}>
                                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>ទទឹង (Width px)</Text>
                                <InputNumber
                                  min={0}
                                  max={4096}
                                  value={f.width}
                                  onChange={(v) => updateFolderDimField(f.key, 'width', Number(v) || 0)}
                                  style={{ width: '100%' }}
                                />
                              </Col>
                              <Col xs={12} sm={6} md={5}>
                                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>កម្ពស់ (Height px)</Text>
                                <InputNumber
                                  min={0}
                                  max={4096}
                                  value={f.height}
                                  onChange={(v) => updateFolderDimField(f.key, 'height', Number(v) || 0)}
                                  style={{ width: '100%' }}
                                />
                              </Col>
                              <Col xs={12} sm={6} md={4}>
                                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>សមាមាត្រ (Ratio)</Text>
                                <Select
                                  value={f.aspectRatio || 'free'}
                                  onChange={(v) => updateFolderDimField(f.key, 'aspectRatio', v)}
                                  style={{ width: '100%' }}
                                  options={[
                                    { value: 'free', label: 'Free (សេរី)' },
                                    { value: 'logo', label: 'Logo (2.5:1)' },
                                    { value: '1:1', label: '1:1 Square' },
                                    { value: '4:3', label: '4:3 Standard' },
                                    { value: '16:9', label: '16:9 Banner' }
                                  ]}
                                />
                              </Col>
                              <Col xs={12} sm={6} md={3}>
                                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>ទំហំអតិបរមា (MB)</Text>
                                <InputNumber
                                  min={1}
                                  max={100}
                                  value={f.maxSizeMB || 15}
                                  onChange={(v) => updateFolderDimField(f.key, 'maxSizeMB', Number(v) || 15)}
                                  style={{ width: '100%' }}
                                />
                              </Col>
                            </Row>
                          ))}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                          type="primary"
                          size="large"
                          icon={<SaveOutlined />}
                          loading={savingSettings}
                          onClick={handleSaveOwnerSettings}
                          style={{ background: '#16a34a', borderColor: '#16a34a', fontWeight: 700, borderRadius: 9 }}
                        >
                          រក្សាទុកការកំណត់ផ្នែក Owner (Save Owner Media Settings)
                        </Button>
                      </div>
                    </div>
                  )
                )}
              </Card>
            )
          }
        ]}
      />

      {/* Owner Create Subfolder Modal */}
      <Modal
        open={createFolderOpen}
        onCancel={() => setCreateFolderOpen(false)}
        onOk={handleCreateSubfolder}
        confirmLoading={creatingFolder}
        okText="បង្កើត Subfolder"
        cancelText="បោះបង់"
        centered
        width={520}
        title={
          <Space>
            <FolderAddOutlined style={{ color: '#2563eb' }} />
            <span>បង្កើតសាប់ហ្វូលឌ័រថ្មីនៅក្នុង c:\AuraSupply\assets\</span>
          </Space>
        }
      >
        <Space direction="vertical" size={14} style={{ width: '100%', marginTop: 10 }}>
          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>ទីតាំងមេ (Parent Folder)</Text>
            <Select
              value={newFolderForm.parentFolder}
              onChange={(v) => setNewFolderForm({ ...newFolderForm, parentFolder: v })}
              style={{ width: '100%' }}
              options={[
                { value: '', label: 'assets/ (បង្កើតនៅជាន់ទី ១ ផ្ទាល់)' },
                { value: 'logos', label: 'assets/logos/ (សាប់ហ្វូលឌ័រសម្រាប់ឡូហ្គោ)' },
                { value: 'products', label: 'assets/products/ (សាប់ហ្វូលឌ័រសម្រាប់ទំនិញ)' },
                { value: 'banners', label: 'assets/banners/ (សាប់ហ្វូលឌ័រសម្រាប់បដា)' },
                { value: 'files', label: 'assets/files/ (សាប់ហ្វូលឌ័រសម្រាប់ឯកសារ/កិច្ចសន្យា)' }
              ]}
            />
          </div>

          <Row gutter={12}>
            <Col span={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>ឈ្មោះហ្វូលឌ័រ (Folder Name) *</Text>
              <Input
                placeholder="ឧ. branch_logos ឬ legal_docs"
                value={newFolderForm.folderName}
                onChange={(e) => setNewFolderForm({ ...newFolderForm, folderName: e.target.value })}
              />
            </Col>
            <Col span={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>ឈ្មោះសម្គាល់ (Display Label)</Text>
              <Input
                placeholder="ឧ. ឡូហ្គោសាខា ឬ កិច្ចសន្យាជួល"
                value={newFolderForm.label}
                onChange={(e) => setNewFolderForm({ ...newFolderForm, label: e.target.value })}
              />
            </Col>
          </Row>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>ប្រភេទឯកសារដែលអនុញ្ញាត (Allowed File Types)</Text>
            <Select
              value={newFolderForm.allowedTypes}
              onChange={(v) => setNewFolderForm({ ...newFolderForm, allowedTypes: v })}
              style={{ width: '100%' }}
              options={[
                { value: 'image', label: '🖼️ រូបភាពតែប៉ុណ្ណោះ (PNG, JPG, WEBP, SVG, ICO)' },
                { value: 'document', label: '📄 ឯកសារ និងកិច្ចសន្យា (PDF, DOCX, XLSX, CSV, ZIP + Images)' },
                { value: 'all', label: '📦 គ្រប់ប្រភេទឯកសារដែលអនុញ្ញាតទាំងអស់' }
              ]}
            />
          </div>

          {newFolderForm.allowedTypes !== 'document' && (
            <Row gutter={12}>
              <Col span={12}>
                <Text style={{ display: 'block', marginBottom: 4 }}>ទទឹងស្តង់ដារ (Width px)</Text>
                <InputNumber
                  min={0}
                  max={4096}
                  value={newFolderForm.width}
                  onChange={(v) => setNewFolderForm({ ...newFolderForm, width: Number(v) || 0 })}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col span={12}>
                <Text style={{ display: 'block', marginBottom: 4 }}>កម្ពស់ស្តង់ដារ (Height px)</Text>
                <InputNumber
                  min={0}
                  max={4096}
                  value={newFolderForm.height}
                  onChange={(v) => setNewFolderForm({ ...newFolderForm, height: Number(v) || 0 })}
                  style={{ width: '100%' }}
                />
              </Col>
            </Row>
          )}
        </Space>
      </Modal>

      {/* Owner Crop Modal for Any Selected Image in Explorer */}
      {cropFileItem && (
        <AuraImageCropperModal
          open={cropOpen}
          onCancel={() => {
            setCropOpen(false);
            setCropFileItem(null);
          }}
          imageSrc={`${cropFileItem.url}?v=${cacheVersion}`}
          initialWidth={currentFolderObj.width || 800}
          initialHeight={currentFolderObj.height || 800}
          initialAspect={currentFolderObj.aspectRatio || 'free'}
          folder={cropFileItem.folder}
          allowOverwrite={true}
          targetFilename={cropFileItem.name}
          defaultQuality={config?.defaultImageQuality || 0.92}
          onCropComplete={handleCropComplete}
        />
      )}
    </div>
  );
};

export default MediaAssetsManagerPage;
