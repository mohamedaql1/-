import React, { useEffect, useMemo, useState } from 'react';
import { Activity, CalendarCheck, Check, CheckSquare, Plus, Repeat, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatCairoDateTime, getCairoTodayDate } from '../shared/arabic';
import type {
  ActivityLog,
  AttendanceRecord,
  AttendanceStatus,
  Profile,
  Task,
  TaskPriority,
} from '../shared/types';

interface TasksAndActivityViewProps {
  currentUser: Profile;
  profiles: Profile[];
  onTasksChanged?: () => void;
}

export const TasksAndActivityView: React.FC<TasksAndActivityViewProps> = ({
  currentUser,
  profiles,
  onTasksChanged,
}) => {
  const [subTab, setSubTab] = useState<'tasks' | 'activity' | 'attendance'>('tasks');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [templates, setTemplates] = useState<Task[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [attendanceDate, setAttendanceDate] = useState(getCairoTodayDate());
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Task Modal (Admin)
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskForm, setTaskForm] = useState<Partial<Task>>({
    title: '',
    description: '',
    assigned_to: profiles[0]?.id || currentUser.id,
    due_date: `${getCairoTodayDate()}T16:00`,
    priority: 'عادي',
    is_recurring: false,
  });
  const [savingTask, setSavingTask] = useState(false);

  // Activity Filters
  const [actorFilter, setActorFilter] = useState<string>('الكل');
  const [actionFilter, setActionFilter] = useState<string>('الكل');

  const staffMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tRes, aRes, attRes] = await Promise.all([
        api.getTasks(),
        api.getActivity(),
        api.getAttendance(attendanceDate),
      ]);
      setTasks(tRes.tasks);
      setTemplates(tRes.templates);
      setLogs(aRes);
      setAttendanceList(attRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [attendanceDate]);

  const handleTaskStatus = async (task: Task, status: 'قيد التنفيذ' | 'تم') => {
    await api.updateTask(task.id, { status });
    await loadAll();
    onTasksChanged?.();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTask(true);
    try {
      await api.createTask(taskForm);
      setShowTaskForm(false);
      await loadAll();
      onTasksChanged?.();
    } finally {
      setSavingTask(false);
    }
  };

  const handleAdminAttendance = async (userId: string, status: AttendanceStatus) => {
    await api.adminSetAttendance({
      user_id: userId,
      work_date: attendanceDate,
      status,
    });
    await loadAll();
  };

  const filteredLogs = useMemo(
    () =>
      logs.filter((l) => {
        if (actorFilter !== 'الكل' && l.actor_id !== actorFilter) return false;
        if (actionFilter !== 'الكل' && l.action !== actionFilter) return false;
        return true;
      }),
    [logs, actorFilter, actionFilter]
  );

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              subTab === 'tasks' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>المهام اليومية</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('activity')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              subTab === 'activity' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>سجل النشاط</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              subTab === 'attendance' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>الحضور والانصراف</span>
          </button>
        </div>

        {subTab === 'tasks' && currentUser.role === 'admin' && (
          <button
            type="button"
            onClick={() => {
              setTaskForm({
                title: '',
                description: '',
                assigned_to: profiles[0]?.id || currentUser.id,
                due_date: `${getCairoTodayDate()}T16:00`,
                priority: 'عادي',
                is_recurring: false,
              });
              setShowTaskForm(true);
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>توزيع مهمة جديدة</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : subTab === 'tasks' ? (
        <div className="space-y-4">
          {tasks.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
              لا توجد مهام مسجلة حالياً.
            </div>
          ) : (
            <div className="space-y-2.5">
              {tasks.map((task) => {
                const isOverdue = task.status === 'متأخر';
                const isDone = task.status === 'تم';
                return (
                  <div
                    key={task.id}
                    className={`rounded-2xl bg-white border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isOverdue
                        ? 'border-red-300 bg-red-50/40'
                        : isDone
                        ? 'border-slate-200 opacity-75'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            isOverdue
                              ? 'text-red-700'
                              : isDone
                              ? 'text-emerald-700'
                              : 'text-[var(--brand-primary)]'
                          }`}
                        >
                          {task.status}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">الأولوية: {task.priority}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">
                          المسؤول: {staffMap.get(task.assigned_to) || 'موظف'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className={`tabular-nums ${isOverdue ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                          الموعد: {formatCairoDateTime(task.due_date)}
                        </span>
                      </div>
                      <h3
                        className={`font-semibold text-sm ${
                          isDone ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.description && (
                        <p className="text-xs text-slate-600">{task.description}</p>
                      )}
                    </div>

                    {!isDone && (
                      <div className="flex items-center gap-2 shrink-0">
                        {task.status !== 'قيد التنفيذ' && (
                          <button
                            type="button"
                            onClick={() => handleTaskStatus(task, 'قيد التنفيذ')}
                            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            قيد التنفيذ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleTaskStatus(task, 'تم')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>تم</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {currentUser.role === 'admin' && templates.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4">
              <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Repeat className="w-4 h-4 text-[var(--brand-accent)]" />
                <span>قوالب المهام المتكررة يومياً</span>
              </h4>
              <ul className="divide-y divide-slate-100 text-xs">
                {templates.map((tpl) => (
                  <li key={tpl.id} className="py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-800">{tpl.title}</span>
                    <span className="text-slate-500">
                      تُسند تلقائياً يومياً إلى: {staffMap.get(tpl.assigned_to)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : subTab === 'activity' ? (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-wrap gap-2.5">
            {currentUser.role === 'admin' && (
              <select
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
              >
                <option value="الكل">كل الموظفين</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </select>
            )}
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
            >
              <option value="الكل">كل العمليات</option>
              <option value="insert">إضافة</option>
              <option value="update">تعديل</option>
              <option value="delete">أرشفة / حذف</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">لا توجد سجلات مطابقة.</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredLogs.map((l) => (
                  <li
                    key={l.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{l.actor_name}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="text-slate-700">{l.summary}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatCairoDateTime(l.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label className="font-semibold text-slate-700">تاريخ الكشف:</label>
              <input
                type="date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs tabular-nums"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await api.checkIn();
                  await loadAll();
                }}
                className="rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                تسجيل حضوري الآن
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.checkOut();
                  await loadAll();
                }}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                تسجيل انصرافي
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
            <table className="w-full text-sm text-start">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 text-start font-semibold">الاسم</th>
                  <th className="py-3 px-4 text-start font-semibold">الحالة</th>
                  <th className="py-3 px-4 text-start font-semibold">الحضور</th>
                  <th className="py-3 px-4 text-start font-semibold">الانصراف</th>
                  {currentUser.role === 'admin' && (
                    <th className="py-3 px-4 text-end font-semibold">تعديل المدير</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(currentUser.role === 'admin'
                  ? profiles
                  : profiles.filter((p) => p.id === currentUser.id)
                ).map((staff) => {
                  const rec = attendanceList.find((a) => a.user_id === staff.id);
                  return (
                    <tr key={staff.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{staff.full_name}</td>
                      <td className="py-3 px-4 font-semibold">
                        <span
                          className={
                            rec?.status === 'حاضر'
                              ? 'text-emerald-700'
                              : rec?.status === 'إجازة'
                              ? 'text-amber-700'
                              : rec?.status === 'غايب'
                              ? 'text-red-700'
                              : 'text-slate-400'
                          }
                        >
                          {rec?.status || 'غير مسجل'}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">
                        {formatCairoDateTime(rec?.check_in_at)}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">
                        {formatCairoDateTime(rec?.check_out_at)}
                      </td>
                      {currentUser.role === 'admin' && (
                        <td className="py-3 px-4 text-end">
                          <select
                            value={rec?.status || ''}
                            onChange={(e) => {
                              if (e.target.value) {
                                void handleAdminAttendance(
                                  staff.id,
                                  e.target.value as AttendanceStatus
                                );
                              }
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white"
                          >
                            <option value="">اختر...</option>
                            <option value="حاضر">حاضر</option>
                            <option value="إجازة">إجازة</option>
                            <option value="غايب">غايب</option>
                          </select>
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

      {/* Admin Task Modal */}
      {showTaskForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">توزيع مهمة يومية</h3>
              <button
                type="button"
                onClick={() => setShowTaskForm(false)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">عنوان المهمة *</label>
                <input
                  type="text"
                  required
                  value={taskForm.title || ''}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  placeholder="مثال: متابعة عملاء فيسبوك الجدد"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الموظف المسؤول *</label>
                <select
                  required
                  value={taskForm.assigned_to || ''}
                  onChange={(e) => setTaskForm({ ...taskForm, assigned_to: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">موعد التسليم *</label>
                  <input
                    type="datetime-local"
                    required
                    value={taskForm.due_date || ''}
                    onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الأولوية</label>
                  <select
                    value={taskForm.priority || 'عادي'}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="عادي">عادي</option>
                    <option value="مهم">مهم</option>
                    <option value="عاجل">عاجل</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">تفاصيل المهمة</label>
                <textarea
                  rows={2}
                  value={taskForm.description || ''}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!taskForm.is_recurring}
                  onChange={(e) => setTaskForm({ ...taskForm, is_recurring: e.target.checked })}
                />
                <span>مهمة متكررة يومياً (تُضاف تلقائياً كل يوم)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTaskForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="rounded-xl bg-[var(--brand-primary)] px-5 py-2 font-semibold text-white cursor-pointer"
                >
                  {savingTask ? 'جاري الإسناد...' : 'حفظ المهمة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
