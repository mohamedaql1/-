import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { OfficeSettings, Profile } from '../shared/types';
import { PWAInstallButton } from './PWAControls';

interface LoginViewProps {
  needsBootstrap: boolean;
  office: OfficeSettings;
  onAuthenticated: (user: Profile, office: OfficeSettings) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  needsBootstrap,
  office,
  onAuthenticated,
}) => {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [officeName, setOfficeName] = useState(office.name);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (needsBootstrap) {
        const res = await api.bootstrap({
          full_name: fullName,
          email,
          phone,
          password,
          office_name: officeName,
          seed_sample_data: seedSampleData,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.office);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.office);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 px-4 py-8">
      <div className="flex justify-end max-w-md w-full mx-auto">
        <PWAInstallButton />
      </div>

      <div className="w-full max-w-md mx-auto my-auto">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col items-center text-center mb-6">
            {!logoFailed && office.logo_url ? (
              <img
                src={office.logo_url}
                alt={office.name}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-20 h-20 rounded-2xl object-cover border border-slate-200 mb-3"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-accent)] flex items-center justify-center font-display text-2xl font-bold mb-3">
                آل عقل
              </div>
            )}
            <h1 className="font-display text-xl font-bold text-slate-900 text-balance">
              {office.name || 'مكتب آل عقل للتسويق والاستثمار العقاري'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {needsBootstrap
                ? 'التفعيل الأول: أنشئ حساب مدير المكتب (Admin)'
                : 'تسجيل دخول موظفي وإدارة المكتب'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsBootstrap && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    اسم المكتب
                  </label>
                  <input
                    type="text"
                    required
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand-primary)] focus:outline-none"
                    placeholder="مكتب آل عقل للتسويق والاستثمار العقاري"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    اسم مدير المكتب (أنت)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand-primary)] focus:outline-none"
                      placeholder="مثال: أ. محمد آل عقل"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    رقم الموبايل
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3.5 py-2.5 text-sm text-end tabular-nums text-slate-900 focus:border-[var(--brand-primary)] focus:outline-none"
                      placeholder="01000000000"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                <input
                  type="email"
                  dir="ltr"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3.5 py-2.5 text-sm text-end text-slate-900 focus:border-[var(--brand-primary)] focus:outline-none"
                  placeholder="name@alaql.eg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                كلمة المرور {needsBootstrap ? '(8 أحرف وأرقام على الأقل)' : ''}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white ps-10 pe-10 py-2.5 text-sm text-end text-slate-900 focus:border-[var(--brand-primary)] focus:outline-none"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-2.5 end-3 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsBootstrap && (
              <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedSampleData}
                  onChange={(e) => setSeedSampleData(e.target.checked)}
                  className="mt-1 rounded border-slate-300 text-[var(--brand-primary)]"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  تعبئة بيانات تجريبية جاهزة للمكتب (شقق وأراضي زراعية في دسوق وشباس وكفر الشيخ + عملاء وملاك) لتجربة النظام فوراً
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading
                ? 'جاري التحقق...'
                : needsBootstrap
                ? 'تفعيل حساب المدير والدخول'
                : 'تسجيل الدخول'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[var(--brand-accent)] shrink-0" />
            <span>التسجيل العام مغلق — الحسابات تُضاف من مدير المكتب فقط</span>
          </div>
        </div>
      </div>

      <footer className="text-center text-xs text-slate-400 mt-6">
        {office.address}
      </footer>
    </div>
  );
};
