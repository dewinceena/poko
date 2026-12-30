import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Moon,
  MousePointerClick,
  PowerOff,
  Sun,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { FAL_3D_MODELS, FAL_ISOLATION_MODELS, FAL_VIDEO_MODELS } from '../../shared/falParsers';
import type { AppSettings, DodgeCursorMode, PlatformInfo } from '../../shared/types';
import { pokopuffApi, isElectronRuntime } from '../api';

interface SettingsDrawerProps {
  open: boolean;
  settings: AppSettings;
  platformInfo: PlatformInfo | null;
  onClose: () => void;
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export function SettingsDrawer({
  open,
  settings,
  platformInfo,
  onClose,
  onSaveSettings,
}: SettingsDrawerProps) {
  const [keyDraft, setKeyDraft] = useState(settings.falApiKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);
  const [copiedBinds, setCopiedBinds] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setKeyDraft(settings.falApiKey);
    setTestResult(null);
  }, [settings.falApiKey, open]);

  if (!open) return null;

  const handleSaveKey = async () => {
    await onSaveSettings({ falApiKey: keyDraft.trim() });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleTestKey = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await pokopuffApi.testFalKey(keyDraft.trim() || undefined);
      setTestResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestResult({ ok: false, message: `Check failed: ${msg}` });
    } finally {
      setTesting(false);
    }
  };

  const handleCopyRules = async () => {
    if (!platformInfo) return;
    await navigator.clipboard.writeText(platformInfo.hyprlandRulesSnippet);
    setCopiedRules(true);
    setTimeout(() => setCopiedRules(false), 2000);
  };

  const handleCopyBinds = async () => {
    if (!platformInfo?.hyprlandKeybindsSnippet) return;
    await navigator.clipboard.writeText(platformInfo.hyprlandKeybindsSnippet);
    setCopiedBinds(true);
    setTimeout(() => setCopiedBinds(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/25 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-[420px] h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-display text-[19px] font-bold tracking-tight">Settings</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              AI models, appearance &amp; desktop overlay setup
            </p>
          </div>
          <button
            className="p-2 rounded-xl hover:bg-[var(--bg-sunken)] text-[var(--ink-secondary)] cursor-pointer"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pokopuff-scroll px-6 py-5 space-y-6">
          {/* fal.ai API Key */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-[13px] font-bold">
                <KeyRound className="w-4 h-4 text-[var(--accent-persimmon)]" />
                fal.ai API Key
              </label>
              {(settings.falApiKey || platformInfo?.hasEnvFalKey) && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]">
                  {settings.falApiKey ? 'Saved locally' : 'Using FAL_KEY env'}
                </span>
              )}
            </div>
            <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
              Powers HD cutouts &amp; pre-3D edge isolation (BiRefNet v2 Heavy / Bria RMBG 2.0), live video loops, and 3D GLB sculpting (Tripo H3.5, Meshy v7.5, Hunyuan 3D, Hyper3D Rodin). Stored strictly on your machine.
            </p>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  className="pokopuff-input pr-9 font-mono-num text-[12px]"
                  placeholder="fal_key_..."
                  value={keyDraft}
                  onChange={(e) => {
                    setKeyDraft(e.target.value);
                    setTestResult(null);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  aria-label="Toggle key visibility"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button className="pokopuff-btn-primary text-[12.5px] px-3.5" onClick={handleSaveKey}>
                {savedToast ? <Check className="w-3.5 h-3.5" /> : 'Save'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                className="pokopuff-btn-secondary text-[12px] py-1.5"
                onClick={handleTestKey}
                disabled={testing || !isElectronRuntime}
              >
                {testing ? 'Checking...' : 'Check Connection'}
              </button>
              {testResult && (
                <span
                  className={`text-[12px] font-medium ${
                    testResult.ok ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-persimmon)]'
                  }`}
                >
                  {testResult.message}
                </span>
              )}
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Default AI Models */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-bold">Default fal.ai Models</h3>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                Image-to-Video Animation
              </label>
              <select
                className="pokopuff-input"
                value={settings.defaultVideoModel}
                onChange={(e) => void onSaveSettings({ defaultVideoModel: e.target.value })}
              >
                {FAL_VIDEO_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.badge})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                Image-to-3D Sculpting
              </label>
              <select
                className="pokopuff-input"
                value={settings.default3dModel}
                onChange={(e) => void onSaveSettings({ default3dModel: e.target.value })}
              >
                {FAL_3D_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.badge})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-[12.5px] text-[var(--ink-secondary)]">
                Auto-remove video background by default
              </span>
              <input
                type="checkbox"
                checked={settings.autoRemoveVideoBg}
                onChange={(e) => void onSaveSettings({ autoRemoveVideoBg: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[12.5px] text-[var(--ink-secondary)]">
                Pre-isolate subject edges before 3D sculpting
              </span>
              <input
                type="checkbox"
                checked={settings.autoIsolate3dBg}
                onChange={(e) => void onSaveSettings({ autoIsolate3dBg: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4"
              />
            </label>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                Edge Recognition / Background Model
              </label>
              <select
                className="pokopuff-input"
                value={settings.defaultIsolationModel}
                onChange={(e) => void onSaveSettings({ defaultIsolationModel: e.target.value })}
              >
                {FAL_ISOLATION_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.badge})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[12.5px] text-[var(--ink-secondary)]">
                Try Meshy auto-rigging on new 3D models
              </span>
              <input
                type="checkbox"
                checked={settings.autoRig3d}
                onChange={(e) => void onSaveSettings({ autoRig3d: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4"
              />
            </label>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Theme */}
          <section className="space-y-2.5">
            <h3 className="text-[13px] font-bold">Studio Appearance</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => void onSaveSettings({ theme: 'light' })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-[13px] font-semibold cursor-pointer transition ${
                  settings.theme === 'light'
                    ? 'border-[var(--accent-persimmon)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-[0_2px_0_var(--accent-persimmon)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--ink-muted)]'
                }`}
              >
                <Sun className="w-4 h-4" />
                Warm Paper
              </button>
              <button
                onClick={() => void onSaveSettings({ theme: 'dark' })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-[13px] font-semibold cursor-pointer transition ${
                  settings.theme === 'dark'
                    ? 'border-[var(--accent-persimmon)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-[0_2px_0_var(--accent-persimmon)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--ink-muted)]'
                }`}
              >
                <Moon className="w-4 h-4" />
                Warm Charcoal
              </button>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Sticker Mode & Moving Pets */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <MousePointerClick className="w-4 h-4 text-[var(--accent-persimmon)]" />
              <h3 className="text-[13px] font-bold">Sticker Mode &amp; Moving Pets</h3>
            </div>

            <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
              Your pets run as a pure click-through sticker overlay — clicks, scrolling, and typing always pass straight to your apps.
            </p>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                When mouse hovers over a pet
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'off', label: 'Stay Put' },
                    { id: 'ghost', label: 'Fade Only' },
                    { id: 'dodge', label: 'Step Aside' },
                  ] as Array<{ id: DodgeCursorMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onSaveSettings({ dodgeCursorMode: opt.id })}
                    className={`py-2 rounded-xl border text-[12px] font-semibold cursor-pointer transition ${
                      settings.dodgeCursorMode === opt.id
                        ? 'border-[var(--accent-persimmon)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-[0_2px_0_var(--accent-persimmon)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug pt-0.5">
                <strong className="font-semibold text-[var(--ink-secondary)]">Stay Put</strong> allows direct click-and-drag and right-click menus on pets.{' '}
                <strong className="font-semibold text-[var(--ink-secondary)]">Fade Only / Step Aside</strong> keeps pets untouchable so your cursor passes right through.
              </p>
            </div>

            <label className="flex items-center justify-between cursor-pointer pt-1">
              <div>
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                  Global Quick-Move Shortcuts
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  <code className="font-mono-num">Ctrl+Alt+M</code> to drag pets ·{' '}
                  <code className="font-mono-num">Ctrl+Alt+H</code> to hop aside
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.globalShortcuts}
                onChange={(e) => void onSaveSettings({ globalShortcuts: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4 shrink-0"
              />
            </label>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Background & Performance */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--accent-sage)]" />
              <h3 className="text-[13px] font-bold">Background &amp; Performance</h3>
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                  Eco Mode (24 FPS / Low Power)
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Caps rendering to 24 FPS at 1× pixel ratio on the low-power GPU.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.lowPowerMode}
                onChange={(e) => void onSaveSettings({ lowPowerMode: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                  Start in background (tray only)
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Skips opening Studio on launch; click the tray icon anytime.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.startInBackground}
                onChange={(e) => void onSaveSettings({ startInBackground: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                  Launch on login (background)
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Adds a lightweight <code className="font-mono-num">--background</code> autostart entry.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.launchOnLogin}
                onChange={(e) => void onSaveSettings({ launchOnLogin: e.target.checked })}
                className="accent-[var(--accent-persimmon)] w-4 h-4 shrink-0"
              />
            </label>

            <div className="p-3 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug">
                Closing Pokopuff Studio frees its memory while keeping your overlay and tray icon running.
              </p>
              <button
                type="button"
                onClick={() => void pokopuffApi.quitApp()}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent-persimmon)] cursor-pointer"
              >
                <PowerOff className="w-3.5 h-3.5" />
                Quit
              </button>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Platform & Hyprland Overlay Guide */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[var(--accent-cobalt)]" />
              <h3 className="text-[13px] font-bold">Desktop Overlay Environment</h3>
            </div>

            {platformInfo && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)] space-y-2 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Platform</span>
                  <span className="font-mono-num font-medium">
                    {platformInfo.platform} · {platformInfo.sessionType}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Desktop</span>
                  <span className="font-medium">{platformInfo.desktop}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Displays</span>
                  <span className="font-mono-num font-medium">
                    {platformInfo.monitors.map((m) => `${m.width}×${m.height}`).join(', ')}
                  </span>
                </div>
                {platformInfo.layerShellActive && (
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-[var(--ink-muted)]">Overlay Engine</span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]">
                      Layer-Shell (100% click-through)
                    </span>
                  </div>
                )}
              </div>
            )}

            {platformInfo?.isHyprland && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                    <Terminal className="w-3.5 h-3.5" />
                    Hyprland {platformInfo.hyprlandVersion ? `v${platformInfo.hyprlandVersion}` : 'Window Rules'}
                  </span>
                  <div className="flex items-center gap-2">
                    {platformInfo.hyprlandRulesApplied && (
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]">
                        Auto-applied
                      </span>
                    )}
                    <button
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-persimmon)] hover:underline cursor-pointer"
                      onClick={handleCopyRules}
                    >
                      {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedRules ? 'Copied!' : 'Copy snippet'}
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-[#1F1C18] text-[#F4EFE6] text-[10.5px] font-mono-num overflow-x-auto leading-relaxed">
                  {platformInfo.hyprlandRulesSnippet}
                </pre>
                <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
                  Pokopuff automatically applies these rules at runtime via <code className="font-mono-num">hyprctl</code>. You can optionally paste them into <code className="font-mono-num">~/.config/hypr/hyprland.conf</code>; Pokopuff never edits your config file.
                </p>

                {platformInfo.hyprlandKeybindsSnippet && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                        <Terminal className="w-3.5 h-3.5" />
                        Optional Hyprland Keybinds
                      </span>
                      <button
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-persimmon)] hover:underline cursor-pointer"
                        onClick={handleCopyBinds}
                      >
                        {copiedBinds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedBinds ? 'Copied!' : 'Copy binds'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-[#1F1C18] text-[#F4EFE6] text-[10.5px] font-mono-num overflow-x-auto leading-relaxed">
                      {platformInfo.hyprlandKeybindsSnippet}
                    </pre>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11.5px] text-[var(--ink-muted)]">
              Cross-platform ready: Linux Wayland/X11 runs today; Windows builds with <code className="font-mono-num">npm run dist:win</code>.
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
}
