import React, { useState } from 'react';
import { Bell, Plus, Trash2, Edit2, ToggleLeft, ToggleRight, Webhook, Monitor } from 'lucide-react';
import Card from '../shared/Card';
import Modal from '../shared/Modal';
import Badge from '../shared/Badge';

const MOCK_ALERTS = [
  { _id: 'a1', name: 'High Error Rate', description: 'Alert when error rate exceeds 5%', condition: { type: 'error_rate', threshold: 5, window: 300 }, action: { type: 'in_app', enabled: true }, status: 'active', triggerCount: 12 },
  { _id: 'a2', name: 'Payment Service Spike', description: 'Volume spike detection for payment service', condition: { type: 'volume_spike', threshold: 5, window: 600, source: 'payment-service' }, action: { type: 'webhook', webhookUrl: 'https://hooks.slack.com/...', enabled: true }, status: 'active', triggerCount: 3 },
  { _id: 'a3', name: 'Novel Error Pattern', description: 'Detect new error patterns never seen before', condition: { type: 'anomaly_score', threshold: 2.5, window: 900 }, action: { type: 'in_app', enabled: true }, status: 'triggered', triggerCount: 1 },
  { _id: 'a4', name: 'Auth Failures Monitor', description: 'Pattern match on authentication failures', condition: { type: 'pattern_match', threshold: 10, window: 300, pattern: 'authentication failed' }, action: { type: 'webhook', webhookUrl: 'https://hooks.slack.com/...', enabled: false }, status: 'paused', triggerCount: 28 },
];

const CONDITION_TYPES = [
  { value: 'error_rate', label: 'Error Rate', unit: '%' },
  { value: 'volume_spike', label: 'Volume Spike', unit: 'x multiplier' },
  { value: 'anomaly_score', label: 'Anomaly Score', unit: 'score' },
  { value: 'pattern_match', label: 'Pattern Match', unit: 'occurrences' },
];

export default function AlertConfig() {
  const [alerts, setAlerts] = useState(MOCK_ALERTS);
  const [showModal, setShowModal] = useState(false);
  const [editingAlert, setEditingAlert] = useState(null);
  const [form, setForm] = useState({
    name: '', description: '', conditionType: 'error_rate',
    threshold: 5, window: 300, pattern: '', source: '',
    actionType: 'in_app', webhookUrl: '', enabled: true,
  });

  const openCreate = () => {
    setEditingAlert(null);
    setForm({ name: '', description: '', conditionType: 'error_rate', threshold: 5, window: 300, pattern: '', source: '', actionType: 'in_app', webhookUrl: '', enabled: true });
    setShowModal(true);
  };

  const openEdit = (alert) => {
    setEditingAlert(alert);
    setForm({
      name: alert.name, description: alert.description,
      conditionType: alert.condition.type, threshold: alert.condition.threshold,
      window: alert.condition.window, pattern: alert.condition.pattern || '',
      source: alert.condition.source || '', actionType: alert.action.type,
      webhookUrl: alert.action.webhookUrl || '', enabled: alert.action.enabled,
    });
    setShowModal(true);
  };

  const handleSave = () => {
    const newAlert = {
      _id: editingAlert?._id || `a${Date.now()}`,
      name: form.name, description: form.description,
      condition: { type: form.conditionType, threshold: form.threshold, window: form.window, pattern: form.pattern || null, source: form.source || null },
      action: { type: form.actionType, webhookUrl: form.webhookUrl || null, enabled: form.enabled },
      status: 'active', triggerCount: editingAlert?.triggerCount || 0,
    };
    if (editingAlert) {
      setAlerts((prev) => prev.map((a) => a._id === editingAlert._id ? newAlert : a));
    } else {
      setAlerts((prev) => [newAlert, ...prev]);
    }
    setShowModal(false);
  };

  const toggleEnabled = (id) => {
    setAlerts((prev) => prev.map((a) => a._id === id ? { ...a, status: a.status === 'paused' ? 'active' : 'paused', action: { ...a.action, enabled: !a.action.enabled } } : a));
  };

  const deleteAlert = (id) => {
    setAlerts((prev) => prev.filter((a) => a._id !== id));
  };

  const statusColor = { active: 'var(--accent-green)', triggered: 'var(--accent-red)', paused: 'var(--text-muted)' };

  return (
    <div className="animate-fadeInUp" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 4 }}>Alert Rules</h2>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            Configure automated alerts for anomaly detection and threshold breaches
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Create Rule
        </button>
      </div>

      {/* Alert list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {alerts.map((alert, i) => (
          <div key={alert._id} className="glass-card" style={{
            padding: '16px 20px',
            animation: `fadeInUp ${200 + i * 60}ms ease-out both`,
            borderLeft: `3px solid ${statusColor[alert.status] || 'var(--text-muted)'}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>{alert.name}</span>
                  <span className={`badge ${alert.status === 'active' ? 'badge-success' : alert.status === 'triggered' ? 'badge-error' : 'badge-trace'}`}>
                    {alert.status}
                  </span>
                  {alert.action.type === 'webhook' && (
                    <Webhook size={14} style={{ color: 'var(--accent-cyan)' }} data-tooltip="Webhook configured" />
                  )}
                </div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {CONDITION_TYPES.find((c) => c.value === alert.condition.type)?.label} ≥ {alert.condition.threshold} · {Math.round(alert.condition.window / 60)}m window · {alert.triggerCount} triggers
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button className="btn-icon" onClick={() => toggleEnabled(alert._id)} data-tooltip={alert.action.enabled ? 'Pause' : 'Enable'}>
                  {alert.action.enabled ? <ToggleRight size={18} style={{ color: 'var(--accent-green)' }} /> : <ToggleLeft size={18} />}
                </button>
                <button className="btn-icon" onClick={() => openEdit(alert)} data-tooltip="Edit"><Edit2 size={14} /></button>
                <button className="btn-icon" onClick={() => deleteAlert(alert._id)} data-tooltip="Delete"><Trash2 size={14} style={{ color: 'var(--accent-red)' }} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingAlert ? 'Edit Alert Rule' : 'Create Alert Rule'} width={520}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., High Error Rate Alert" />
          </div>

          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Condition Type</label>
            <select className="select" value={form.conditionType} onChange={(e) => setForm({ ...form, conditionType: e.target.value })}>
              {CONDITION_TYPES.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                Threshold ({CONDITION_TYPES.find((c) => c.value === form.conditionType)?.unit})
              </label>
              <input className="input" type="number" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: parseFloat(e.target.value) })} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Window (seconds)</label>
              <select className="select" value={form.window} onChange={(e) => setForm({ ...form, window: parseInt(e.target.value) })}>
                <option value={60}>1 minute</option>
                <option value={300}>5 minutes</option>
                <option value={600}>10 minutes</option>
                <option value={900}>15 minutes</option>
                <option value={3600}>1 hour</option>
              </select>
            </div>
          </div>

          {form.conditionType === 'pattern_match' && (
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Pattern</label>
              <input className="input" value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} placeholder="e.g., ECONNREFUSED" />
            </div>
          )}

          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Action</label>
            <select className="select" value={form.actionType} onChange={(e) => setForm({ ...form, actionType: e.target.value })}>
              <option value="in_app">In-App Notification</option>
              <option value="webhook">Webhook</option>
            </select>
          </div>

          {form.actionType === 'webhook' && (
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Webhook URL</label>
              <input className="input" value={form.webhookUrl} onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })} placeholder="https://hooks.slack.com/services/..." />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={!form.name}>Save Rule</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
