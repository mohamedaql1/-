import React, { useState } from 'react';
import { Building, Plus, Shield, Smartphone, UserPlus, X } from 'lucide-react';
import { api, compressImageToDataUrl } from '../lib/api';
import { formatCairoDate } from '../shared/arabic';
import type { OfficeSettings, Profile, UserRole } from '../shared/types';
import { PWAInstallButton } from './PWAControls';

interface SettingsViewProps {
  currentUser: Profile;
  office: OfficeSettings;
  profiles: Profile[];
  onRefresh: () => Promise<void>;
  onOfficeUpdated: (office: OfficeSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  office,
  profiles,
  onRefresh,
  onOfficeUpdated,
}) => {
  const [officeForm, setOfficeForm] = useState({
    name: office.name,
    phone: office.phone,
    address: office.address,
    logo_url: office.logo_url,
  });
  const [savingOffice, setSavingOffice] = useState(false);
  const [officeMessage, setOfficeMessage] = useState<string | null>(null);

  const [showAddUser, setShowAddUser] = useState(false);
  const [userForm, setUserForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role: 'employee' as UserRole,
    password: '',
  });
  const [savingUser, setSavingUser] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOffice(true);
    setOfficeMessage(null);
    try {
      const updated = await api.updateOfficeSettings(officeForm);
      onOfficeUpdated(updated);
      setOfficeMessage('تم حفظ بيانات المكتب بنجاح');
    } catch (err) {
      setOfficeMessage(err instanceof Error ? err.message : 'تعذر الحفظ');
    } finally {
      setSavingOffice(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageToDataUrl(file);
    const res = await api.uploadImage(file.name, dataUrl);
    setOfficeForm((prev) => ({ ...prev, logo_url: res.url }));
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    setUserError(null);
    try {
      await api.createProfile(userForm);
      setShowAddUser(false);
      setUserForm({ full_name: '', email: '', phone: '', role: 'employee', password: '' });
      await onRefresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'تعذر إضافة المستخدم');
    } finally {
      setSavingUser(false);
    }
  };

  const toggleActive = async (p: Profile) => {
    await api.updateProfile(p.id, { is_active: !p.is_active });
    await onRefresh();
  };

  const changeRole = async (p: Profile, role: UserRole) => {
    await api.updateProfile(p.id, { role });
    await onRefresh();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">إعدادات المكتب والمستخدمين</h2>
        <p className="text-xs text-slate-500">هذه الصفحة متاحة لمدير المكتب (Admin) فقط.</p>
      </div>

      {/* Office Info */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building className="w-4 h-4 text-[var(--brand-primary)]" />
          <h3 className="font-display text-base font-bold text-slate-900">بيانات المكتب والشعار</h3>
        </div>

        <form onSubmit={handleSaveOffice} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">اسم المكتب</label>
            <input
              type="text"
              required
              value={officeForm.name}
              onChange={(e) => setOfficeForm({ ...officeForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">تليفون المكتب</label>
            <input
              type="tel"
              dir="ltr"
              required
              value={officeForm.phone}
              onChange={(e) => setOfficeForm({ ...officeForm, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">العنوان</label>
            <input
              type="text"
              required
              value={officeForm.address}
              onChange={(e) => setOfficeForm({ ...officeForm, address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
            {officeForm.logo_url && (
              <img
                src={officeForm.logo_url}
                alt="شعار المكتب"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200"
              />
            )}
            <div className="space-y-1">
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <span>رفع لوجو جديد</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              <p className="text-[11px] text-slate-500">
                المقاسات المثالية للأيقونات: 512×512 و 192×192 (أندرويد) و 180×180 (آيفون).
              </p>
            </div>
          </div>

          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            {officeMessage ? (
              <span className="text-xs font-semibold text-emerald-700">{officeMessage}</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingOffice}
              className="rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {savingOffice ? 'جاري الحفظ...' : 'حفظ بيانات المكتب'}
            </button>
          </div>
        </form>
      </section>

      {/* Staff Management */}
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-base font-bold text-slate-900">
              الموظفون والصلاحيات ({profiles.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setUserError(null);
              setShowAddUser(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>إضافة مستخدم</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-start font-semibold">الاسم</th>
                <th className="py-3 px-4 text-start font-semibold">البريد · الهاتف</th>
                <th className="py-3 px-4 text-start font-semibold">الدور</th>
                <th className="py-3 px-4 text-start font-semibold">الحالة</th>
                <th className="py-3 px-4 text-start font-semibold">تاريخ الإنشاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {profiles.map((p) => {
                const isSelf = p.id === currentUser.id;
                return (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {p.full_name} {isSelf ? '(أنت)' : ''}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{p.email}</div>
                      <div className="tabular-nums text-slate-400">{p.phone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={isSelf}
                        value={p.role}
                        onChange={(e) => changeRole(p, e.target.value as UserRole)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white disabled:opacity-60"
                      >
                        <option value="admin">مدير (Admin)</option>
                        <option value="employee">موظف (Employee)</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => toggleActive(p)}
                        className={`font-semibold cursor-pointer disabled:opacity-50 ${
                          p.is_active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {p.is_active ? 'نشط (اضغط للتعطيل)' : 'معطّل (اضغط للتفعيل)'}
                      </button>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-500">
                      {formatCairoDate(p.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile PWA Guide */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-base font-bold text-slate-900">تثبيت التطبيق على الموبايل (PWA)</h3>
          </div>
          <PWAInstallButton />
        </div>
        <p>
          <strong>أندرويد (Chrome):</strong> افتح الرابط من Chrome ← قائمة الخيارات ← تثبيت التطبيق (Install App).
        </p>
        <p>
          <strong>آيفون (Safari):</strong> افتح الرابط من Safari ← زر المشاركة (Share) ← إضافة إلى الشاشة الرئيسية (Add to Home Screen).
        </p>
        <p className="text-amber-800 bg-amber-50 rounded-xl p-3 border border-amber-200">
          <strong>توضيح صريح:</strong> واجهة التطبيق والخطوط واللوجو تعمل بسرعة عبر ذاكرة الكاش، لكن البيانات الحية تتطلب اتصالاً بالإنترنت. على آيفون، إشعارات الدفع والمزامنة في الخلفية محدودة من نظام iOS نفسه.
        </p>
      </section>

      {/* Add User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">إضافة حساب موظف أو مدير</h3>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {userError && (
              <div className="mb-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {userError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  required
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني *</label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف *</label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={userForm.phone}
                  onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الدور</label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="employee">موظف (Employee)</option>
                  <option value="admin">مدير (Admin)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">كلمة المرور المبدئية (8 أحرف+) *</label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={8}
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-5 py-2 font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingUser ? 'جاري الإنشاء...' : 'إنشاء الحساب'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
