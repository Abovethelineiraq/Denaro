import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw, RotateCcw, Sheet, Trash2 } from 'lucide-react';
import type { EvaluationSubmission, Language, SheetSyncInfo } from '../shared/types';
import {
  changeStaticOwnerPassword,
  saveStaticWebhookUrl,
  syncStaticToSheets,
} from '../shared/staticFallback';

interface SheetSyncPanelProps {
  language: Language;
  token: string;
  staticMode?: boolean;
  sheetSync: SheetSyncInfo;
  configuredViaEnv: boolean;
  onSyncUpdated: (info: SheetSyncInfo, evaluations?: EvaluationSubmission[]) => void;
  onDownloadExcel: () => void;
  onDownloadCsv: () => void;
  onResetData: (mode: 'clear_all' | 'restore_demo') => Promise<void>;
}

export const SheetSyncPanel: React.FC<SheetSyncPanelProps> = ({
  language,
  token,
  staticMode = false,
  sheetSync,
  configuredViaEnv,
  onSyncUpdated,
  onDownloadExcel,
  onDownloadCsv,
  onResetData,
}) => {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [appsScriptCode, setAppsScriptCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (staticMode) return;
    fetch('/api/apps-script')
      .then((res) => res.json())
      .then((data: { code?: string }) => {
        if (data.code) setAppsScriptCode(data.code);
      })
      .catch(() => undefined);
  }, [staticMode]);

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setStatusMsg(null);
    if (staticMode) {
      const res = saveStaticWebhookUrl(webhookUrl, false);
      if (!res.sheetSync) {
        setStatusMsg({ type: 'err', text: res.error || 'Failed to save webhook URL.' });
      } else {
        onSyncUpdated(res.sheetSync);
        setWebhookUrl('');
        setStatusMsg({
          type: 'ok',
          text:
            language === 'ar'
              ? 'تم حفظ رابط Google Sheets بنجاح.'
              : 'Google Sheets webhook saved.',
        });
      }
      setBusy(null);
      return;
    }
    try {
      const res = await fetch('/api/owner/sheets-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ webhookUrl }),
      });
      const data = (await res.json()) as { sheetSync?: SheetSyncInfo; error?: string };
      if (!res.ok || !data.sheetSync) {
        setStatusMsg({ type: 'err', text: data.error || 'Failed to save webhook URL.' });
        return;
      }
      onSyncUpdated(data.sheetSync);
      setWebhookUrl('');
      setStatusMsg({
        type: 'ok',
        text:
          language === 'ar'
            ? 'تم حفظ رابط Google Sheets بنجاح. سيتم إرسال كل تقييم جديد تلقائياً.'
            : 'Google Sheets webhook saved. Every new evaluation will auto-sync automatically.',
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error saving webhook URL.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRestoreDefaultWebhook = async () => {
    setBusy('restore');
    setStatusMsg(null);
    if (staticMode) {
      const res = saveStaticWebhookUrl('', true);
      if (res.sheetSync) {
        onSyncUpdated(res.sheetSync);
        setStatusMsg({
          type: 'ok',
          text:
            language === 'ar'
              ? 'تمت استعادة رابط Google Sheet الافتراضي لمطعم دينارو.'
              : 'Restored default Denaro Google Sheets webhook URL.',
        });
      }
      setBusy(null);
      return;
    }
    try {
      const res = await fetch('/api/owner/sheets-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ restoreDefault: true }),
      });
      const data = (await res.json()) as { sheetSync?: SheetSyncInfo; error?: string };
      if (!res.ok || !data.sheetSync) {
        setStatusMsg({ type: 'err', text: data.error || 'Failed to restore default URL.' });
        return;
      }
      onSyncUpdated(data.sheetSync);
      setStatusMsg({
        type: 'ok',
        text:
          language === 'ar'
            ? 'تمت استعادة رابط Google Sheet الافتراضي لمطعم دينارو.'
            : 'Restored default Denaro Google Sheets webhook URL.',
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error restoring default webhook URL.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRunSync = async (action: 'ping' | 'sync_all') => {
    setBusy(action);
    setStatusMsg(null);
    if (staticMode) {
      const result = await syncStaticToSheets(action);
      onSyncUpdated(result.sheetSync, result.evaluations);
      setStatusMsg({
        type: result.ok ? 'ok' : 'err',
        text: result.ok ? result.message || 'Synced with Google Sheets.' : result.error || 'Sync failed.',
      });
      setBusy(null);
      return;
    }
    try {
      const res = await fetch('/api/owner/sheets-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        sheetSync?: SheetSyncInfo;
        evaluations?: EvaluationSubmission[];
      };
      if (data.sheetSync) {
        onSyncUpdated(data.sheetSync, data.evaluations);
      }
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'Sync failed.' });
        return;
      }
      setStatusMsg({
        type: 'ok',
        text: data.message || 'Synced successfully with Google Sheets.',
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error during Google Sheets sync.' });
    } finally {
      setBusy(null);
    }
  };

  const handleCopyCode = async () => {
    if (!appsScriptCode) return;
    await navigator.clipboard.writeText(appsScriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCodeGs = () => {
    if (!appsScriptCode) return;
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Denaro-Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setBusy('pw');
    if (staticMode) {
      const res = await changeStaticOwnerPassword(currentPassword, newPassword);
      if (!res.ok) {
        setPwMsg({ type: 'err', text: res.error || 'Could not update password.' });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setPwMsg({
          type: 'ok',
          text: language === 'ar' ? 'تم تحديث كلمة السر بنجاح.' : 'Owner password updated.',
        });
      }
      setBusy(null);
      return;
    }
    try {
      const res = await fetch('/api/owner/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setPwMsg({ type: 'err', text: data.error || 'Could not update password.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({
        type: 'ok',
        text: language === 'ar' ? 'تم تحديث كلمة السر بنجاح.' : 'Owner password updated.',
      });
    } catch {
      setPwMsg({ type: 'err', text: 'Network error updating password.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Live Google Sheets Auto-Sync + Instant Excel Download */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4 border-b border-[#E6E0D6] pb-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141210]">
                {language === 'ar'
                  ? 'الربط التلقائي مع Google Sheets / الإكسل'
                  : 'Automatic Google Sheets Live Sync'}
              </h2>
              <p className="mt-1 text-sm text-[#574C3F]">
                {language === 'ar'
                  ? 'كل تقييم يرسله الضيف يُضاف تلقائياً وفورياً إلى جدول Google Sheets مع تحديث ملخص الأطباق.'
                  : 'Every guest submission automatically appends a row and updates live dish averages in your Google Sheet.'}
              </p>
            </div>
            <Sheet className="h-6 w-6 shrink-0 text-[#8C6B3A]" />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#ECE6DC] bg-[#FAF9F6] p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#786B5D]">
                {language === 'ar' ? 'حالة الربط' : 'Connection'}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#141210]">
                {sheetSync.configured
                  ? sheetSync.isDefaultUrl
                    ? language === 'ar'
                      ? 'مربوط (الرابط الافتراضي)'
                      : 'Active (Default Link)'
                    : language === 'ar'
                      ? 'مربوط ومفعّل'
                      : 'Configured'
                  : language === 'ar'
                    ? 'غير مربوط بعد'
                    : 'Not Configured'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#786B5D]">
                {language === 'ar' ? 'الصفوف المزامنة' : 'Synced Rows'}
              </p>
              <p className="mt-1 font-mono-tabular text-sm font-semibold text-[#141210]">
                {sheetSync.totalSyncedRows}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#786B5D]">
                {language === 'ar' ? 'آخر مزامنة' : 'Last Sync'}
              </p>
              <p className="mt-1 font-mono-tabular text-xs text-[#574C3F]">
                {sheetSync.lastSyncAt
                  ? new Date(sheetSync.lastSyncAt).toLocaleString()
                  : '—'}
              </p>
            </div>
          </div>

          {sheetSync.maskedUrl && (
            <p dir="ltr" className="mt-3 font-mono-tabular text-xs text-[#574C3F] break-all">
              Webhook: {sheetSync.maskedUrl}
            </p>
          )}

          {statusMsg && (
            <div
              role="status"
              className={`mt-4 rounded-lg border px-4 py-3 text-xs font-medium ${
                statusMsg.type === 'ok'
                  ? 'border-[#16A34A]/30 bg-[#F0FDF4] text-[#166534]'
                  : 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveWebhook} className="mt-5 space-y-3">
            <label
              htmlFor="apps-script-url"
              className="block text-xs font-semibold text-[#141210]"
            >
              {language === 'ar'
                ? 'تغيير رابط تطبيق الويب (Google Apps Script Web App URL)'
                : 'Override Google Apps Script Web App URL (Optional)'}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="apps-script-url"
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="h-11 flex-1 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 font-mono-tabular text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="min-h-[44px] rounded-lg bg-[#141210] px-5 py-2.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#2C2722] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {busy === 'save'
                  ? '...'
                  : language === 'ar'
                    ? 'حفظ الرابط'
                    : 'Save Webhook'}
              </button>
            </div>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E6E0D6] pt-5">
            <button
              type="button"
              disabled={!sheetSync.configured || busy !== null}
              onClick={() => handleRunSync('ping')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4CBC0] bg-white px-4 py-2 text-xs font-medium text-[#141210] hover:border-[#141210] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'اختبار الاتصال' : 'Test Connection'}</span>
            </button>
            <button
              type="button"
              disabled={!sheetSync.configured || busy !== null}
              onClick={() => handleRunSync('sync_all')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#8C6B3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#74572D] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {busy === 'sync_all'
                  ? '...'
                  : language === 'ar'
                    ? 'مزامنة جميع التقييمات الآن'
                    : 'Sync All Evaluations Now'}
              </span>
            </button>
            {!sheetSync.isDefaultUrl && !configuredViaEnv && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleRestoreDefaultWebhook}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#574C3F] hover:text-[#141210] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {language === 'ar' ? 'استعادة الرابط الافتراضي' : 'Restore Default Link'}
                </span>
              </button>
            )}
          </div>
        </section>

        {/* Direct Excel Workbook & Settings */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E6E0D6] bg-white p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#141210]">
              {language === 'ar'
                ? 'تصدير ملف Excel وإدارة البيانات'
                : 'Excel Workbook & Event Controls'}
            </h2>
            <p className="mt-1 text-sm text-[#574C3F]">
              {language === 'ar'
                ? 'قم بتحميل ملف إكسل منسق من ٤ أوراق عمل (ملخص، تحليل الأطباق، التقييمات، الاقتراحات).'
                : 'Download a formatted 4-sheet .xlsx Excel report respecting your active filters.'}
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onDownloadExcel}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#141210] px-5 py-2.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#2C2722] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>{language === 'ar' ? 'تحميل Excel (.xlsx)' : 'Download Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCsv}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D4CBC0] bg-white px-4 py-2.5 text-xs font-medium text-[#141210] hover:border-[#141210] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>CSV (UTF-8)</span>
              </button>
            </div>
          </div>

          <div className="mt-8 border-t border-[#E6E0D6] pt-5">
            <p className="text-xs font-semibold text-[#141210]">
              {language === 'ar' ? 'إعداد البيانات قبل بدء الايفنت' : 'Event Readiness Controls'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DC2626]/30 bg-white px-3.5 py-2 text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {language === 'ar' ? 'مسح جميع التقييمات التجريبية' : 'Clear All Entries'}
                  </span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onResetData('clear_all');
                      setConfirmClear(false);
                    }}
                    className="min-h-[38px] rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap"
                  >
                    {language === 'ar' ? 'تأكيد المسح النهائي' : 'Confirm Clear All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[38px] rounded-lg border border-[#D4CBC0] px-3 py-2 text-xs font-medium text-[#574C3F] whitespace-nowrap"
                  >
                    {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onResetData('restore_demo')}
                className="min-h-[38px] rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#574C3F] hover:text-[#141210] whitespace-nowrap"
              >
                {language === 'ar' ? 'استعادة بيانات تجريبية' : 'Load Sample Data'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Google Apps Script Code Viewer */}
      <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E6E0D6] pb-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#141210]">
              {language === 'ar'
                ? 'كود Google Apps Script للإكسل شيت (Code.gs)'
                : 'Google Sheets Apps Script Code (Code.gs)'}
            </h3>
            <p className="mt-1 text-sm text-[#574C3F]">
              {language === 'ar'
                ? 'رابط الشيت الافتراضي مفعّل مسبقاً. يمكنك نسخ هذا الكود إذا أردت ربط ملف Google Sheets جديد مستقبلاً.'
                : 'Your default Denaro sheet link is pre-configured. Copy this script anytime if you create a fresh Google Sheet.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#141210] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2C2722] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copied
                  ? language === 'ar'
                    ? 'تم النسخ'
                    : 'Copied'
                  : language === 'ar'
                    ? 'نسخ الكود'
                    : 'Copy Code.gs'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCodeGs}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4CBC0] bg-white px-4 py-2 text-xs font-medium text-[#141210] hover:border-[#141210] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Code.gs</span>
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="mt-5 max-h-80 overflow-auto rounded-xl border border-[#2C2722] bg-[#141210] p-5 font-mono-tabular text-xs leading-relaxed text-[#FAF9F6]"
        >
          <code>{appsScriptCode || '// Loading Code.gs...'}</code>
        </pre>
      </section>

      {/* Change Owner Password */}
      {!configuredViaEnv && (
        <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
          <h3 className="font-display text-xl font-semibold text-[#141210]">
            {language === 'ar' ? 'تغيير كلمة سر لوحة المالك' : 'Update Owner Password'}
          </h3>
          {pwMsg && (
            <p
              className={`mt-2 text-xs font-medium ${
                pwMsg.type === 'ok' ? 'text-[#166534]' : 'text-[#991B1B]'
              }`}
            >
              {pwMsg.text}
            </p>
          )}
          <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="password"
              placeholder={language === 'ar' ? 'كلمة السر الحالية' : 'Current password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            />
            <input
              type="password"
              placeholder={language === 'ar' ? 'كلمة السر الجديدة (٦+ أحرف)' : 'New password (6+ chars)'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy === 'pw'}
              className="min-h-[44px] rounded-lg bg-[#141210] px-5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2C2722] whitespace-nowrap"
            >
              {language === 'ar' ? 'تحديث كلمة السر' : 'Update Password'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
