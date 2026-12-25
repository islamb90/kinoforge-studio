import { Activity, Check, ExternalLink, KeyRound, Trash2, X } from 'lucide-react';
import React, { useState } from 'react';
import type { ProviderId, ProviderInfo } from '../types/studio';

interface ProvidersModalProps {
  providers: ProviderInfo[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const ProvidersModal: React.FC<ProvidersModalProps> = ({
  providers,
  onClose,
  onRefresh,
  onToast,
}) => {
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});

  const handleSave = async (id: ProviderId) => {
    const apiKey = (draftKeys[id] || '').trim();
    if (!apiKey) return;
    setSavingId(id);
    try {
      const res = await fetch('/api/providers/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, apiKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save key');
      setDraftKeys((prev) => ({ ...prev, [id]: '' }));
      await onRefresh();
      onToast(`Connected ${data.provider.name} adapter.`);
    } catch (err) {
      onToast(`Save failed: ${(err as Error).message}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleTest = async (id: ProviderId) => {
    setTestingId(id);
    try {
      const res = await fetch('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json()) as { ok: boolean; message: string };
      setTestResults((prev) => ({ ...prev, [id]: data }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: false, message: (err as Error).message },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleRemove = async (id: ProviderId, name: string) => {
    setSavingId(id);
    try {
      await fetch(`/api/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await onRefresh();
      onToast(`Removed API key for ${name}.`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <KeyRound size={17} color="#e59a3c" />
            <h2 className="modal-title">AI Provider Vault & Live Connection Tester</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
            KinoForge works immediately with zero API keys using the built-in FFmpeg CinemaScope Engine.
            Connect any cloud provider key below (or via environment variables) to route Veo 2, Sora, Runway
            Gen-4, Kling AI, ElevenLabs, and HeyGen jobs with live connection verification.
          </p>

          {providers.map((provider) => {
            const test = testResults[provider.id];
            return (
              <div key={provider.id} className="provider-row">
                <div className="provider-row-top">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13 }}>{provider.name}</strong>
                      <span className={provider.configured ? 'pill-ready' : 'pill-unconfigured'}>
                        {provider.isLocal
                          ? 'Built-in Engine'
                          : provider.configured
                            ? `Connected ${provider.maskedKey ?? ''}`
                            : 'Fallback Active'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                      {provider.description}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {provider.configured && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={testingId === provider.id}
                        onClick={() => handleTest(provider.id)}
                      >
                        <Activity size={11} />
                        {testingId === provider.id ? 'Testing...' : 'Test'}
                      </button>
                    )}
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-ghost btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Docs <ExternalLink size={11} />
                    </a>
                  </div>
                </div>

                {!provider.isLocal && (
                  <div style={{ display: 'flex', gap: 7, marginTop: 2 }}>
                    <input
                      type="password"
                      className="field-input"
                      placeholder={`Enter ${provider.envVar} ...`}
                      value={draftKeys[provider.id] ?? ''}
                      onChange={(e) =>
                        setDraftKeys((prev) => ({ ...prev, [provider.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={savingId === provider.id || !(draftKeys[provider.id] || '').trim()}
                      onClick={() => handleSave(provider.id)}
                    >
                      <Check size={13} /> Save
                    </button>
                    {provider.configured && (
                      <button
                        type="button"
                        className="btn"
                        disabled={savingId === provider.id}
                        onClick={() => handleRemove(provider.id, provider.name)}
                        title="Remove saved key"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                )}

                {test && (
                  <div
                    className="job-log"
                    style={{
                      color: test.ok ? 'var(--status-ready)' : 'var(--status-rec)',
                      border: `1px solid ${test.ok ? 'rgba(59,165,116,0.28)' : 'rgba(220,76,76,0.28)'}`,
                    }}
                  >
                    {test.ok ? '✓ ' : '✕ '}
                    {test.message}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
