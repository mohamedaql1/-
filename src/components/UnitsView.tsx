import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Download,
  ImagePlus,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, compressImageToDataUrl, downloadCsv } from '../lib/api';
import {
  arabicIncludes,
  calcLandMetrics,
  formatEGP,
  formatNumber,
  UNIT_PURPOSE_LABELS,
  UNIT_TYPE_LABELS,
} from '../shared/arabic';
import type {
  DeedStatusType,
  FinishingType,
  LandUseType,
  Owner,
  Profile,
  RoadAccessType,
  Unit,
  UnitPurpose,
  UnitStatus,
  UnitType,
  WaterSourceType,
} from '../shared/types';

interface UnitsViewProps {
  currentUser: Profile;
  initialSelectedUnitId?: string | null;
  onClearInitialUnit?: () => void;
}

const UNIT_STATUSES: UnitStatus[] = ['متاحة', 'محجوزة', 'مباعة', 'مسحوبة'];
const FINISHING_OPTIONS: FinishingType[] = ['طوب أحمر', 'نصف تشطيب', 'تشطيب كامل', 'سوبر لوكس'];

export const UnitsView: React.FC<UnitsViewProps> = ({
  currentUser,
  initialSelectedUnitId,
  onClearInitialUnit,
}) => {
  const [units, setUnits] = useState<Unit[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('الكل');
  const [purposeFilter, setPurposeFilter] = useState<string>('الكل');
  const [statusFilter, setStatusFilter] = useState<string>('الكل');
  const [cityFilter, setCityFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');

  // Detail & Form
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Unit>>({
    unit_type: 'apartment',
    purpose: 'sale',
    governorate: 'كفر الشيخ',
    city: 'دسوق',
    status: 'متاحة',
    is_negotiable: true,
    images: [],
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const ownerMap = useMemo(() => new Map(owners.map((o) => [o.id, o])), [owners]);

  const load = async () => {
    setLoading(true);
    try {
      const [uRes, oRes] = await Promise.all([api.getUnits(), api.getOwners()]);
      setUnits(uRes);
      setOwners(oRes);
      if (initialSelectedUnitId) {
        const match = uRes.find((u) => u.id === initialSelectedUnitId);
        if (match) setSelectedUnit(match);
        onClearInitialUnit?.();
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [initialSelectedUnitId]);

  const canEdit = (u: Unit) => currentUser.role === 'admin' || u.created_by === currentUser.id;

  const filtered = useMemo(() => {
    const maxP = maxPriceFilter ? Number(maxPriceFilter) : null;
    return units.filter((u) => {
      if (typeFilter !== 'الكل' && u.unit_type !== typeFilter) return false;
      if (purposeFilter !== 'الكل' && u.purpose !== purposeFilter) return false;
      if (statusFilter !== 'الكل' && u.status !== statusFilter) return false;
      if (cityFilter && !arabicIncludes(u.city, cityFilter) && !arabicIncludes(u.area_name, cityFilter)) {
        return false;
      }
      if (maxP && u.price > maxP) return false;
      if (search) {
        const ownerName = ownerMap.get(u.owner_id)?.full_name || '';
        const hit =
          arabicIncludes(u.title, search) ||
          arabicIncludes(u.city, search) ||
          arabicIncludes(u.area_name, search) ||
          arabicIncludes(u.description, search) ||
          arabicIncludes(ownerName, search);
        if (!hit) return false;
      }
      return true;
    });
  }, [units, typeFilter, purposeFilter, statusFilter, cityFilter, maxPriceFilter, search, ownerMap]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      owner_id: owners[0]?.id || '',
      unit_type: 'apartment',
      purpose: 'sale',
      title: '',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      area_name: '',
      address: '',
      price: 0,
      is_negotiable: true,
      status: 'متاحة',
      description: '',
      images: [],
      rooms: 3,
      bathrooms: 1,
      floor: 2,
      area_sqm: 120,
      finishing: 'تشطيب كامل',
      feddan_count: 1,
      qirat_count: 0,
      plots_count: 1,
      land_use: 'زراعي',
      water_source: 'ترعة',
      road_access: 'على طريق',
      deed_status: 'شهر عقاري',
      price_per_qirat: 0,
      total_price: 0,
    });
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (u: Unit) => {
    setEditingId(u.id);
    setForm({ ...u });
    setFormError(null);
    setShowForm(true);
  };

  // Bidirectional Feddan/Qirat calculator handlers
  const handleLandDimensionChange = (feddanVal: number, qiratVal: number) => {
    const { totalQirats } = calcLandMetrics(feddanVal, qiratVal);
    const pricePerQirat = Number(form.price_per_qirat) || 0;
    const totalPrice = totalQirats > 0 && pricePerQirat > 0 ? Math.round(totalQirats * pricePerQirat) : Number(form.total_price) || 0;
    setForm((prev) => ({
      ...prev,
      feddan_count: feddanVal,
      qirat_count: qiratVal,
      total_price: totalPrice,
      price: totalPrice || prev.price || 0,
    }));
  };

  const handlePricePerQiratChange = (ppq: number) => {
    const { totalQirats } = calcLandMetrics(form.feddan_count || 0, form.qirat_count || 0);
    const total = totalQirats > 0 ? Math.round(totalQirats * ppq) : 0;
    setForm((prev) => ({
      ...prev,
      price_per_qirat: ppq,
      total_price: total,
      price: total,
    }));
  };

  const handleTotalLandPriceChange = (total: number) => {
    const { totalQirats } = calcLandMetrics(form.feddan_count || 0, form.qirat_count || 0);
    const ppq = totalQirats > 0 ? Math.round(total / totalQirats) : 0;
    setForm((prev) => ({
      ...prev,
      total_price: total,
      price: total,
      price_per_qirat: ppq,
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingImage(true);
    setFormError(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 15 * 1024 * 1024) {
          throw new Error('الملف كبير جداً قبل الضغط');
        }
        const compressedDataUrl = await compressImageToDataUrl(file);
        const res = await api.uploadImage(file.name, compressedDataUrl);
        uploadedUrls.push(res.url);
      }
      setForm((prev) => ({
        ...prev,
        images: [...(prev.images || []), ...uploadedUrls],
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر رفع الصورة');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await api.updateUnit(editingId, form);
      } else {
        await api.createUnit(form);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ الوحدة');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: Unit) => {
    if (currentUser.role !== 'admin') return;
    await api.deleteUnit(u.id);
    setSelectedUnit(null);
    await load();
  };

  const landCalc = calcLandMetrics(form.feddan_count || 0, form.qirat_count || 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">الوحدات والعقارات</h2>
          <p className="text-xs text-slate-500 tabular-nums">المعروض حالياً: {filtered.length} وحدة</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-2 rounded-lg text-xs cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="عرض كروت"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-2 rounded-lg text-xs cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="عرض جدول"
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => downloadCsv('units')}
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
            <span>إضافة وحدة</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالعنوان أو المنطقة أو المالك..."
              className="w-full rounded-xl border border-slate-200 ps-9 pe-3 py-2 text-sm"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="الكل">كل الأنواع</option>
            <option value="apartment">شقق</option>
            <option value="land">أراضي زراعية</option>
            <option value="villa">فيلات / منازل</option>
            <option value="shop">محلات تجارية</option>
          </select>
          <select
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="الكل">بيع وإيجار</option>
            <option value="sale">للبيع</option>
            <option value="rent">للإيجار</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="الكل">كل الحالات</option>
            {UNIT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="number"
            value={maxPriceFilter}
            onChange={(e) => setMaxPriceFilter(e.target.value)}
            placeholder="أقصى سعر (ج.م)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
        </div>
        <div className="max-w-xs">
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="تصفية بالمدينة (دسوق، شبا، كفر الشيخ)..."
            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          لا توجد وحدات تطابق الفلتر الحالي.
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((u) => {
            const landInfo =
              u.unit_type === 'land'
                ? calcLandMetrics(u.feddan_count || 0, u.qirat_count || 0)
                : null;
            return (
              <article
                key={u.id}
                onClick={() => setSelectedUnit(u)}
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-4/3 bg-slate-100 relative overflow-hidden">
                    {u.images && u.images.length > 0 ? (
                      <img
                        src={u.images[0]}
                        alt={u.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400">
                        <Building2 className="w-8 h-8 mb-1" />
                        <span className="text-xs">{UNIT_TYPE_LABELS[u.unit_type]}</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent p-3 flex items-end justify-between text-white">
                      <span className="text-sm font-bold tabular-nums">{formatEGP(u.price)}</span>
                      <span className="text-xs font-medium">
                        {UNIT_PURPOSE_LABELS[u.purpose]} · {u.status}
                      </span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-slate-500 mb-1">
                      {UNIT_TYPE_LABELS[u.unit_type]} · {u.city} · {u.area_name}
                    </div>
                    <h3 className="font-display font-bold text-slate-900 text-sm leading-snug line-clamp-2">
                      {u.title}
                    </h3>

                    <div className="mt-2.5 text-xs text-slate-600 tabular-nums">
                      {u.unit_type === 'land' ? (
                        <span>
                          {u.feddan_count || 0} فدان و {u.qirat_count || 0} قيراط ({landInfo?.totalQirats} قيراط) ·{' '}
                          {u.water_source} · {u.deed_status}
                        </span>
                      ) : (
                        <span>
                          {u.area_sqm ? `${u.area_sqm} م²` : ''}
                          {u.rooms ? ` · ${u.rooms} غرف` : ''}
                          {typeof u.floor === 'number' ? ` · الدور ${u.floor}` : ''}
                          {u.finishing ? ` · ${u.finishing}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="truncate">المالك: {ownerMap.get(u.owner_id)?.full_name || '—'}</span>
                  {canEdit(u) && (
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 text-start font-semibold">الوحدة</th>
                  <th className="py-3 px-4 text-start font-semibold">النوع · الغرض</th>
                  <th className="py-3 px-4 text-start font-semibold">المنطقة</th>
                  <th className="py-3 px-4 text-end font-semibold">السعر</th>
                  <th className="py-3 px-4 text-start font-semibold">الحالة</th>
                  <th className="py-3 px-4 text-end font-semibold">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setSelectedUnit(u)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">{u.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {UNIT_TYPE_LABELS[u.unit_type]} · {UNIT_PURPOSE_LABELS[u.purpose]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {u.city} - {u.area_name}
                    </td>
                    <td className="py-3 px-4 text-end text-xs font-bold tabular-nums text-slate-900">
                      {formatEGP(u.price)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[var(--brand-primary)]">
                      {u.status}
                    </td>
                    <td className="py-3 px-4 text-end" onClick={(e) => e.stopPropagation()}>
                      {canEdit(u) && (
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unit Detail Modal */}
      {selectedUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-xs text-slate-500">
                  {UNIT_TYPE_LABELS[selectedUnit.unit_type]} · {UNIT_PURPOSE_LABELS[selectedUnit.purpose]} · {selectedUnit.status}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {selectedUnit.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUnit(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedUnit.images && selectedUnit.images.length > 0 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedUnit.images.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`${selectedUnit.title} ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-4/3 object-cover rounded-xl border border-slate-200"
                  />
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
              <div>
                <span className="text-xs text-slate-500 block">السعر المطلوب</span>
                <span className="font-display text-xl font-bold text-[var(--brand-primary)] tabular-nums">
                  {formatEGP(selectedUnit.price)}
                </span>
                {selectedUnit.is_negotiable && (
                  <span className="ms-2 text-xs text-slate-600">(قابل للتفاوض)</span>
                )}
              </div>
              <div className="text-xs text-slate-600 flex items-center gap-1">
                <MapPin className="w-4 h-4 text-[var(--brand-accent)]" />
                <span>
                  {selectedUnit.governorate} - {selectedUnit.city} - {selectedUnit.area_name}
                </span>
              </div>
            </div>

            {selectedUnit.unit_type === 'land' ? (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-y border-slate-100 py-4 tabular-nums">
                <div>
                  <span className="text-slate-400 block">المساحة</span>
                  <span className="font-semibold text-slate-900">
                    {selectedUnit.feddan_count || 0} فدان و {selectedUnit.qirat_count || 0} قيراط
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">إجمالي القراريط والمتر</span>
                  <span className="font-semibold text-slate-900">
                    {calcLandMetrics(selectedUnit.feddan_count || 0, selectedUnit.qirat_count || 0).totalQirats} قيراط (~
                    {formatNumber(calcLandMetrics(selectedUnit.feddan_count || 0, selectedUnit.qirat_count || 0).approxSqm)} م²)
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">سعر القيراط</span>
                  <span className="font-semibold text-slate-900">{formatEGP(selectedUnit.price_per_qirat)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">مصدر المياه</span>
                  <span className="font-semibold text-slate-900">{selectedUnit.water_source || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">الواجهة / الطريق</span>
                  <span className="font-semibold text-slate-900">{selectedUnit.road_access || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">الورق والملكية</span>
                  <span className="font-semibold text-slate-900">{selectedUnit.deed_status || '—'}</span>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-slate-100 py-4 tabular-nums">
                <div>
                  <span className="text-slate-400 block">المساحة</span>
                  <span className="font-semibold text-slate-900">{selectedUnit.area_sqm || '—'} م²</span>
                </div>
                <div>
                  <span className="text-slate-400 block">الغرف والحمامات</span>
                  <span className="font-semibold text-slate-900">
                    {selectedUnit.rooms || 0} غرف · {selectedUnit.bathrooms || 0} حمام
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">الدور والتشطيب</span>
                  <span className="font-semibold text-slate-900">
                    الدور {selectedUnit.floor ?? '—'} · {selectedUnit.finishing || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">المميزات</span>
                  <span className="font-semibold text-slate-900">
                    {[
                      selectedUnit.has_elevator ? 'أسانسير' : null,
                      selectedUnit.has_garage ? 'جراج' : null,
                      selectedUnit.furnished ? 'مفروشة' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'قياسي'}
                  </span>
                </div>
              </div>
            )}

            {selectedUnit.description && (
              <p className="mt-4 text-xs text-slate-700 leading-relaxed">{selectedUnit.description}</p>
            )}

            <div className="mt-4 text-xs text-slate-600">
              المالك: <strong>{ownerMap.get(selectedUnit.owner_id)?.full_name || '—'}</strong> ·{' '}
              <span className="tabular-nums">{ownerMap.get(selectedUnit.owner_id)?.phone || ''}</span>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end gap-2">
              {canEdit(selectedUnit) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedUnit;
                    setSelectedUnit(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>تعديل</span>
                </button>
              )}
              {currentUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleDelete(selectedUnit)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Add / Edit Unit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingId ? 'تعديل الوحدة' : 'إضافة وحدة جديدة'}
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

            {owners.length === 0 ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                يجب إضافة مالك واحد على الأقل من تبويب "الملاك" قبل إضافة وحدة جديدة.
              </div>
            ) : (
              <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">المالك *</label>
                  <select
                    required
                    value={form.owner_id || ''}
                    onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">اختر المالك...</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>{o.full_name} ({o.phone})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">نوع الوحدة *</label>
                  <select
                    value={form.unit_type || 'apartment'}
                    onChange={(e) => setForm({ ...form, unit_type: e.target.value as UnitType })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="apartment">شقة</option>
                    <option value="land">أرض زراعية</option>
                    <option value="villa">فيلا / منزل</option>
                    <option value="shop">محل تجاري</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الغرض</label>
                  <select
                    value={form.purpose || 'sale'}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value as UnitPurpose })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="sale">للبيع</option>
                    <option value="rent">للإيجار</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={form.status || 'متاحة'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as UnitStatus })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {UNIT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">عنوان الوحدة المختصر *</label>
                  <input
                    type="text"
                    required
                    value={form.title || ''}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder={
                      form.unit_type === 'land'
                        ? 'مثال: أرض زراعية 3 فدان و12 قيراط على ترعة - شباس'
                        : 'مثال: شقة 135م سوبر لوكس بشارع الاستاد - دسوق'
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">المدينة / المركز *</label>
                  <input
                    type="text"
                    required
                    value={form.city || ''}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="دسوق / شبا / كفر الشيخ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">المنطقة / الشارع *</label>
                  <input
                    type="text"
                    required
                    value={form.area_name || ''}
                    onChange={(e) => setForm({ ...form, area_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                {/* Dynamic Section: Agricultural Land with Feddan/Qirat Calculator */}
                {form.unit_type === 'land' ? (
                  <>
                    <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">حاسبة الأراضي الزراعية (الفدان = 24 قيراط)</span>
                        <span className="text-xs font-semibold text-[var(--brand-primary)] tabular-nums">
                          الإجمالي: {landCalc.totalQirats} قيراط (~{formatNumber(landCalc.approxSqm)} م²)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">عدد الأفدنة</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.feddan_count ?? 0}
                            onChange={(e) =>
                              handleLandDimensionChange(Number(e.target.value), Number(form.qirat_count || 0))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">عدد القراريط</label>
                          <input
                            type="number"
                            min="0"
                            max="23.99"
                            step="0.5"
                            value={form.qirat_count ?? 0}
                            onChange={(e) =>
                              handleLandDimensionChange(Number(form.feddan_count || 0), Number(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">سعر القيراط (ج.م)</label>
                          <input
                            type="number"
                            min="0"
                            value={form.price_per_qirat ?? 0}
                            onChange={(e) => handlePricePerQiratChange(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">السعر الإجمالي (ج.م)</label>
                          <input
                            type="number"
                            min="0"
                            value={form.total_price ?? 0}
                            onChange={(e) => handleTotalLandPriceChange(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-[var(--brand-primary)] tabular-nums"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">عدد القطع</label>
                      <input
                        type="number"
                        min="1"
                        value={form.plots_count ?? 1}
                        onChange={(e) => setForm({ ...form, plots_count: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">الاستخدام</label>
                      <select
                        value={form.land_use || 'زراعي'}
                        onChange={(e) => setForm({ ...form, land_use: e.target.value as LandUseType })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                      >
                        <option value="زراعي">زراعي</option>
                        <option value="بناء">بناء</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">مصدر المياه</label>
                      <select
                        value={form.water_source || 'ترعة'}
                        onChange={(e) => setForm({ ...form, water_source: e.target.value as WaterSourceType })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                      >
                        <option value="ترعة">ترعة</option>
                        <option value="بئر">بئر</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">الوصول / الطريق</label>
                      <select
                        value={form.road_access || 'على طريق'}
                        onChange={(e) => setForm({ ...form, road_access: e.target.value as RoadAccessType })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                      >
                        <option value="على طريق">على طريق</option>
                        <option value="داخل">داخل</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">الوضع القانوني</label>
                      <select
                        value={form.deed_status || 'شهر عقاري'}
                        onChange={(e) => setForm({ ...form, deed_status: e.target.value as DeedStatusType })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                      >
                        <option value="شهر عقاري">شهر عقاري</option>
                        <option value="عقد ابتدائي">عقد ابتدائي</option>
                        <option value="وضع يد">وضع يد</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">السعر (ج.م) *</label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={form.price ?? 0}
                        onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">المساحة (م²)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.area_sqm ?? 0}
                        onChange={(e) => setForm({ ...form, area_sqm: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">الدور</label>
                      <input
                        type="number"
                        value={form.floor ?? 0}
                        onChange={(e) => setForm({ ...form, floor: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">عدد الغرف</label>
                      <input
                        type="number"
                        min="0"
                        value={form.rooms ?? 0}
                        onChange={(e) => setForm({ ...form, rooms: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">عدد الحمامات</label>
                      <input
                        type="number"
                        min="0"
                        value={form.bathrooms ?? 1}
                        onChange={(e) => setForm({ ...form, bathrooms: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">التشطيب</label>
                      <select
                        value={form.finishing || 'تشطيب كامل'}
                        onChange={(e) => setForm({ ...form, finishing: e.target.value as FinishingType })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                      >
                        {FINISHING_OPTIONS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!form.has_elevator}
                          onChange={(e) => setForm({ ...form, has_elevator: e.target.checked })}
                        />
                        <span>يوجد أسانسير</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!form.has_garage}
                          onChange={(e) => setForm({ ...form, has_garage: e.target.checked })}
                        />
                        <span>يوجد جراج</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!form.furnished}
                          onChange={(e) => setForm({ ...form, furnished: e.target.checked })}
                        />
                        <span>مفروشة</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!form.is_negotiable}
                          onChange={(e) => setForm({ ...form, is_negotiable: e.target.checked })}
                        />
                        <span>قابل للتفاوض</span>
                      </label>
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">الوصف والمميزات</label>
                  <textarea
                    rows={3}
                    value={form.description || ''}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                {/* Image Upload */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    صور الوحدة (تُضغط تلقائياً قبل الرفع، بحد أقصى 5 ميجا للصورة)
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <ImagePlus className="w-4 h-4 text-[var(--brand-primary)]" />
                      <span>{uploadingImage ? 'جاري ضغط ورفع الصور...' : 'اختر صور من الجهاز'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={uploadingImage}
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {form.images && form.images.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {form.images.map((url, idx) => (
                        <div key={idx} className="relative aspect-4/3 rounded-xl overflow-hidden border border-slate-200">
                          <img src={url} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                images: (prev.images || []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="absolute top-1 end-1 rounded-full bg-slate-950/70 p-1 text-white cursor-pointer"
                            aria-label="حذف الصورة"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving || uploadingImage}
                    className="rounded-xl bg-[var(--brand-primary)] px-5 py-2 font-semibold text-white cursor-pointer"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ الوحدة'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
