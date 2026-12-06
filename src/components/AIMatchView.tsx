import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowUpLeft, Building2, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { formatEGP, UNIT_PURPOSE_LABELS, UNIT_TYPE_LABELS } from '../shared/arabic';
import type { AIMatchResponse, Client } from '../shared/types';

interface AIMatchViewProps {
  prefillClient: Client | null;
  onClearPrefill: () => void;
  onOpenUnit: (unitId: string) => void;
}

const EXAMPLE_PROMPTS = [
  'معايا عميل عنده 900 ألف، عايز شقة 3 غرف في دسوق تشطيب كويس ويفضّل دور عالي',
  'مطلوب أرض زراعية في شباس من 2 إلى 4 فدان ري بحاري وعقد مسجل',
  'مطلوب محل للإيجار في وسط دسوق في حدود 10 آلاف شهرياً',
];

export const AIMatchView: React.FC<AIMatchViewProps> = ({
  prefillClient,
  onClearPrefill,
  onOpenUnit,
}) => {
  const [queryText, setQueryText] = useState('');
  const [clientId, setClientId] = useState<string | undefined>(undefined);
  const [quota, setQuota] = useState<{ remainingToday: number; dailyLimit: number }>({
    remainingToday: 20,
    dailyLimit: 20,
  });
  const [result, setResult] = useState<AIMatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuota = async () => {
    try {
      const q = await api.getAiQuota();
      setQuota({ remainingToday: q.remainingToday, dailyLimit: q.dailyLimit });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadQuota();
  }, []);

  useEffect(() => {
    if (prefillClient) {
      const parts = [
        `عميل يبحث عن ${prefillClient.interest_type}`,
        prefillClient.client_type === 'مستأجر' ? 'للإيجار' : 'للشراء',
        prefillClient.budget_max
          ? `بميزانية حتى ${prefillClient.budget_max.toLocaleString('en-US')} جنيه`
          : '',
        prefillClient.city ? `في ${prefillClient.city}` : '',
        prefillClient.preferred_areas ? `(${prefillClient.preferred_areas})` : '',
        prefillClient.rooms_min ? `${prefillClient.rooms_min} غرف على الأقل` : '',
        prefillClient.finishing_pref ? `تشطيب ${prefillClient.finishing_pref}` : '',
        prefillClient.floor_pref ? `${prefillClient.floor_pref}` : '',
      ]
        .filter(Boolean)
        .join('، ');
      setQueryText(parts);
      setClientId(prefillClient.id);
      void runMatch(parts, prefillClient.id);
      onClearPrefill();
    }
  }, [prefillClient]);

  const runMatch = async (textToRun: string, linkedClientId?: string) => {
    if (!textToRun.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.matchUnitsAI({
        queryText: textToRun.trim(),
        clientId: linkedClientId,
      });
      setResult(res);
      setQuota({ remainingToday: res.remainingToday, dailyLimit: res.dailyLimit });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ المطابقة');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runMatch(queryText, clientId);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            المطابقة الذكية بين طلب العميل والوحدات (AI)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            اكتب مواصفات العميل بكلامك العادي وسيقارن النظام طلبك بكل الوحدات المتاحة ويرتب أفضل 5 اختيارات.
          </p>
        </div>
        <div className="text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl px-3.5 py-2 tabular-nums shrink-0">
          الرصيد اليومي: {quota.remainingToday} / {quota.dailyLimit}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            وصف طلب العميل (ميزانية، نوع، مدينة، غرف، تشطيب)
          </label>
          <textarea
            rows={3}
            required
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (clientId) setClientId(undefined);
            }}
            placeholder="مثال: معايا عميل عنده 900 ألف، عايز شقة 3 غرف في دسوق، تشطيب كويس، ويفضّل دور عالي"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setQueryText(sample);
                setClientId(undefined);
              }}
              className="text-start text-[11px] text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>حماية الخصوصية: لا يتم إرسال اسم العميل أو رقمه القومي أو هاتفه لمزوّد الذكاء الاصطناعي.</span>
          </div>

          <button
            type="submit"
            disabled={loading || quota.remainingToday <= 0}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[var(--brand-accent)]" />
            <span>{loading ? 'جاري تحليل الوحدات...' : 'اقترح وحدات'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {result.usedFallback && result.fallbackNotice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              تنبيه: {result.fallbackNotice} (يتم الترتيب تلقائياً وفق السعر والمنطقة والغرف).
            </div>
          )}

          <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-800">
            <span className="font-bold text-[var(--brand-primary)]">الملخص: </span>
            {result.summary}
          </div>

          {result.matches.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-600">
              لا توجد وحدات متاحة حالياً تطابق هذه المواصفات في المكتب. جرّب تعديل الميزانية أو المنطقة.
            </div>
          ) : (
            <div className="space-y-3">
              {result.matches.map((m, index) => {
                const u = m.unit;
                if (!u) return null;
                return (
                  <div
                    key={m.unit_id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
                  >
                    <div className="flex items-start gap-3.5 flex-1">
                      {u.images && u.images.length > 0 ? (
                        <img
                          src={u.images[0]}
                          alt={u.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <Building2 className="w-6 h-6" />
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[var(--brand-accent)] tabular-nums">
                            #{index + 1} · نسبة التطابق {m.score}%
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">
                            {UNIT_TYPE_LABELS[u.unit_type]} · {UNIT_PURPOSE_LABELS[u.purpose]} · {u.city}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-slate-900 text-sm">{u.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{m.reason}</p>
                        <p className="text-xs font-bold text-[var(--brand-primary)] tabular-nums">
                          {formatEGP(u.price)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenUnit(u.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      <span>افتح الوحدة</span>
                      <ArrowUpLeft className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
