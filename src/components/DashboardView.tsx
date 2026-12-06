import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Users,
} from 'lucide-react';
import { api, type DashboardResponse } from '../lib/api';
import { formatCairoDateTime, formatEGP, formatNumber } from '../shared/arabic';
import type { Profile } from '../shared/types';

interface DashboardViewProps {
  currentUser: Profile;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ currentUser, onNavigate }) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendanceBusy, setAttendanceBusy] = useState(false);

  const load = async () => {
    try {
      setError(null);
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل لوحة التحكم');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCheckIn = async () => {
    setAttendanceBusy(true);
    try {
      await api.checkIn();
      await load();
    } finally {
      setAttendanceBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setAttendanceBusy(true);
    try {
      await api.checkOut();
      await load();
    } finally {
      setAttendanceBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error || 'تعذر تحميل البيانات'}
      </div>
    );
  }

  const { kpis, staffRows, recentActivity, alerts, myAttendance } = data;
  const checkedIn = !!myAttendance?.check_in_at;
  const checkedOut = !!myAttendance?.check_out_at;

  return (
    <div className="space-y-6">
      {/* Daily Attendance Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 p-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            أهلاً يا {currentUser.full_name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {checkedIn
              ? `تم تسجيل حضورك اليوم الساعة ${formatCairoDateTime(myAttendance?.check_in_at)}${
                  checkedOut ? ` · وانصرافك الساعة ${formatCairoDateTime(myAttendance?.check_out_at)}` : ''
                }`
              : 'لم تسجل حضورك اليوم بعد'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!checkedIn ? (
            <button
              type="button"
              disabled={attendanceBusy}
              onClick={handleCheckIn}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل حضور اليوم</span>
            </button>
          ) : !checkedOut ? (
            <button
              type="button"
              disabled={attendanceBusy}
              onClick={handleCheckOut}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل انصراف</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>تم تسجيل حضور وانصراف اليوم</span>
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('clients')}
          className="text-start rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">إجمالي العملاء</span>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(kpis.clientsCount)}
          </p>
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
            <span>عرض العملاء</span>
            <ArrowUpLeft className="w-3 h-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('units')}
          className="text-start rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">الوحدات المتاحة</span>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(kpis.availableUnitsCount)}
          </p>
          <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">
            من أصل {formatNumber(kpis.totalUnitsCount)} وحدة مسجلة
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('deals')}
          className="text-start rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">الديلز المكتملة</span>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(kpis.completedDealsMonthCount)}
          </p>
          <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">
            هذا الشهر · الإجمالي {formatNumber(kpis.completedDealsTotalCount)}
          </span>
        </button>

        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <span className="text-xs font-medium text-slate-500">
            {currentUser.role === 'admin' ? 'إجمالي العمولات المحصّلة' : 'عمولاتك المحصّلة'}
          </span>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[var(--brand-accent)] tabular-nums">
            {formatEGP(kpis.collectedCommissions)}
          </p>
          <span className="mt-1 block text-[11px] text-slate-500">من الديلز المكتملة المدفوعة</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="col-span-2 lg:col-span-1 text-start rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">مهام متأخرة</span>
          <p
            className={`mt-2 font-display text-2xl font-bold tabular-nums ${
              kpis.overdueTasksCount > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatNumber(kpis.overdueTasksCount)}
          </p>
          <span className="mt-1 block text-[11px] text-slate-500">
            {kpis.overdueTasksCount > 0 ? 'تحتاج متابعة فورية' : 'لا يوجد تأخير حالياً'}
          </span>
        </button>
      </div>

      {/* Alerts Row */}
      {(alerts.overdueTasks.length > 0 || alerts.overdueFollowUps.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {alerts.overdueTasks.length > 0 && (
            <div className="rounded-2xl bg-white border border-red-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>مهام فات موعدها ({alerts.overdueTasks.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
                >
                  فتح المهام
                </button>
              </div>
              <ul className="divide-y divide-slate-100">
                {alerts.overdueTasks.map((t) => (
                  <li key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate">{t.title}</span>
                    <span className="text-red-600 tabular-nums shrink-0">
                      {formatCairoDateTime(t.due_date)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {alerts.overdueFollowUps.length > 0 && (
            <div className="rounded-2xl bg-white border border-amber-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>عملاء متأخرة متابعتهم ({alerts.overdueFollowUps.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
                >
                  عرض العملاء
                </button>
              </div>
              <ul className="divide-y divide-slate-100">
                {alerts.overdueFollowUps.map((c) => (
                  <li key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate">
                      {c.full_name} · {c.interest_type}
                    </span>
                    <span className="text-amber-700 tabular-nums shrink-0">{c.phone}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Admin Staff Status Table (Attendance + Actual Productivity) */}
      {currentUser.role === 'admin' && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--brand-primary)]" />
              <h3 className="font-display text-base font-bold text-slate-900">
                متابعة فريق العمل اليوم (الحضور والنشاط الفعلي)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              إدارة الحضور والمهام
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">الموظف</th>
                  <th className="py-3 px-4 font-semibold text-start">الحالة اليوم</th>
                  <th className="py-3 px-4 font-semibold text-start">آخر نشاط مسجل</th>
                  <th className="py-3 px-4 font-semibold text-end">مهام مفتوحة</th>
                  <th className="py-3 px-4 font-semibold text-end">ديلز الشهر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {row.full_name}
                      <span className="ms-2 text-[11px] font-normal text-slate-500">
                        {row.role === 'admin' ? 'مدير' : 'موظف'}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                      <span
                        className={
                          row.attendance_status === 'حاضر'
                            ? 'text-emerald-700'
                            : row.attendance_status === 'إجازة'
                            ? 'text-amber-700'
                            : row.attendance_status === 'غايب'
                            ? 'text-red-700'
                            : 'text-slate-500'
                        }
                      >
                        {row.attendance_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {row.last_activity_summary}
                      {row.last_activity_at && (
                        <span className="block text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {formatCairoDateTime(row.last_activity_at)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-end tabular-nums font-semibold text-slate-800">
                      {formatNumber(row.open_tasks_count)}
                    </td>
                    <td className="py-3 px-4 text-end tabular-nums font-semibold text-slate-800">
                      {formatNumber(row.deals_month_count)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Recent Activity Log (Last 20 Actions) */}
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="font-display text-base font-bold text-slate-900">
            آخر الحركات في المكتب
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
          >
            سجل النشاط الكامل
          </button>
        </div>
        {recentActivity.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">لا توجد حركات مسجلة حتى الآن.</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentActivity.map((log) => (
              <li
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="text-slate-700">
                  <span className="font-semibold text-slate-900">{log.actor_name}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span>{log.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {formatCairoDateTime(log.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
