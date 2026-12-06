import React, { useEffect, useMemo, useState } from 'react';
import { Building2, MessageCircle, Pencil, Phone, Plus, Search, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { arabicIncludes, formatEGP, formatWhatsAppUrl, UNIT_TYPE_LABELS } from '../shared/arabic';
import type { Owner, Profile, Unit } from '../shared/types';

interface OwnersViewProps {
  currentUser: Profile;
}

export const OwnersView: React.FC<OwnersViewProps> = ({ currentUser }) => {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedOwner, setSelectedOwner] = useState<Owner | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Owner>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [oRes, uRes] = await Promise.all([api.getOwners(), api.getUnits()]);
      setOwners(oRes);
      setUnits(uRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () =>
      owners.filter(
        (o) =>
          arabicIncludes(o.full_name, search) ||
          arabicIncludes(o.phone, search) ||
          arabicIncludes(o.address, search)
      ),
    [owners, search]
  );

  const canEdit = (o: Owner) => currentUser.role === 'admin' || o.created_by === currentUser.id;

  const openCreate = () => {
    setEditingId(null);
    setForm({ full_name: '', phone: '', phone_2: '', whatsapp: '', address: '', notes: '' });
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (o: Owner) => {
    setEditingId(o.id);
    setForm({ ...o });
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await api.updateOwner(editingId, form);
      } else {
        await api.createOwner(form);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ المالك');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (o: Owner) => {
    if (currentUser.role !== 'admin') return;
    await api.deleteOwner(o.id);
    setSelectedOwner(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">إدارة الملاك</h2>
          <p className="text-xs text-slate-500 tabular-nums">إجمالي الملاك: {filtered.length}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مالك</span>
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المالك أو الرقم أو العنوان..."
            className="w-full rounded-xl border border-slate-200 ps-9 pe-3 py-2 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          لا يوجد ملاك مسجلين مطابقين للبحث.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((o) => {
            const ownerUnits = units.filter((u) => u.owner_id === o.id);
            return (
              <div
                key={o.id}
                onClick={() => setSelectedOwner(o)}
                className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-slate-900 text-base">{o.full_name}</h3>
                    <span className="text-xs font-semibold text-[var(--brand-accent)] tabular-nums shrink-0">
                      {ownerUnits.length} وحدة
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">{o.phone}</p>
                  {o.address && <p className="mt-1 text-xs text-slate-600">{o.address}</p>}
                </div>

                <div
                  className="flex items-center justify-between pt-3 border-t border-slate-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`tel:${o.phone}`}
                      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                      title="اتصال"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={formatWhatsAppUrl(o.whatsapp || o.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50"
                      title="واتساب"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                  {canEdit(o) && (
                    <button
                      type="button"
                      onClick={() => openEdit(o)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Owner Details Modal */}
      {selectedOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">{selectedOwner.full_name}</h3>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">{selectedOwner.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOwner(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedOwner.address && (
              <p className="mt-3 text-xs text-slate-600">العنوان: {selectedOwner.address}</p>
            )}
            {selectedOwner.notes && (
              <p className="mt-2 text-xs text-slate-700 bg-slate-50 rounded-xl p-3">{selectedOwner.notes}</p>
            )}

            <div className="mt-5">
              <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>وحدات هذا المالك ({units.filter((u) => u.owner_id === selectedOwner.id).length})</span>
              </h4>
              <div className="space-y-2">
                {units.filter((u) => u.owner_id === selectedOwner.id).length === 0 ? (
                  <p className="text-xs text-slate-400">لا توجد وحدات مربوطة بهذا المالك بعد.</p>
                ) : (
                  units
                    .filter((u) => u.owner_id === selectedOwner.id)
                    .map((u) => (
                      <div
                        key={u.id}
                        className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{u.title}</p>
                          <p className="text-slate-500 mt-0.5">
                            {UNIT_TYPE_LABELS[u.unit_type]} · {u.city} · {u.status}
                          </p>
                        </div>
                        <span className="font-bold text-[var(--brand-primary)] tabular-nums shrink-0">
                          {formatEGP(u.price)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>

            {currentUser.role === 'admin' && (
              <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleDelete(selectedOwner)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف المالك</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Owner Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingId ? 'تعديل بيانات المالك' : 'إضافة مالك جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم المالك *</label>
                <input
                  type="text"
                  required
                  value={form.full_name || ''}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف *</label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={form.phone || ''}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">واتساب</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={form.whatsapp || ''}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العنوان</label>
                <input
                  type="text"
                  value={form.address || ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات</label>
                <textarea
                  rows={3}
                  value={form.notes || ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[var(--brand-primary)] px-5 py-2 font-semibold text-white cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ المالك'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
