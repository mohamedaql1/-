import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2, X } from 'lucide-react';
import { api, downloadCsv } from '../lib/api';
import { formatCairoDate, formatEGP, getCairoTodayDate } from '../shared/arabic';
import type { Client, Deal, DealStage, Profile, Unit } from '../shared/types';

interface DealsViewProps {
  currentUser: Profile;
  profiles: Profile[];
}

const DEAL_STAGES: DealStage[] = ['مبدئي', 'معاينة', 'تفاوض', 'تعاقد', 'مكتمل', 'ملغي'];

export const DealsView: React.FC<DealsViewProps> = ({ currentUser, profiles }) => {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<string>('الكل');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<Deal>>({
    stage: 'مبدئي',
    agreed_price: 0,
    commission_amount: 0,
    commission_paid: false,
    deal_date: getCairoTodayDate(),
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const staffMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, cRes, uRes] = await Promise.all([api.getDeals(), api.getClients(), api.getUnits()]);
      setDeals(dRes);
      setClients(cRes);
      setUnits(uRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () => deals.filter((d) => stageFilter === 'الكل' || d.stage === stageFilter),
    [deals, stageFilter]
  );

  const commissionTotals = useMemo(() => {
    let paid = 0;
    let pending = 0;
    for (const d of filtered) {
      if (d.commission_amount === null) continue;
      if (d.stage === 'ملغي') continue;
      if (d.commission_paid) paid += d.commission_amount;
      else pending += d.commission_amount;
    }
    return { paid, pending };
  }, [filtered]);

  const canModifyDeal = (d: Deal) => currentUser.role === 'admin' || d.employee_id === currentUser.id;

  const handleStageChange = async (deal: Deal, newStage: DealStage) => {
    await api.updateDeal(deal.id, { stage: newStage });
    await load();
  };

  const handleTogglePaid = async (deal: Deal) => {
    await api.updateDeal(deal.id, { commission_paid: !deal.commission_paid });
    await load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await api.createDeal(form);
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تسجيل الديل');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (d: Deal) => {
    if (currentUser.role !== 'admin') return;
    await api.deleteDeal(d.id);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">إدارة الديلز والعمولات</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            {currentUser.role === 'admin'
              ? `إجمالي العمولات المحصّلة: ${formatEGP(commissionTotals.paid)} · تحت التحصيل: ${formatEGP(commissionTotals.pending)}`
              : `عمولاتك المحصّلة: ${formatEGP(commissionTotals.paid)} · تحت التحصيل: ${formatEGP(commissionTotals.pending)}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCsv('deals')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({
                client_id: clients[0]?.id || '',
                unit_id: units[0]?.id || '',
                employee_id: currentUser.id,
                stage: 'مبدئي',
                agreed_price: units[0]?.price || 0,
                commission_amount: 0,
                commission_paid: false,
                deal_date: getCairoTodayDate(),
                notes: '',
              });
              setFormError(null);
              setShowForm(true);
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل ديل</span>
          </button>
        </div>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['الكل', ...DEAL_STAGES].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              stageFilter === st
                ? 'bg-[var(--brand-primary)] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          لا توجد ديلز في هذه المرحلة.
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 text-start font-semibold">العميل والوحدة</th>
                  <th className="py-3 px-4 text-start font-semibold">المسؤول</th>
                  <th className="py-3 px-4 text-end font-semibold">السعر المتفق عليه</th>
                  <th className="py-3 px-4 text-end font-semibold">العمولة</th>
                  <th className="py-3 px-4 text-start font-semibold">المرحلة</th>
                  <th className="py-3 px-4 text-start font-semibold">التاريخ</th>
                  {currentUser.role === 'admin' && (
                    <th className="py-3 px-4 text-end font-semibold">حذف</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => {
                  const client = clientMap.get(d.client_id);
                  const unit = unitMap.get(d.unit_id);
                  const editable = canModifyDeal(d);
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{client?.full_name || 'عميل'}</div>
                        <div className="text-xs text-slate-500 truncate max-w-xs">
                          {unit?.title || 'وحدة'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {staffMap.get(d.employee_id) || '—'}
                      </td>
                      <td className="py-3 px-4 text-end text-xs font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatEGP(d.agreed_price)}
                      </td>
                      <td className="py-3 px-4 text-end text-xs tabular-nums whitespace-nowrap">
                        {d.commission_amount === null ? (
                          <span className="text-slate-400">خاص بالمسؤول</span>
                        ) : (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-bold text-[var(--brand-accent)]">
                              {formatEGP(d.commission_amount)}
                            </span>
                            {editable && (
                              <button
                                type="button"
                                onClick={() => handleTogglePaid(d)}
                                className={`text-[11px] font-semibold cursor-pointer ${
                                  d.commission_paid ? 'text-emerald-700' : 'text-amber-700 underline'
                                }`}
                              >
                                {d.commission_paid ? 'تم التحصيل' : 'تعليم كمحصّلة'}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {editable ? (
                          <select
                            value={d.stage}
                            onChange={(e) => handleStageChange(d, e.target.value as DealStage)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-800"
                          >
                            {DEAL_STAGES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-semibold text-slate-700">{d.stage}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {formatCairoDate(d.deal_date)}
                      </td>
                      {currentUser.role === 'admin' && (
                        <td className="py-3 px-4 text-end">
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Deal Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">تسجيل ديل جديد</h3>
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

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العميل *</label>
                <select
                  required
                  value={form.client_id || ''}
                  onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الوحدة *</label>
                <select
                  required
                  value={form.unit_id || ''}
                  onChange={(e) => {
                    const u = units.find((item) => item.id === e.target.value);
                    setForm({
                      ...form,
                      unit_id: e.target.value,
                      agreed_price: u ? u.price : form.agreed_price,
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>{u.title} ({formatEGP(u.price)})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">السعر المتفق عليه (ج.م)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.agreed_price ?? 0}
                    onChange={(e) => setForm({ ...form, agreed_price: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">قيمة العمولة (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.commission_amount ?? 0}
                    onChange={(e) => setForm({ ...form, commission_amount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">المرحلة</label>
                  <select
                    value={form.stage || 'مبدئي'}
                    onChange={(e) => setForm({ ...form, stage: e.target.value as DealStage })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {DEAL_STAGES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">تاريخ الديل</label>
                  <input
                    type="date"
                    required
                    value={form.deal_date || getCairoTodayDate()}
                    onChange={(e) => setForm({ ...form, deal_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              {currentUser.role === 'admin' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الموظف المسؤول</label>
                  <select
                    value={form.employee_id || currentUser.id}
                    onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.full_name}</option>
                    ))}
                  </select>
                </div>
              )}

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!form.commission_paid}
                  onChange={(e) => setForm({ ...form, commission_paid: e.target.checked })}
                />
                <span>تم تحصيل العمولة</span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات</label>
                <textarea
                  rows={2}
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
                  {saving ? 'جاري التسجيل...' : 'حفظ الديل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
