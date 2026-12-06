import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-accent)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-4 h-4 text-[var(--brand-primary)]" />
        <span>{isIOS ? 'تثبيت على آيفون' : 'تثبيت على الموبايل'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">تثبيت تطبيق مكتب آل عقل على الهاتف</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-slate-700 leading-relaxed">
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">على هواتف أندرويد (Chrome):</p>
                <p>افتح التطبيق من متصفح Chrome ← اضغط على قائمة الثلاث نقاط بالأعلى ← اختر <strong>تثبيت التطبيق (Install app)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">على هواتف آيفون (Safari):</p>
                <p>افتح التطبيق من متصفح Safari ← اضغط على زر <strong>المشاركة (Share)</strong> أسفل الشاشة ← مرّر لأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</p>
              </div>

              <div className="rounded-xl bg-amber-50 p-3.5 border border-amber-200 text-xs text-amber-900">
                <p className="font-semibold mb-1">ملاحظة صريحة حول آيفون والعمل بدون إنترنت:</p>
                <p>في المرحلة الأولى، هيكل التطبيق والخطوط واللوجو تعمل بسرعة عبر الكاش، لكن قراءة وتعديل العملاء والوحدات يتطلبان اتصالاً بالإنترنت. كما أن آيفون يقيّد إشعارات الدفع (Push) والمزامنة في الخلفية مقارنة بأندرويد.</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-[var(--brand-primary)] py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] transition-colors cursor-pointer"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 start-4 end-4 md:end-auto md:max-w-md z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-4 py-3 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>مفيش إنترنت حالياً — الهيكل متاح مؤقتاً، لكن حفظ البيانات وقراءتها يتطلبان اتصالاً بالشبكة.</span>
    </div>
  );
};
