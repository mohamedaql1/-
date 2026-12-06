import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, downloadCsv } from '../lib/api';
import {
  arabicIncludes,
  formatCairoDate,
  formatCairoDateTime,
  formatEGP,
  formatWhatsAppUrl,
} from '../shared/arabic';
import type {
  Client,
  ClientInteraction,
  ClientSource,
  ClientStatus,
  ClientType,
  Deal,
  InterestType,
  PaymentMethod,
  Profile,
} from '../shared/types';

interface ClientsViewProps {
  currentUser: Profile;
  profiles: Profile[];
  onSuggestUnitsForClient: (client: Client) => void;
}

const CLIENT_TYPES: ClientType[] = ['مشتري', 'مستأجر', 'بائع', 'مالك بيعرض'];
const INTEREST_TYPES: InterestType[] = ['شقة', 'أرض زراعية', 'محل', 'فيلا'];
const CLIENT_STATUSES: ClientStatus[] = ['جديد', 'قيد المتابعة', 'معاينة', 'تفاوض', 'تم التعاقد', 'مغلق'];
const CLIENT_SOURCES: ClientSource[] = ['فيسبوك', 'واتساب', 'معرض', 'توصية', 'اتصال مباشر', 'أخرى'];
const PAYMENT_METHODS: PaymentMethod[] = ['كاش', 'تقسيط'];

const emptyForm = (): Partial<Client> => ({
  full_name: '',
  phone: '',
  phone_2: '',
  whatsapp: '',
  email: '',
  national_id: '',
  address: '',
  governorate: 'كفر الشيخ',
  city: 'دسوق',
  client_type: 'مشتري',
  interest_type: 'شقة',
  budget_min: 0,
  budget_max: 900000,
  payment_method: 'كاش',
  preferred_areas: '',
  rooms_min: 3,
  area_min: 100,
  floor_pref: '',
  finishing_pref: '',
  notes: '',
  source: 'اتصال مباشر',
  status: 'جديد',
  assigned_to: '',
  next_follow_up: '',
});

export const ClientsView: React.FC<ClientsViewProps> = ({
  currentUser,
  profiles,
  onSuggestUnitsForClient,
}) => {
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('الكل');
  const [interestFilter, setInterestFilter] = useState<string>('الكل');
  const [staffFilter, setStaffFilter] = useState<string>('الكل');
  const [cityFilter, setCityFilter] = useState<string>('');
  const [maxBudgetFilter, setMaxBudgetFilter] = useState<string>('');

  // Form modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Client>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Detail modal
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [interactions, setInteractions] = useState<ClientInteraction[]>([]);
  const [newIntType, setNewIntType] = useState<ClientInteraction['type']>('اتصال');
  const [newIntNotes, setNewIntNotes] = useState('');
  const [addingInt, setAddingInt] = useState(false);

  const staffMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);

  const loadData = async () => {
    try {
      setError(null);
      const [cRes, dRes] = await Promise.all([api.getClients(), api.getDeals()]);
      setClients(cRes);
      setDeals(dRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل العملاء');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const openDetail = async (client: Client) => {
    setSelectedClient(client);
    try {
      const list = await api.getClientInteractions(client.id);
      setInteractions(list);
    } catch {
      setInteractions([]);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !newIntNotes.trim()) return;
    setAddingInt(true);
    try {
      const created = await api.addClientInteraction(selectedClient.id, {
        type: newIntType,
        notes: newIntNotes.trim(),
      });
      setInteractions((prev) => [created, ...prev]);
      setNewIntNotes('');
      await loadData();
    } finally {
      setAddingInt(false);
    }
  };

  const canEdit = (client: Client) =>
    currentUser.role === 'admin' ||
    client.created_by === currentUser.id ||
    client.assigned_to === currentUser.id;

  const filtered = useMemo(() => {
    const maxB = maxBudgetFilter ? Number(maxBudgetFilter) : null;
    return clients.filter((c) => {
      if (statusFilter !== 'الكل' && c.status !== statusFilter) return false;
      if (interestFilter !== 'الكل' && c.interest_type !== interestFilter) return false;
      if (staffFilter !== 'الكل' && c.assigned_to !== staffFilter) return false;
      if (cityFilter && !arabicIncludes(c.city, cityFilter) && !arabicIncludes(c.preferred_areas, cityFilter)) {
        return false;
      }
      if (maxB && c.budget_min > maxB) return false;
      if (search) {
        const match =
          arabicIncludes(c.full_name, search) ||
          arabicIncludes(c.phone, search) ||
          arabicIncludes(c.preferred_areas, search) ||
          arabicIncludes(c.city, search) ||
          arabicIncludes(c.notes, search);
        if (!match) return false;
      }
      return true;
    });
  }, [clients, statusFilter, interestFilter, staffFilter, cityFilter, maxBudgetFilter, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm(), assigned_to: currentUser.id });
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (client: Client) => {
    setEditingId(client.id);
    setForm({ ...client });
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await api.updateClient(editingId, form);
      } else {
        await api.createClient(form);
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (client: Client) => {
    if (currentUser.role !== 'admin') return;
    await api.deleteClient(client.id);
    setSelectedClient(null);
    await loadData();
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">إدارة العملاء</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            إجمالي المعروض: {filtered.length} عميل
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => downloadCsv('clients')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة عميل</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الهاتف أو المنطقة..."
              className="w-full rounded-xl border border-slate-200 ps-9 pe-3 py-2 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="الكل">كل الحالات</option>
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={interestFilter}
            onChange={(e) => setInterestFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="الكل">كل الاهتمامات</option>
            {INTEREST_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="الكل">كل الموظفين</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="تصفية بالمدينة أو المنطقة..."
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            value={maxBudgetFilter}
            onChange={(e) => setMaxBudgetFilter(e.target.value)}
            placeholder="أقصى ميزانية (ج.م)"
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs tabular-nums"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      {/* List / Table */}
      {loading ? (
        <div className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
          <p className="text-sm font-medium text-slate-600">لا يوجد عملاء يطابقون البحث الحالي</p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أول عميل</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">العميل</th>
                  <th className="py-3 px-4 font-semibold text-start">الهاتف</th>
                  <th className="py-3 px-4 font-semibold text-start">الطلب</th>
                  <th className="py-3 px-4 font-semibold text-end">الميزانية</th>
                  <th className="py-3 px-4 font-semibold text-start">الحالة · المسؤول</th>
                  <th className="py-3 px-4 font-semibold text-end">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openDetail(c)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.full_name}</div>
                      <div className="text-xs text-slate-500">
                        {c.city} {c.preferred_areas ? `· ${c.preferred_areas}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-xs font-medium text-slate-700" dir="ltr">
                      <span className="inline-block text-end w-full">{c.phone}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <span className="font-semibold">{c.interest_type}</span>
                      <span className="mx-1 text-slate-400">·</span>
                      <span>{c.client_type}</span>
                      <span className="mx-1 text-slate-400">·</span>
                      <span>{c.payment_method}</span>
                    </td>
                    <td className="py-3 px-4 text-end text-xs tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatEGP(c.budget_max || c.budget_min)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-semibold text-[var(--brand-primary)]">{c.status}</span>
                      <span className="block text-[11px] text-slate-500">
                        {staffMap.get(c.assigned_to) || 'غير معين'}
                      </span>
                    </td>
                    <td
                      className="py-3 px-4 text-end whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={`tel:${c.phone}`}
                          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="اتصال"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <a
                          href={formatWhatsAppUrl(c.whatsapp || c.phone)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50"
                          title="واتساب"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                        {canEdit(c) && (
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Client Detail Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {selectedClient.full_name}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedClient.client_type} · {selectedClient.interest_type} · {selectedClient.status} · المصدر: {selectedClient.source}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick actions */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={`tel:${selectedClient.phone}`}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200"
              >
                <Phone className="w-4 h-4" />
                <span className="tabular-nums">{selectedClient.phone}</span>
              </a>
              <a
                href={formatWhatsAppUrl(selectedClient.whatsapp || selectedClient.phone)}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="w-4 h-4" />
                <span>تواصل واتساب</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const target = selectedClient;
                  setSelectedClient(null);
                  onSuggestUnitsForClient(target);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>اقترح وحدات للعميل ده</span>
              </button>
              {canEdit(selectedClient) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedClient;
                    setSelectedClient(null);
                    openEdit(target);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>تعديل</span>
                </button>
              )}
              {currentUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleSoftDelete(selectedClient)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف</span>
                </button>
              )}
            </div>

            {/* Client Specs Grid */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-y border-slate-100 py-4">
              <div>
                <span className="text-slate-400 block">الميزانية</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatEGP(selectedClient.budget_min)} – {formatEGP(selectedClient.budget_max)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">الدفع</span>
                <span className="font-semibold text-slate-900">{selectedClient.payment_method}</span>
              </div>
              <div>
                <span className="text-slate-400 block">المدينة والمناطق</span>
                <span className="font-semibold text-slate-900">
                  {selectedClient.city} {selectedClient.preferred_areas ? `(${selectedClient.preferred_areas})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">الغرف / المساحة المطلوبة</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {selectedClient.rooms_min ? `${selectedClient.rooms_min} غرف` : '—'} ·{' '}
                  {selectedClient.area_min ? `${selectedClient.area_min} م²` : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">آخر تواصل</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCairoDate(selectedClient.last_contact_at)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">المتابعة القادمة</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCairoDateTime(selectedClient.next_follow_up)}
                </span>
              </div>
            </div>

            {selectedClient.notes && (
              <p className="mt-3 text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                {selectedClient.notes}
              </p>
            )}

            {/* Client Deals */}
            <div className="mt-5">
              <h4 className="text-xs font-bold text-slate-800 mb-2">الديلز المرتبطة بالعميل</h4>
              {deals.filter((d) => d.client_id === selectedClient.id).length === 0 ? (
                <p className="text-xs text-slate-400">لا توجد ديلز مسجلة لهذا العميل بعد.</p>
              ) : (
                <ul className="space-y-1.5">
                  {deals
                    .filter((d) => d.client_id === selectedClient.id)
                    .map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between text-xs rounded-xl border border-slate-200 px-3 py-2"
                      >
                        <span className="font-semibold text-slate-800">{d.stage}</span>
                        <span className="tabular-nums text-slate-700">{formatEGP(d.agreed_price)}</span>
                        <span className="tabular-nums text-slate-400">{formatCairoDate(d.deal_date)}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            {/* Interactions Log */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-800 mb-2">سجل المتابعات</h4>
              <form onSubmit={handleAddInteraction} className="flex flex-col sm:flex-row gap-2 mb-3">
                <select
                  value={newIntType}
                  onChange={(e) => setNewIntType(e.target.value as ClientInteraction['type'])}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="اتصال">اتصال</option>
                  <option value="واتساب">واتساب</option>
                  <option value="معاينة">معاينة</option>
                  <option value="اجتماع">اجتماع</option>
                </select>
                <input
                  type="text"
                  required
                  value={newIntNotes}
                  onChange={(e) => setNewIntNotes(e.target.value)}
                  placeholder="اكتب ملخص المكالمة أو المعاينة..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={addingInt}
                  className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
                >
                  {addingInt ? 'جاري الحفظ...' : 'إضافة متابعة'}
                </button>
              </form>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {interactions.length === 0 ? (
                  <p className="text-xs text-slate-400">لم تُسجّل متابعات لهذا العميل بعد.</p>
                ) : (
                  interactions.map((item) => (
                    <div key={item.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs border border-slate-100">
                      <div className="flex items-center justify-between text-slate-500 mb-1">
                        <span className="font-semibold text-slate-800">
                          {item.type} · {staffMap.get(item.employee_id) || 'موظف'}
                        </span>
                        <span className="tabular-nums text-[11px]">{formatCairoDateTime(item.created_at)}</span>
                      </div>
                      <p className="text-slate-700">{item.notes}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingId ? 'تعديل بيانات العميل' : 'إضافة عميل جديد'}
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
              <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم العميل *</label>
                <input
                  type="text"
                  required
                  value={form.full_name || ''}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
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
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الرقم القومي (اختياري)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.national_id || ''}
                  onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-end tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">نوع العميل</label>
                <select
                  value={form.client_type || 'مشتري'}
                  onChange={(e) => setForm({ ...form, client_type: e.target.value as ClientType })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {CLIENT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الاهتمام</label>
                <select
                  value={form.interest_type || 'شقة'}
                  onChange={(e) => setForm({ ...form, interest_type: e.target.value as InterestType })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {INTEREST_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الميزانية من (ج.م)</label>
                <input
                  type="number"
                  value={form.budget_min ?? 0}
                  onChange={(e) => setForm({ ...form, budget_min: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الميزانية إلى (ج.م)</label>
                <input
                  type="number"
                  value={form.budget_max ?? 0}
                  onChange={(e) => setForm({ ...form, budget_max: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">طريقة الدفع</label>
                <select
                  value={form.payment_method || 'كاش'}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {PAYMENT_METHODS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المدينة / المركز</label>
                <input
                  type="text"
                  value={form.city || ''}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">المناطق المفضلة</label>
                <input
                  type="text"
                  value={form.preferred_areas || ''}
                  onChange={(e) => setForm({ ...form, preferred_areas: e.target.value })}
                  placeholder="مثال: شارع الاستاد، حي دحروج، طريق شباس"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">أقل عدد غرف</label>
                <input
                  type="number"
                  value={form.rooms_min ?? ''}
                  onChange={(e) => setForm({ ...form, rooms_min: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">أقل مساحة (م²)</label>
                <input
                  type="number"
                  value={form.area_min ?? ''}
                  onChange={(e) => setForm({ ...form, area_min: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المصدر</label>
                <select
                  value={form.source || 'اتصال مباشر'}
                  onChange={(e) => setForm({ ...form, source: e.target.value as ClientSource })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {CLIENT_SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الحالة</label>
                <select
                  value={form.status || 'جديد'}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {CLIENT_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">موعد المتابعة القادمة</label>
                <input
                  type="datetime-local"
                  value={form.next_follow_up ? form.next_follow_up.slice(0, 16) : ''}
                  onChange={(e) => setForm({ ...form, next_follow_up: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              {currentUser.role === 'admin' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الموظف المسؤول</label>
                  <select
                    value={form.assigned_to || currentUser.id}
                    onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.full_name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={3}
                  value={form.notes || ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ العميل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
