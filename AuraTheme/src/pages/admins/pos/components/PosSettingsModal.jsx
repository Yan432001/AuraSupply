import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Form,
  Input,
  Select,
  Switch,
  Divider,
  message,
} from 'antd';
import { SettingOutlined, SaveOutlined } from '@ant-design/icons';
import axios from 'axios';

const PosSettingsModal = ({
  visible,
  onClose,
  posSettingsData,
  onSaveSettings,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && posSettingsData) {
      const pType = posSettingsData.pos_type || 'table';
      const isHosp = pType !== 'pos';
      form.setFieldsValue({
        ...posSettingsData,
        pos_type: pType,
        pos_has_table: posSettingsData.pos_has_table !== undefined ? Boolean(Number(posSettingsData.pos_has_table)) : isHosp,
        pos_has_room: posSettingsData.pos_has_room !== undefined ? Boolean(Number(posSettingsData.pos_has_room)) : isHosp,
        pos_has_emenu: posSettingsData.pos_has_emenu !== undefined ? Boolean(Number(posSettingsData.pos_has_emenu)) : true,
        pos_has_kitchen: posSettingsData.pos_has_kitchen !== undefined ? Boolean(Number(posSettingsData.pos_has_kitchen)) : isHosp,
      });
    }
  }, [visible, posSettingsData, form]);

  const handleFinish = async (values) => {
    setSaving(true);
    try {
      if (onSaveSettings) {
        await onSaveSettings(values);
      }
      message.success('POS Settings updated successfully');
      onClose();
    } catch (err) {
      message.error('Failed saving settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(600px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-responsive-modal"
    >
      <div className="pos-modal-header">
        <div className="pos-modal-header-main">
          <div
            className="pos-modal-header-icon"
            style={{ background: 'rgba(47, 111, 237, 0.1)', color: '#2F6FED' }}
          >
            <SettingOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              POS Terminal Settings
            </div>
            <div className="pos-modal-header-sub">
              Exchange rates, hardware receipt configurations, sound effects, and defaults
            </div>
          </div>
        </div>
      </div>

      <Form
        form={form}
        layout="vertical"
        initialValues={posSettingsData}
        onFinish={handleFinish}
      >
        <Form.Item label="POS Operation Mode (ប្រភេទ POS)" name="pos_type">
          <Select
            onChange={(val) => {
              if (val === 'pos') {
                form.setFieldsValue({ pos_has_table: false, pos_has_room: false, pos_has_emenu: false, pos_has_kitchen: false });
              } else if (val === 'table') {
                form.setFieldsValue({ pos_has_table: true, pos_has_room: false, pos_has_emenu: true, pos_has_kitchen: true });
              } else if (val === 'room') {
                form.setFieldsValue({ pos_has_table: false, pos_has_room: true, pos_has_emenu: true, pos_has_kitchen: true });
              } else if (val === 'hybrid') {
                form.setFieldsValue({ pos_has_table: true, pos_has_room: true, pos_has_emenu: true, pos_has_kitchen: true });
              }
            }}
            options={[
              { label: '🏪 Quick Retail & Counter POS (លក់រហ័ស)', value: 'pos' },
              { label: '🍽️ Restaurant & Dine-In Table Service (ភោជនីយដ្ឋាន / តុ)', value: 'table' },
              { label: '🏨 Hospitality & Room Service (បន្ទប់ស្នាក់នៅ)', value: 'room' },
              { label: '🏬 Mixed Mart + Restaurant / Rooms (ហាងចម្រុះ)', value: 'hybrid' },
            ]}
          />
        </Form.Item>

        <div className="pos-modal-form-grid-4" style={{ marginBottom: 12 }}>
          <Form.Item label="Tables" name="pos_has_table" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Switch size="small" />
          </Form.Item>
          <Form.Item label="Rooms / KTV" name="pos_has_room" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Switch size="small" />
          </Form.Item>
          <Form.Item label="e-Menu QR" name="pos_has_emenu" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Switch size="small" />
          </Form.Item>
          <Form.Item label="KDS Kitchen" name="pos_has_kitchen" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Switch size="small" />
          </Form.Item>
        </div>

        <div className="pos-modal-form-grid-2">
          <Form.Item label="USD / KHR Exchange Rate" name="exchange_rate">
            <Input type="number" step="50" prefix="៛" placeholder="4200" />
          </Form.Item>

          <Form.Item label="Default Warehouse" name="default_warehouse">
            <Select
              options={[
                { label: 'HQ Warehouse', value: 'HQ Warehouse' },
                { label: 'Branch 1', value: 'Branch 1' },
                { label: 'Main Store', value: 'Main Store' },
              ]}
            />
          </Form.Item>
        </div>

        <div className="pos-modal-form-grid-2">
          <Form.Item label="Default Customer" name="default_customer">
            <Input placeholder="General Customer" />
          </Form.Item>

          <Form.Item label="Default Receipt Format" name="receipt_width">
            <Select
              options={[
                { label: 'Dual Currency 80mm ($ + ៛)', value: 'dual_currency' },
                { label: 'Standard 80mm ($)', value: '80mm' },
                { label: 'Tri-Currency 80mm ($ + ៛ + ฿)', value: 'tri_currency' },
                { label: 'Compact 58mm Mobile', value: '58mm' },
              ]}
            />
          </Form.Item>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Auto Print Receipt on Sale Finalize</div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>Automatically trigger thermal printer upon completing sale</div>
            </div>
            <Form.Item name="auto_print" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Audio Beep Feedback</div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>Play sound on barcode scan, error, and payment success</div>
            </div>
            <Form.Item name="sound_effects" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <Button onClick={onClose} style={{ marginRight: 8, borderRadius: 10 }}>
            Cancel
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            icon={<SaveOutlined />}
            loading={saving}
            style={{ borderRadius: 10, background: '#2F6FED', borderColor: '#2F6FED', fontWeight: 700 }}
          >
            Save Settings
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default PosSettingsModal;
