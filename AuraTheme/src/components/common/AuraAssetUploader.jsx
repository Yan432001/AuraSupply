import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Button,
  Modal,
  Tag,
  Space,
  Typography,
  Tooltip,
  Input,
  Select,
  InputNumber,
  Empty,
  Spin,
  Row,
  Col,
  Table,
  Pagination,
  Popover,
  Checkbox,
  Segmented,
  message
} from 'antd';
import {
  UploadOutlined,
  FolderOpenOutlined,
  ScissorOutlined,
  DeleteOutlined,
  PlusOutlined,
  FilePdfOutlined,
  FileWordOutlined,
  FileExcelOutlined,
  FileTextOutlined,
  FileImageOutlined,
  EyeOutlined,
  SettingOutlined,
  FolderAddOutlined,
  CheckCircleFilled,
  TableOutlined,
  AppstoreOutlined,
  ControlOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import AuraImageCropperModal from './AuraImageCropperModal';

const { Text } = Typography;

// Shared lightweight cache so multiple uploaders on one page share 1 config request
let cachedMediaConfig = null;
let pendingConfigPromise = null;

export async function fetchSharedMediaConfig(force = false) {
  if (!force && cachedMediaConfig) return cachedMediaConfig;
  if (!force && pendingConfigPromise) return pendingConfigPromise;

  pendingConfigPromise = axios
    .get('/api/admin/media-assets/config')
    .then((res) => {
      if (res.data?.status) {
        cachedMediaConfig = res.data;
      }
      pendingConfigPromise = null;
      return cachedMediaConfig;
    })
    .catch(() => {
      pendingConfigPromise = null;
      return cachedMediaConfig;
    });

  return pendingConfigPromise;
}

export function invalidateSharedMediaConfig() {
  cachedMediaConfig = null;
}

function getFileIcon(urlOrName = '') {
  const lower = String(urlOrName).toLowerCase().split('?')[0];
  if (lower.endsWith('.pdf')) return <FilePdfOutlined style={{ color: '#dc2626', fontSize: 22 }} />;
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return <FileWordOutlined style={{ color: '#2563eb', fontSize: 22 }} />;
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) return <FileExcelOutlined style={{ color: '#16a34a', fontSize: 22 }} />;
  if (/\.(png|jpg|jpeg|webp|gif|svg|ico|bmp|avif)$/.test(lower)) return <FileImageOutlined style={{ color: '#0284c7', fontSize: 22 }} />;
  return <FileTextOutlined style={{ color: '#64748b', fontSize: 22 }} />;
}

function formatBytes(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

const AuraAssetUploader = ({
  value,
  onChange,
  section = 'product',
  folder = '',
  mode = 'image', // 'image' | 'file' | 'document'
  multiple = false,
  compact = false,
  previewHeight = 128,
  buttonText = '',
  helperText = '',
  disabled = false
}) => {
  const { isOwner } = useAuth();
  const adminTheme = useAdminTheme();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [mediaState, setMediaState] = useState(cachedMediaConfig);
  const [selectedFolderOverride, setSelectedFolderOverride] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [cacheBuster, setCacheBuster] = useState(0);

  // Library Modal State
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryFiles, setLibraryFiles] = useState([]);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryViewMode, setLibraryViewMode] = useState('table');
  const [libraryPage, setLibraryPage] = useState(1);
  const [libraryPageSize, setLibraryPageSize] = useState(20);
  const [libraryVisibleCols, setLibraryVisibleCols] = useState([
    'index',
    'preview',
    'name',
    'type',
    'size',
    'modifiedAt',
    'action'
  ]);

  // Crop Modal State (Owner / Permitted)
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState('');
  const [cropTargetFilename, setCropTargetFilename] = useState('');
  const [cropAllowOverwrite, setCropAllowOverwrite] = useState(false);
  const [cropEditIndex, setCropEditIndex] = useState(-1);

  // Owner Quick Create Subfolder Modal State
  const [newFolderModalOpen, setNewFolderModalOpen] = useState(false);
  const [newFolderParent, setNewFolderParent] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderLabel, setNewFolderLabel] = useState('');
  const [newFolderWidth, setNewFolderWidth] = useState(0);
  const [newFolderHeight, setNewFolderHeight] = useState(0);
  const [creatingFolder, setCreatingFolder] = useState(false);

  const isFileMode = mode === 'file' || mode === 'document';

  useEffect(() => {
    let active = true;
    fetchSharedMediaConfig().then((data) => {
      if (active && data) setMediaState(data);
    });
    return () => {
      active = false;
    };
  }, []);

  // Resolve target subfolder inside c:\AuraSupply\assets
  const activeFolder = useMemo(() => {
    if (selectedFolderOverride) return selectedFolderOverride;
    if (folder) return folder;
    const mapped = mediaState?.config?.sectionMappings?.[section];
    if (mapped) return mapped;
    if (section === 'logo') return 'logos';
    if (section === 'category') return 'categories';
    if (section === 'banner' || section === 'wallpaper') return 'banners';
    if (section === 'avatar') return 'avatars';
    if (section === 'equipment') return 'equipment';
    if (section === 'contract') return 'files/contracts';
    if (section === 'document') return 'files/documents';
    if (isFileMode) return 'files';
    return 'products';
  }, [selectedFolderOverride, folder, mediaState, section, isFileMode]);

  const folderPreset = useMemo(() => {
    return mediaState?.config?.folders?.[activeFolder] || {
      width: section === 'logo' ? 400 : 800,
      height: section === 'logo' ? 160 : 800,
      aspectRatio: 'free'
    };
  }, [mediaState, activeFolder, section]);

  const canUserCrop = Boolean(isOwner || mediaState?.canCrop || (mediaState?.config && !mediaState.config.ownerOnlyCrop));

  const normalizedList = useMemo(() => {
    if (multiple) {
      return Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [];
    }
    return value ? [value] : [];
  }, [value, multiple]);

  const emitChange = (nextVal) => {
    if (typeof onChange === 'function') {
      onChange(nextVal);
    }
  };

  const resolveDisplaySrc = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return rawUrl;
    }
    const clean = rawUrl.startsWith('/') ? rawUrl : rawUrl.startsWith('assets/') ? `/${rawUrl}` : `/assets/uploads/${rawUrl}`;
    if (cacheBuster && clean.startsWith('/assets/')) {
      return `${clean}${clean.includes('?') ? '&' : '?'}v=${cacheBuster}`;
    }
    return clean;
  };

  // Upload physical file(s) from computer device to /api/admin/media-assets/upload
  const uploadPhysicalFiles = async (filesArray) => {
    if (!filesArray || filesArray.length === 0) return;

    // If single image upload AND Owner has autoOpenCropOnUpload enabled, open cropper directly!
    if (
      !isFileMode &&
      !multiple &&
      filesArray.length === 1 &&
      canUserCrop &&
      mediaState?.config?.autoOpenCropOnUpload
    ) {
      const file = filesArray[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        setCropSourceUrl(ev.target.result);
        setCropTargetFilename(file.name);
        setCropAllowOverwrite(false);
        setCropEditIndex(-1);
        setCropModalOpen(true);
      };
      reader.readAsDataURL(file);
      return;
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('folder', activeFolder);
      formData.append('section', section);
      filesArray.forEach((f) => formData.append('files', f));

      const res = await axios.post('/api/admin/media-assets/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.status) {
        const uploadedUrls = (res.data.files || [res.data.data]).filter(Boolean).map((item) => item.url);
        if (multiple) {
          emitChange([...normalizedList, ...uploadedUrls]);
        } else if (uploadedUrls[0]) {
          emitChange(uploadedUrls[0]);
        }
        invalidateSharedMediaConfig();
        message.success(`បានបញ្ចូលទៅក្នុង assets/${activeFolder} រួចរាល់!`);
      }
    } catch (err) {
      console.error('Upload error:', err);
      message.error(err.response?.data?.message || err.message || 'បរាជ័យក្នុងការបញ្ចូលឯកសារ');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e) => {
    const files = Array.from(e.target.files || []);
    uploadPhysicalFiles(files);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (disabled) return;
    const files = Array.from(e.dataTransfer?.files || []);
    uploadPhysicalFiles(files);
  };

  // Open Library Picker for activeFolder
  const handleOpenLibrary = async () => {
    setLibraryPage(1);
    setLibraryOpen(true);
    setLibraryLoading(true);
    try {
      const res = await axios.get('/api/admin/media-assets/files', {
        params: { folder: activeFolder }
      });
      if (res.data?.status) {
        const list = res.data.data || [];
        setLibraryFiles(isFileMode ? list : list.filter((it) => it.isImage));
      }
    } catch (err) {
      message.error('មិនអាចទាញបញ្ជីឯកសារពី assets បានទេ');
    } finally {
      setLibraryLoading(false);
    }
  };

  // Open Owner Crop Modal on existing image
  const handleOpenCropExisting = (imgUrl, idx = -1) => {
    if (!imgUrl) return;
    const parts = imgUrl.split('?')[0].split('/');
    const fname = parts[parts.length - 1] || 'image.png';
    setCropSourceUrl(resolveDisplaySrc(imgUrl));
    setCropTargetFilename(fname);
    setCropAllowOverwrite(imgUrl.startsWith(`/assets/${activeFolder}/`));
    setCropEditIndex(idx);
    setCropModalOpen(true);
  };

  const handleCropSaved = async ({ dataUrl, saveMode }) => {
    const res = await axios.post('/api/admin/media-assets/crop', {
      folder: activeFolder,
      section,
      targetFilename: cropTargetFilename || 'cropped.png',
      saveMode,
      dataUrl
    });

    if (res.data?.status && res.data?.data?.url) {
      const savedUrl = res.data.data.url;
      setCacheBuster(Date.now());
      if (multiple) {
        if (cropEditIndex >= 0) {
          const next = [...normalizedList];
          next[cropEditIndex] = savedUrl;
          emitChange(next);
        } else {
          emitChange([...normalizedList, savedUrl]);
        }
      } else {
        emitChange(savedUrl);
      }
      setCropModalOpen(false);
      invalidateSharedMediaConfig();
      message.success(res.data.message || 'បានកាត់តម្រឹមរូបភាពរួចរាល់!');
    }
  };

  // Owner Quick Subfolder Creation
  const handleCreateSubfolder = async () => {
    if (!newFolderName.trim()) {
      message.warning('សូមបញ្ចូលឈ្មោះសាប់ហ្វូលឌ័រ (ឧ. receipts ឬ contracts_2026)');
      return;
    }
    try {
      setCreatingFolder(true);
      const res = await axios.post('/api/admin/media-assets/folders', {
        parentFolder: newFolderParent,
        folderName: newFolderName.trim(),
        label: newFolderLabel.trim() || newFolderName.trim(),
        allowedTypes: isFileMode ? 'document' : 'image',
        width: Number(newFolderWidth) || 0,
        height: Number(newFolderHeight) || 0
      });
      if (res.data?.status && res.data?.folder?.key) {
        invalidateSharedMediaConfig();
        const refreshed = await fetchSharedMediaConfig(true);
        if (refreshed) setMediaState(refreshed);
        setSelectedFolderOverride(res.data.folder.key);
        setNewFolderModalOpen(false);
        setNewFolderName('');
        setNewFolderLabel('');
        message.success(res.data.message);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការបង្កើតសាប់ហ្វូលឌ័រ');
    } finally {
      setCreatingFolder(false);
    }
  };

  const acceptAttr = isFileMode
    ? '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.rtf,.ppt,.pptx,.zip,.rar,image/*'
    : 'image/*';

  const availableFolders = useMemo(() => {
    const all = mediaState?.folders || [];
    if (isFileMode) {
      return all.filter((f) => f.allowedTypes === 'document' || f.allowedTypes === 'all' || f.key.startsWith('files'));
    }
    return all.filter((f) => f.allowedTypes === 'image' || f.allowedTypes === 'all');
  }, [mediaState, isFileMode]);

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return libraryFiles;
    return libraryFiles.filter((f) => f.name.toLowerCase().includes(q));
  }, [libraryFiles, librarySearch]);

  const paginatedLibrary = useMemo(() => {
    const start = (libraryPage - 1) * libraryPageSize;
    return filteredLibrary.slice(start, start + libraryPageSize);
  }, [filteredLibrary, libraryPage, libraryPageSize]);

  const handleSelectLibraryFile = (file) => {
    const isSelected = normalizedList.includes(file.url);
    if (multiple) {
      if (!isSelected) emitChange([...normalizedList, file.url]);
    } else {
      emitChange(file.url);
    }
    setLibraryOpen(false);
  };

  const libraryColumnOptions = [
    { label: '# ល.រ', value: 'index' },
    { label: 'រូបភាព / ឯកសារ', value: 'preview' },
    { label: 'ឈ្មោះឯកសារ', value: 'name' },
    { label: 'ប្រភេទ', value: 'type' },
    { label: 'ទំហំ', value: 'size' },
    { label: 'កាលបរិច្ឆេទកែប្រែ', value: 'modifiedAt' },
    { label: 'ជ្រើសរើស', value: 'action' }
  ];

  const allLibraryColumns = useMemo(
    () => [
      {
        key: 'index',
        title: '#',
        width: 56,
        align: 'center',
        render: (_, __, idx) => (
          <span style={{ color: adminTheme.subtext, fontSize: 12 }}>
            {(libraryPage - 1) * libraryPageSize + idx + 1}
          </span>
        )
      },
      {
        key: 'preview',
        title: 'រូបភាព',
        width: 76,
        align: 'center',
        render: (_, record) =>
          record.isImage && !isFileMode ? (
            <img
              src={record.url}
              alt={record.name}
              loading="lazy"
              style={{
                width: 44,
                height: 44,
                objectFit: 'contain',
                borderRadius: 6,
                background: adminTheme.cardMuted,
                border: `1px solid ${adminTheme.border}`,
                padding: 2
              }}
            />
          ) : (
            <div style={{ fontSize: 22 }}>{getFileIcon(record.name)}</div>
          )
      },
      {
        key: 'name',
        title: 'ឈ្មោះឯកសារ',
        dataIndex: 'name',
        ellipsis: true,
        sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
        render: (name, record) => {
          const isSelected = normalizedList.includes(record.url);
          return (
            <Space size={6} style={{ maxWidth: '100%' }}>
              <span style={{ fontWeight: 600, fontSize: 12.5, color: adminTheme.text }}>{name}</span>
              {isSelected && (
                <Tag color="blue" style={{ margin: 0, fontSize: 10.5 }}>
                  បានជ្រើស
                </Tag>
              )}
            </Space>
          );
        }
      },
      {
        key: 'type',
        title: 'ប្រភេទ',
        dataIndex: 'ext',
        width: 88,
        align: 'center',
        render: (ext, record) => (
          <Tag style={{ margin: 0, fontSize: 11 }}>
            {(ext || '').replace('.', '').toUpperCase() || (record.isImage ? 'IMAGE' : 'FILE')}
          </Tag>
        )
      },
      {
        key: 'size',
        title: 'ទំហំ',
        dataIndex: 'size',
        width: 96,
        sorter: (a, b) => (a.size || 0) - (b.size || 0),
        render: (size) => (
          <span style={{ fontSize: 12, color: adminTheme.subtext }}>{formatBytes(size)}</span>
        )
      },
      {
        key: 'modifiedAt',
        title: 'កាលបរិច្ឆេទ',
        dataIndex: 'modifiedAt',
        width: 155,
        sorter: (a, b) => new Date(a.modifiedAt || 0) - new Date(b.modifiedAt || 0),
        render: (val) => (
          <span style={{ fontSize: 11.5, color: adminTheme.subtext }}>
            {val ? new Date(val).toLocaleString() : '-'}
          </span>
        )
      },
      {
        key: 'action',
        title: 'សកម្មភាព',
        width: 105,
        align: 'center',
        fixed: 'right',
        render: (_, record) => {
          const isSelected = normalizedList.includes(record.url);
          return (
            <Button
              size="small"
              type={isSelected ? 'default' : 'primary'}
              icon={isSelected ? <CheckCircleFilled /> : undefined}
              onClick={(e) => {
                e.stopPropagation();
                handleSelectLibraryFile(record);
              }}
            >
              {isSelected ? 'បានជ្រើស' : 'ជ្រើសរើស'}
            </Button>
          );
        }
      }
    ],
    [adminTheme, isFileMode, libraryPage, libraryPageSize, normalizedList]
  );

  const visibleLibraryColumns = useMemo(
    () => allLibraryColumns.filter((col) => libraryVisibleCols.includes(col.key)),
    [allLibraryColumns, libraryVisibleCols]
  );

  const primaryUrl = normalizedList[0] || '';

  return (
    <div style={{ width: '100%' }}>
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptAttr}
        multiple={multiple}
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
        disabled={disabled}
      />

      {/* Top Folder Governance Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 6,
          marginBottom: 6
        }}
      >
        <Space size={4} wrap>
          <Tag
            color={isFileMode ? 'purple' : 'blue'}
            style={{ margin: 0, borderRadius: 6, fontSize: 11, fontWeight: 600 }}
          >
            📁 assets/{activeFolder}
          </Tag>
          {!isFileMode && folderPreset?.width > 0 && folderPreset?.height > 0 && (
            <Tag style={{ margin: 0, borderRadius: 6, fontSize: 10.5 }}>
              {folderPreset.width}×{folderPreset.height}px
            </Tag>
          )}
        </Space>

        {isOwner && (
          <Space size={4}>
            {availableFolders.length > 1 && (
              <Select
                size="small"
                value={activeFolder}
                onChange={(val) => setSelectedFolderOverride(val)}
                style={{ minWidth: 125, fontSize: 11 }}
                popupMatchSelectWidth={false}
                options={availableFolders.map((f) => ({
                  value: f.key,
                  label: `assets/${f.key}`
                }))}
              />
            )}
            <Tooltip title="បង្កើត Subfolder ថ្មីក្នុង assets (Owner)">
              <Button
                size="small"
                type="dashed"
                icon={<FolderAddOutlined />}
                onClick={() => {
                  setNewFolderParent(isFileMode ? 'files' : '');
                  setNewFolderWidth(folderPreset?.width || 0);
                  setNewFolderHeight(folderPreset?.height || 0);
                  setNewFolderModalOpen(true);
                }}
              />
            </Tooltip>
            <Tooltip title="ការកំណត់ផ្នែករូបភាព និងហ្វូលឌ័រ assets (Owner Settings)">
              <Button
                size="small"
                type="text"
                icon={<SettingOutlined style={{ color: '#2563eb' }} />}
                onClick={() => navigate('/admins/settings/media-assets')}
              />
            </Tooltip>
          </Space>
        )}
      </div>

      {/* Action Buttons Row (Browse Computer + Choose from assets Folder + Owner Crop) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <Button
          type="primary"
          size={compact ? 'small' : 'middle'}
          icon={<UploadOutlined />}
          loading={uploading}
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          style={{ fontWeight: 600, borderRadius: 7 }}
        >
          {buttonText || (isFileMode ? 'Browse ឯកសារពីកុំព្យូទ័រ...' : 'Browse រូបភាពពីកុំព្យូទ័រ...')}
        </Button>

        <Button
          size={compact ? 'small' : 'middle'}
          icon={<FolderOpenOutlined />}
          disabled={disabled}
          onClick={handleOpenLibrary}
          style={{ borderRadius: 7 }}
        >
          ជ្រើសពី assets
        </Button>

        {!isFileMode && !multiple && primaryUrl && canUserCrop && (
          <Button
            size={compact ? 'small' : 'middle'}
            icon={<ScissorOutlined />}
            disabled={disabled}
            onClick={() => handleOpenCropExisting(primaryUrl, 0)}
            style={{ borderRadius: 7, borderColor: '#2563eb', color: '#2563eb', fontWeight: 600 }}
          >
            កាត់ទំហំ (Crop)
          </Button>
        )}

        {!multiple && primaryUrl && (
          <Button
            danger
            size={compact ? 'small' : 'middle'}
            icon={<DeleteOutlined />}
            disabled={disabled}
            onClick={() => emitChange('')}
            style={{ borderRadius: 7 }}
          />
        )}
      </div>

      {/* Preview / Dropzone Area */}
      {isFileMode ? (
        // DOCUMENT / CONTRACT / FILE MODE
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          style={{
            border: `1.5px dashed ${dragOver ? '#2563eb' : adminTheme.border}`,
            borderRadius: 10,
            padding: 10,
            background: dragOver ? 'rgba(37,99,235,0.06)' : adminTheme.cardMuted,
            transition: 'all 0.2s'
          }}
        >
          {normalizedList.length === 0 ? (
            <div
              onClick={() => !disabled && fileInputRef.current?.click()}
              style={{ textAlign: 'center', padding: '10px 6px', cursor: disabled ? 'not-allowed' : 'pointer', color: adminTheme.subtext, fontSize: 12 }}
            >
              ទាញដាក់ឯកសារទីនេះ ឬចុច <strong>Browse</strong> ពីកុំព្យូទ័រ (PDF, Word, Excel, កិច្ចសន្យា, រូបភាព)
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {normalizedList.map((fileUrl, idx) => {
                const cleanName = String(fileUrl).split('?')[0].split('/').pop() || 'document';
                return (
                  <div
                    key={`${fileUrl}_${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: adminTheme.card,
                      border: `1px solid ${adminTheme.border}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      {getFileIcon(cleanName)}
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 12.5,
                            color: adminTheme.text,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: 260
                          }}
                        >
                          {cleanName}
                        </div>
                        <div style={{ fontSize: 11, color: adminTheme.subtext, fontFamily: 'monospace' }}>
                          {fileUrl}
                        </div>
                      </div>
                    </div>
                    <Space size={4}>
                      <Button
                        size="small"
                        type="link"
                        icon={<EyeOutlined />}
                        href={resolveDisplaySrc(fileUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        មើល
                      </Button>
                      <Button
                        size="small"
                        danger
                        type="text"
                        icon={<DeleteOutlined />}
                        onClick={() => {
                          if (multiple) {
                            emitChange(normalizedList.filter((_, i) => i !== idx));
                          } else {
                            emitChange('');
                          }
                        }}
                      />
                    </Space>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : multiple ? (
        // MULTI-IMAGE GALLERY MODE
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          style={{
            border: `1.5px dashed ${dragOver ? '#2563eb' : adminTheme.border}`,
            borderRadius: 10,
            padding: 8,
            background: adminTheme.cardMuted,
            minHeight: 92
          }}
        >
          {normalizedList.length === 0 ? (
            <div
              onClick={() => !disabled && fileInputRef.current?.click()}
              style={{
                height: 76,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: adminTheme.subtext,
                fontSize: 12
              }}
            >
              ចុច Browse ឬទាញរូបភាពជាច្រើនដាក់ចូលក្នុង assets/{activeFolder}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))', gap: 8 }}>
              {normalizedList.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl}_${idx}`}
                  style={{
                    position: 'relative',
                    height: 78,
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: `1px solid ${adminTheme.border}`,
                    background: adminTheme.card
                  }}
                >
                  <img
                    src={resolveDisplaySrc(imgUrl)}
                    alt={`Gallery ${idx + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/assets/uploads/no_image.png';
                    }}
                  />
                  <div style={{ position: 'absolute', top: 3, right: 3, display: 'flex', gap: 3 }}>
                    {canUserCrop && (
                      <Button
                        size="small"
                        type="primary"
                        shape="circle"
                        icon={<ScissorOutlined style={{ fontSize: 11 }} />}
                        style={{ width: 22, height: 22, minWidth: 22 }}
                        onClick={() => handleOpenCropExisting(imgUrl, idx)}
                      />
                    )}
                    <Button
                      size="small"
                      type="primary"
                      danger
                      shape="circle"
                      icon={<DeleteOutlined style={{ fontSize: 11 }} />}
                      style={{ width: 22, height: 22, minWidth: 22 }}
                      onClick={() => emitChange(normalizedList.filter((_, i) => i !== idx))}
                    />
                  </div>
                </div>
              ))}
              <div
                onClick={() => !disabled && fileInputRef.current?.click()}
                style={{
                  height: 78,
                  borderRadius: 8,
                  border: `1px dashed ${adminTheme.border}`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: adminTheme.subtext,
                  fontSize: 11
                }}
              >
                <PlusOutlined />
                <span>បន្ថែម</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        // SINGLE IMAGE PREVIEW DROPZONE
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!primaryUrl && !disabled) fileInputRef.current?.click();
          }}
          style={{
            width: '100%',
            height: previewHeight,
            borderRadius: 10,
            border: `1.5px dashed ${dragOver ? '#2563eb' : adminTheme.border}`,
            background: dragOver ? 'rgba(37,99,235,0.06)' : adminTheme.cardMuted,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            position: 'relative',
            cursor: !primaryUrl && !disabled ? 'pointer' : 'default',
            transition: 'all 0.2s'
          }}
        >
          {primaryUrl ? (
            <>
              <img
                src={resolveDisplaySrc(primaryUrl)}
                alt="Uploaded Asset"
                style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 4 }}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/assets/uploads/no_image.png';
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: 4,
                  left: 6,
                  right: 6,
                  background: 'rgba(15, 23, 42, 0.72)',
                  color: '#f8fafc',
                  fontSize: 10.5,
                  padding: '2px 8px',
                  borderRadius: 6,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontFamily: 'monospace'
                }}
              >
                {primaryUrl}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', color: adminTheme.subtext, padding: '0 12px' }}>
              <UploadOutlined style={{ fontSize: 22, marginBottom: 4, display: 'block', color: '#2563eb' }} />
              <div style={{ fontSize: 12, fontWeight: 500 }}>
                ចុច Browse ឬទាញរូបភាពពីកុំព្យូទ័រដាក់ទីនេះ
              </div>
              {helperText && (
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>{helperText}</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODAL 1: CHOOSE EXISTING ASSET FROM c:\AuraSupply\assets\<activeFolder>
         ===================================================================== */}
      <Modal
        open={libraryOpen}
        onCancel={() => setLibraryOpen(false)}
        footer={null}
        width={920}
        style={{ maxWidth: 'calc(100vw - 24px)' }}
        centered
        title={
          <Space>
            <FolderOpenOutlined style={{ color: '#2563eb' }} />
            <span>ជ្រើសរើសឯកសារពីហ្វូលឌ័រ assets/{activeFolder}</span>
            <Tag color="blue" style={{ margin: 0 }}>
              {filteredLibrary.length} ឯកសារ
            </Tag>
          </Space>
        }
      >
        <div
          style={{
            marginBottom: 12,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8
          }}
        >
          <Input.Search
            placeholder="ស្វែងរកឈ្មោះឯកសារ..."
            allowClear
            value={librarySearch}
            onChange={(e) => {
              setLibrarySearch(e.target.value);
              setLibraryPage(1);
            }}
            style={{ width: 240 }}
          />
          <Space wrap size={8}>
            <Segmented
              value={libraryViewMode}
              onChange={(val) => setLibraryViewMode(val)}
              options={[
                { value: 'table', icon: <TableOutlined />, label: 'Table' },
                { value: 'grid', icon: <AppstoreOutlined />, label: 'Grid' }
              ]}
            />
            <Select
              value={libraryPageSize}
              onChange={(val) => {
                setLibraryPageSize(val);
                setLibraryPage(1);
              }}
              style={{ width: 125 }}
              options={[
                { value: 10, label: '10 / ទំព័រ' },
                { value: 20, label: '20 / ទំព័រ' },
                { value: 50, label: '50 / ទំព័រ' },
                { value: 100, label: '100 / ទំព័រ' },
                { value: 200, label: '200 / ទំព័រ' },
                { value: 500, label: '500 / ទំព័រ' }
              ]}
            />
            {libraryViewMode === 'table' && (
              <Popover
                trigger="click"
                placement="bottomRight"
                title="គ្រប់គ្រងការបង្ហាញ Column"
                content={
                  <Checkbox.Group
                    value={libraryVisibleCols}
                    onChange={(vals) => {
                      if (vals.length > 0) setLibraryVisibleCols(vals);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                    options={libraryColumnOptions}
                  />
                }
              >
                <Button icon={<ControlOutlined />}>
                  Columns ({libraryVisibleCols.length})
                </Button>
              </Popover>
            )}
            <Button type="primary" icon={<UploadOutlined />} onClick={() => fileInputRef.current?.click()}>
              Browse ថ្មីពីកុំព្យូទ័រ
            </Button>
          </Space>
        </div>

        <Spin spinning={libraryLoading}>
          {filteredLibrary.length === 0 ? (
            <Empty description={`មិនទាន់មានឯកសារក្នុង assets/${activeFolder} នៅឡើយទេ`} />
          ) : libraryViewMode === 'table' ? (
            <Table
              size="small"
              rowKey={(record) => record.url}
              columns={visibleLibraryColumns}
              dataSource={filteredLibrary}
              scroll={{ x: 'max-content', y: 360 }}
              onRow={(record) => ({
                onClick: () => handleSelectLibraryFile(record),
                style: { cursor: 'pointer' }
              })}
              pagination={{
                current: libraryPage,
                pageSize: libraryPageSize,
                total: filteredLibrary.length,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100', '200', '500'],
                showQuickJumper: true,
                showTotal: (total, range) => `${range[0]}-${range[1]} នៃ ${total} ឯកសារ`,
                onChange: (page, size) => {
                  setLibraryPage(page);
                  if (size !== libraryPageSize) setLibraryPageSize(size);
                }
              }}
            />
          ) : (
            <div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isFileMode ? '1fr' : 'repeat(auto-fill, minmax(128px, 1fr))',
                  gap: 10,
                  maxHeight: 360,
                  overflowY: 'auto',
                  padding: 4
                }}
              >
                {paginatedLibrary.map((file) => {
                  const isSelected = normalizedList.includes(file.url);
                  return isFileMode ? (
                    <div
                      key={file.url}
                      onClick={() => handleSelectLibraryFile(file)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: isSelected ? '2px solid #2563eb' : `1px solid ${adminTheme.border}`,
                        background: adminTheme.card,
                        cursor: 'pointer'
                      }}
                    >
                      <Space>
                        {getFileIcon(file.name)}
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13, color: adminTheme.text }}>{file.name}</div>
                          <div style={{ fontSize: 11, color: adminTheme.subtext }}>{formatBytes(file.size)}</div>
                        </div>
                      </Space>
                      {isSelected && <CheckCircleFilled style={{ color: '#2563eb' }} />}
                    </div>
                  ) : (
                    <div
                      key={file.url}
                      onClick={() => handleSelectLibraryFile(file)}
                      style={{
                        borderRadius: 10,
                        border: isSelected ? '2px solid #2563eb' : `1px solid ${adminTheme.border}`,
                        background: adminTheme.card,
                        overflow: 'hidden',
                        cursor: 'pointer',
                        position: 'relative'
                      }}
                    >
                      <div style={{ height: 96, background: adminTheme.cardMuted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img
                          src={file.url}
                          alt={file.name}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 4 }}
                        />
                      </div>
                      <div style={{ padding: '6px 8px' }}>
                        <div
                          style={{
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: adminTheme.text,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {file.name}
                        </div>
                        <div style={{ fontSize: 10.5, color: adminTheme.subtext }}>{formatBytes(file.size)}</div>
                      </div>
                      {isSelected && (
                        <CheckCircleFilled
                          style={{ position: 'absolute', top: 6, right: 6, color: '#2563eb', fontSize: 16 }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <Pagination
                  size="small"
                  current={libraryPage}
                  pageSize={libraryPageSize}
                  total={filteredLibrary.length}
                  showSizeChanger
                  pageSizeOptions={['10', '20', '50', '100', '200', '500']}
                  showQuickJumper
                  showTotal={(total, range) => `${range[0]}-${range[1]} នៃ ${total} ឯកសារ`}
                  onChange={(page, size) => {
                    setLibraryPage(page);
                    if (size !== libraryPageSize) setLibraryPageSize(size);
                  }}
                />
              </div>
            </div>
          )}
        </Spin>
      </Modal>

      {/* =====================================================================
          MODAL 2: OWNER IMAGE CROP & RESIZE MODAL
         ===================================================================== */}
      {canUserCrop && (
        <AuraImageCropperModal
          open={cropModalOpen}
          onCancel={() => setCropModalOpen(false)}
          imageSrc={cropSourceUrl}
          initialWidth={folderPreset?.width || 800}
          initialHeight={folderPreset?.height || 800}
          initialAspect={folderPreset?.aspectRatio || 'free'}
          folder={activeFolder}
          allowOverwrite={cropAllowOverwrite}
          targetFilename={cropTargetFilename}
          defaultQuality={mediaState?.config?.defaultImageQuality || 0.92}
          onCropComplete={handleCropSaved}
        />
      )}

      {/* =====================================================================
          MODAL 3: OWNER QUICK CREATE SUBFOLDER INSIDE c:\AuraSupply\assets
         ===================================================================== */}
      {isOwner && (
        <Modal
          open={newFolderModalOpen}
          onCancel={() => setNewFolderModalOpen(false)}
          onOk={handleCreateSubfolder}
          confirmLoading={creatingFolder}
          okText="បង្កើត Subfolder"
          cancelText="បោះបង់"
          centered
          width={480}
          title={
            <Space>
              <FolderAddOutlined style={{ color: '#2563eb' }} />
              <span>បង្កើត Subfolder ថ្មីក្នុង assets/ (Owner)</span>
            </Space>
          }
        >
          <Space direction="vertical" size={12} style={{ width: '100%', marginTop: 8 }}>
            <div>
              <Text strong style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>
                ទីតាំងមេ (Parent Folder ក្នុង assets)
              </Text>
              <Select
                value={newFolderParent}
                onChange={setNewFolderParent}
                style={{ width: '100%' }}
                options={[
                  { value: '', label: 'assets/ (Root Subfolder)' },
                  { value: 'logos', label: 'assets/logos/...' },
                  { value: 'products', label: 'assets/products/...' },
                  { value: 'banners', label: 'assets/banners/...' },
                  { value: 'files', label: 'assets/files/...' }
                ]}
              />
            </div>

            <div>
              <Text strong style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>
                ឈ្មោះហ្វូលឌ័រ (Folder Key - អក្សរឡាតាំង) *
              </Text>
              <Input
                placeholder="ឧ. invoices_2026 ឬ brand_logos"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
              />
            </div>

            <div>
              <Text strong style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>
                ឈ្មោះបង្ហាញ (Display Label)
              </Text>
              <Input
                placeholder="ឧ. វិក្កយបត្រឆ្នាំ ២០២៦ ឬ ឡូហ្គោសាខា"
                value={newFolderLabel}
                onChange={(e) => setNewFolderLabel(e.target.value)}
              />
            </div>

            {!isFileMode && (
              <Row gutter={12}>
                <Col span={12}>
                  <Text style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>ទទឹងស្តង់ដារ (Width px)</Text>
                  <InputNumber min={0} max={4096} value={newFolderWidth} onChange={setNewFolderWidth} style={{ width: '100%' }} />
                </Col>
                <Col span={12}>
                  <Text style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>កម្ពស់ស្តង់ដារ (Height px)</Text>
                  <InputNumber min={0} max={4096} value={newFolderHeight} onChange={setNewFolderHeight} style={{ width: '100%' }} />
                </Col>
              </Row>
            )}
          </Space>
        </Modal>
      )}
    </div>
  );
};

export default AuraAssetUploader;
