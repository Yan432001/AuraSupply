import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Modal,
  Button,
  Slider,
  InputNumber,
  Select,
  Space,
  Row,
  Col,
  Typography,
  Tag,
  Segmented,
  Radio,
  message
} from 'antd';
import {
  ScissorOutlined,
  RotateLeftOutlined,
  RotateRightOutlined,
  SwapOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
  ReloadOutlined,
  CheckOutlined
} from '@ant-design/icons';
import { useAdminTheme } from '../../hooks/useAdminTheme';

const { Text } = Typography;

const ASPECT_PRESETS = [
  { label: 'Free (សេរី)', value: 'free', ratio: null, w: 800, h: 600 },
  { label: 'Logo (400×160)', value: 'logo', ratio: 400 / 160, w: 400, h: 160 },
  { label: '1:1 Product', value: '1:1', ratio: 1, w: 800, h: 800 },
  { label: '4:3 Standard', value: '4:3', ratio: 4 / 3, w: 1000, h: 750 },
  { label: '16:9 Banner', value: '16:9', ratio: 16 / 9, w: 1600, h: 900 },
  { label: 'Wide (1600×600)', value: '8:3', ratio: 1600 / 600, w: 1600, h: 600 },
  { label: 'Avatar (400×400)', value: 'avatar', ratio: 1, w: 400, h: 400 }
];

const AuraImageCropperModal = ({
  open,
  onCancel,
  imageSrc,
  initialWidth = 800,
  initialHeight = 800,
  initialAspect = 'free',
  folder = 'products',
  allowOverwrite = false,
  targetFilename = '',
  defaultQuality = 0.92,
  onCropComplete
}) => {
  const adminTheme = useAdminTheme();
  const previewCanvasRef = useRef(null);
  const imgObjRef = useRef(null);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });

  const [aspectKey, setAspectKey] = useState(initialAspect || 'free');
  const [outWidth, setOutWidth] = useState(initialWidth > 0 ? initialWidth : 800);
  const [outHeight, setOutHeight] = useState(initialHeight > 0 ? initialHeight : 800);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [outputFormat, setOutputFormat] = useState('image/png');
  const [saveMode, setSaveMode] = useState(allowOverwrite ? 'overwrite' : 'copy');
  const [saving, setSaving] = useState(false);

  const dragStateRef = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // Load source image into HTMLImageElement
  useEffect(() => {
    if (!open || !imageSrc) return;
    setImgLoaded(false);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgObjRef.current = img;
      const nw = img.naturalWidth || 800;
      const nh = img.naturalHeight || 800;
      setNaturalSize({ w: nw, h: nh });

      const initW = initialWidth > 0 ? initialWidth : nw;
      const initH = initialHeight > 0 ? initialHeight : nh;
      setOutWidth(initW);
      setOutHeight(initH);
      setAspectKey(initialAspect || 'free');
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setSaveMode(allowOverwrite ? 'overwrite' : 'copy');
      setImgLoaded(true);
    };
    img.onerror = () => {
      message.error('មិនអាចទាញយករូបភាពដើម្បីកាត់តម្រឹមបានទេ។');
    };
    img.src = imageSrc.startsWith('/assets/') && !imageSrc.includes('?')
      ? `${imageSrc}?t=${Date.now()}`
      : imageSrc;
  }, [open, imageSrc, initialWidth, initialHeight, initialAspect, allowOverwrite]);

  // Compute viewport frame dimensions inside 520x340 stage
  const getViewportBox = useCallback(() => {
    const stageW = 520;
    const stageH = 340;
    const pad = 28;
    const maxW = stageW - pad * 2;
    const maxH = stageH - pad * 2;
    const safeW = Math.max(16, Number(outWidth) || 800);
    const safeH = Math.max(16, Number(outHeight) || 800);
    const ratio = safeW / safeH;

    let boxW = maxW;
    let boxH = boxW / ratio;
    if (boxH > maxH) {
      boxH = maxH;
      boxW = boxH * ratio;
    }

    return {
      stageW,
      stageH,
      boxW,
      boxH,
      boxX: (stageW - boxW) / 2,
      boxY: (stageH - boxH) / 2
    };
  }, [outWidth, outHeight]);

  // Render live interactive preview canvas
  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = imgObjRef.current;
    if (!canvas || !img || !imgLoaded) return;

    const ctx = canvas.getContext('2d');
    const { stageW, stageH, boxW, boxH, boxX, boxY } = getViewportBox();
    canvas.width = stageW;
    canvas.height = stageH;

    // Clear stage background (checkerboard for transparency)
    ctx.fillStyle = adminTheme.isDark ? '#0f172a' : '#1e293b';
    ctx.fillRect(0, 0, stageW, stageH);

    // Checkerboard inside crop box
    const tile = 12;
    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, boxW, boxH);
    ctx.clip();
    for (let y = boxY; y < boxY + boxH; y += tile) {
      for (let x = boxX; x < boxX + boxW; x += tile) {
        const isEven = (Math.floor((x - boxX) / tile) + Math.floor((y - boxY) / tile)) % 2 === 0;
        ctx.fillStyle = isEven ? '#f8fafc' : '#e2e8f0';
        ctx.fillRect(x, y, tile, tile);
      }
    }
    ctx.restore();

    // Calculate base cover scale so image fills crop box at zoom=1
    const isRotated90 = Math.abs(rotation % 180) === 90;
    const effImgW = isRotated90 ? img.naturalHeight : img.naturalWidth;
    const effImgH = isRotated90 ? img.naturalWidth : img.naturalHeight;
    const baseScale = Math.max(boxW / effImgW, boxH / effImgH);
    const drawScale = baseScale * zoom;

    // Draw full image dimmed first
    const renderTransformedImage = () => {
      ctx.translate(stageW / 2 + pan.x, stageH / 2 + pan.y);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -drawScale : drawScale, flipV ? -drawScale : drawScale);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    };

    ctx.save();
    ctx.globalAlpha = 0.28;
    renderTransformedImage();
    ctx.restore();

    // Draw crisp image clipped inside crop frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, boxW, boxH);
    ctx.clip();
    renderTransformedImage();
    ctx.restore();

    // Draw crop border & rule-of-thirds grid
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boxX + boxW / 3, boxY);
    ctx.lineTo(boxX + boxW / 3, boxY + boxH);
    ctx.moveTo(boxX + (2 * boxW) / 3, boxY);
    ctx.lineTo(boxX + (2 * boxW) / 3, boxY + boxH);
    ctx.moveTo(boxX, boxY + boxH / 3);
    ctx.lineTo(boxX + boxW, boxY + boxH / 3);
    ctx.moveTo(boxX, boxY + (2 * boxH) / 3);
    ctx.lineTo(boxX + boxW, boxY + (2 * boxH) / 3);
    ctx.stroke();

    // Corner handles
    const hLen = 12;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    const corners = [
      [boxX, boxY, 1, 1],
      [boxX + boxW, boxY, -1, 1],
      [boxX, boxY + boxH, 1, -1],
      [boxX + boxW, boxY + boxH, -1, -1]
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * hLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * hLen, cy);
      ctx.stroke();
    });
    ctx.restore();
  }, [imgLoaded, getViewportBox, zoom, pan, rotation, flipH, flipV, adminTheme.isDark]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  const handlePointerDown = (e) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    dragStateRef.current = {
      dragging: true,
      startX: clientX,
      startY: clientY,
      origX: pan.x,
      origY: pan.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current.dragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const dx = clientX - dragStateRef.current.startX;
    const dy = clientY - dragStateRef.current.startY;
    setPan({
      x: dragStateRef.current.origX + dx,
      y: dragStateRef.current.origY + dy
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const handleAspectChange = (val) => {
    setAspectKey(val);
    const found = ASPECT_PRESETS.find((p) => p.value === val);
    if (found && found.ratio) {
      setOutWidth(found.w);
      setOutHeight(found.h);
    }
  };

  const handleWidthChange = (val) => {
    const w = Math.max(16, Math.min(4096, Number(val) || 100));
    setOutWidth(w);
    const found = ASPECT_PRESETS.find((p) => p.value === aspectKey);
    if (found && found.ratio) {
      setOutHeight(Math.max(16, Math.round(w / found.ratio)));
    }
  };

  const handleHeightChange = (val) => {
    const h = Math.max(16, Math.min(4096, Number(val) || 100));
    setOutHeight(h);
    const found = ASPECT_PRESETS.find((p) => p.value === aspectKey);
    if (found && found.ratio) {
      setOutWidth(Math.max(16, Math.round(h * found.ratio)));
    }
  };

  const handleConfirmCrop = async () => {
    const img = imgObjRef.current;
    if (!img || !imgLoaded) return;

    try {
      setSaving(true);
      const finalW = Math.max(16, Math.min(4096, Math.round(Number(outWidth) || 800)));
      const finalH = Math.max(16, Math.min(4096, Math.round(Number(outHeight) || 800)));

      const { boxW, boxH } = getViewportBox();
      const exportRatio = finalW / boxW;

      const isRotated90 = Math.abs(rotation % 180) === 90;
      const effImgW = isRotated90 ? img.naturalHeight : img.naturalWidth;
      const effImgH = isRotated90 ? img.naturalWidth : img.naturalHeight;
      const baseScale = Math.max(boxW / effImgW, boxH / effImgH);
      const finalScale = baseScale * zoom * exportRatio;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = finalW;
      outCanvas.height = finalH;
      const outCtx = outCanvas.getContext('2d');

      if (outputFormat === 'image/jpeg') {
        outCtx.fillStyle = '#ffffff';
        outCtx.fillRect(0, 0, finalW, finalH);
      }

      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';

      outCtx.save();
      outCtx.translate(finalW / 2 + pan.x * exportRatio, finalH / 2 + pan.y * exportRatio);
      outCtx.rotate((rotation * Math.PI) / 180);
      outCtx.scale(flipH ? -finalScale : finalScale, flipV ? -finalScale : finalScale);
      outCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      outCtx.restore();

      const dataUrl = outCanvas.toDataURL(outputFormat, defaultQuality || 0.92);
      await onCropComplete({
        dataUrl,
        width: finalW,
        height: finalH,
        format: outputFormat,
        saveMode
      });
    } catch (err) {
      console.error('Crop error:', err);
      message.error(err.message || 'បរាជ័យក្នុងការកាត់តម្រឹមរូបភាព');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={720}
      centered
      destroyOnHidden
      title={
        <Space>
          <ScissorOutlined style={{ color: '#2563eb' }} />
          <span>កាត់តម្រឹម និងកំណត់ទំហំរូបភាព (Owner Image Crop &amp; Resize)</span>
          <Tag color="blue" style={{ marginLeft: 4 }}>assets/{folder}</Tag>
        </Space>
      }
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setRotation(0);
              setFlipH(false);
              setFlipV(false);
            }}
          >
            កំណត់ដើមវិញ (Reset)
          </Button>
          <Space>
            <Button onClick={onCancel}>បោះបង់</Button>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              loading={saving}
              onClick={handleConfirmCrop}
              style={{ background: '#2563eb', borderColor: '#2563eb', fontWeight: 600 }}
            >
              កាត់ និងរក្សាទុក ({outWidth}×{outHeight}px)
            </Button>
          </Space>
        </div>
      }
    >
      <div style={{ marginTop: 8 }}>
        {/* Interactive Canvas Stage */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            background: '#0f172a',
            borderRadius: 10,
            padding: 8,
            marginBottom: 14,
            cursor: 'grab',
            userSelect: 'none',
            touchAction: 'none'
          }}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
        >
          <canvas
            ref={previewCanvasRef}
            style={{ maxWidth: '100%', height: 'auto', borderRadius: 6 }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <Text style={{ fontSize: 12, color: adminTheme.subtext }}>
            ទាញរូបភាពដើម្បីតម្រឹមទីតាំង • ទំហំដើម: <strong>{naturalSize.w}×{naturalSize.h}px</strong>
          </Text>
          <Space size={6}>
            <Button size="small" icon={<RotateLeftOutlined />} onClick={() => setRotation((r) => (r - 90) % 360)}>
              -90°
            </Button>
            <Button size="small" icon={<RotateRightOutlined />} onClick={() => setRotation((r) => (r + 90) % 360)}>
              +90°
            </Button>
            <Button size="small" icon={<SwapOutlined />} onClick={() => setFlipH((v) => !v)}>
              ឆ្លុះឆ្វេង-ស្តាំ
            </Button>
            <Button
              size="small"
              icon={<SwapOutlined style={{ transform: 'rotate(90deg)' }} />}
              onClick={() => setFlipV((v) => !v)}
            >
              ឆ្លុះលើ-ក្រោម
            </Button>
          </Space>
        </div>

        {/* Zoom Slider */}
        <Row gutter={16} align="middle" style={{ marginBottom: 12 }}>
          <Col span={4}>
            <Text strong style={{ fontSize: 12.5, color: adminTheme.text }}>
              ពង្រីក (Zoom):
            </Text>
          </Col>
          <Col span={16}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ZoomOutOutlined style={{ color: adminTheme.subtext }} />
              <Slider
                style={{ flex: 1, margin: 0 }}
                min={0.4}
                max={4}
                step={0.05}
                value={zoom}
                onChange={setZoom}
              />
              <ZoomInOutlined style={{ color: adminTheme.subtext }} />
            </div>
          </Col>
          <Col span={4} style={{ textAlign: 'right' }}>
            <Tag color="geekblue">{Math.round(zoom * 100)}%</Tag>
          </Col>
        </Row>

        {/* Aspect Ratio Presets */}
        <div style={{ marginBottom: 12 }}>
          <Text strong style={{ fontSize: 12.5, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
            សមាមាត្ររូបភាព (Aspect Ratio Preset):
          </Text>
          <Segmented
            block
            size="small"
            value={aspectKey}
            onChange={handleAspectChange}
            options={ASPECT_PRESETS.map((p) => ({ label: p.label, value: p.value }))}
          />
        </div>

        {/* Exact Pixel Dimensions & Format */}
        <Row gutter={12} align="middle">
          <Col xs={12} sm={7}>
            <Text style={{ fontSize: 12, color: adminTheme.subtext, display: 'block', marginBottom: 4 }}>
              ទទឹង (Width px)
            </Text>
            <InputNumber
              min={16}
              max={4096}
              value={outWidth}
              onChange={handleWidthChange}
              style={{ width: '100%' }}
              addonAfter="px"
            />
          </Col>
          <Col xs={12} sm={7}>
            <Text style={{ fontSize: 12, color: adminTheme.subtext, display: 'block', marginBottom: 4 }}>
              កម្ពស់ (Height px)
            </Text>
            <InputNumber
              min={16}
              max={4096}
              value={outHeight}
              onChange={handleHeightChange}
              style={{ width: '100%' }}
              addonAfter="px"
            />
          </Col>
          <Col xs={24} sm={10}>
            <Text style={{ fontSize: 12, color: adminTheme.subtext, display: 'block', marginBottom: 4 }}>
              ប្រភេទរូបភាព (Format)
            </Text>
            <Select value={outputFormat} onChange={setOutputFormat} style={{ width: '100%' }}>
              <Select.Option value="image/png">PNG (ច្បាស់ និងរក្សាផ្ទៃថ្លា)</Select.Option>
              <Select.Option value="image/webp">WEBP (ទំហំតូចលឿន)</Select.Option>
              <Select.Option value="image/jpeg">JPG (រូបថតស្តង់ដារ)</Select.Option>
            </Select>
          </Col>
        </Row>

        {allowOverwrite && targetFilename && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${adminTheme.border}` }}>
            <Radio.Group value={saveMode} onChange={(e) => setSaveMode(e.target.value)}>
              <Radio value="overwrite">ជំនួសលើរូបភាពចាស់ ({targetFilename})</Radio>
              <Radio value="copy">រក្សាទុកជារូបភាពថ្មីក្នុង assets/{folder}</Radio>
            </Radio.Group>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default AuraImageCropperModal;
