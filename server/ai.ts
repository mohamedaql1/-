import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import crypto from 'crypto';
import type { AIMatchItem, AIMatchResponse, Client, Unit } from '../src/shared/types.ts';
import {
  arabicIncludes,
  getCairoTodayDate,
  normalizeArabic,
  UNIT_PURPOSE_LABELS,
  UNIT_TYPE_LABELS,
} from '../src/shared/arabic.ts';
import { loadDb, mutateDb } from './db.ts';

export const AI_DAILY_LIMIT = 20;

const aiJsonSchema = z.object({
  matches: z
    .array(
      z.object({
        unit_id: z.string(),
        score: z.number().min(0).max(100),
        reason: z.string(),
      })
    )
    .max(5),
  summary: z.string(),
});

function extractBudgetFromText(text: string): number | null {
  const normalized = text.replace(/[,،]/g, '');
  const millionMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:مليون|ملايين)/);
  if (millionMatch) {
    return Math.round(parseFloat(millionMatch[1]) * 1_000_000);
  }
  const thousandMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:ألف|الف)/);
  if (thousandMatch) {
    return Math.round(parseFloat(thousandMatch[1]) * 1_000);
  }
  const plainNum = normalized.match(/\b(\d{4,9})\b/);
  if (plainNum) {
    return parseInt(plainNum[1], 10);
  }
  return null;
}

function extractRoomsFromText(text: string): number | null {
  const m = text.match(/(\d+)\s*(?:غرف|غرفه|أوض|اوض)/);
  return m ? parseInt(m[1], 10) : null;
}

function detectUnitTypeFromText(text: string): Unit['unit_type'] | null {
  const n = normalizeArabic(text);
  if (n.includes('شقه') || n.includes('شقق')) return 'apartment';
  if (n.includes('ارض') || n.includes('فدان') || n.includes('قيراط') || n.includes('زراعي')) return 'land';
  if (n.includes('محل') || n.includes('تجاري')) return 'shop';
  if (n.includes('فيلا') || n.includes('فيلات') || n.includes('منزل')) return 'villa';
  return null;
}

function detectPurposeFromText(text: string): Unit['purpose'] | null {
  const n = normalizeArabic(text);
  if (n.includes('ايجار') || n.includes('للايجار') || n.includes('استئجار')) return 'rent';
  if (n.includes('شراء') || n.includes('للبيع') || n.includes('تمليك') || n.includes('عايز شقه') || n.includes('مشتري')) {
    return 'sale';
  }
  return null;
}

/**
 * Rule-based local matching fallback so the page never breaks if AI provider fails or key is absent.
 */
function runRuleBasedFallback(
  queryText: string,
  candidates: Unit[],
  parsedNeeds: {
    budget?: number | null;
    unitType?: Unit['unit_type'] | null;
    purpose?: Unit['purpose'] | null;
    rooms?: number | null;
  }
): { matches: AIMatchItem[]; summary: string } {
  const nQuery = normalizeArabic(queryText);

  const scored = candidates
    .map((u) => {
      let score = 45;
      const reasons: string[] = [];

      if (parsedNeeds.unitType) {
        if (u.unit_type === parsedNeeds.unitType) {
          score += 20;
          reasons.push(`نوع الوحدة مطابق (${UNIT_TYPE_LABELS[u.unit_type]})`);
        } else {
          score -= 35;
        }
      }

      if (parsedNeeds.purpose) {
        if (u.purpose === parsedNeeds.purpose) {
          score += 8;
        } else {
          score -= 25;
        }
      }

      if (parsedNeeds.budget && parsedNeeds.budget > 0) {
        const ratio = u.price / parsedNeeds.budget;
        if (ratio >= 0.75 && ratio <= 1.15) {
          score += 22;
          reasons.push('السعر مناسب جداً للميزانية');
        } else if (ratio > 1.15 && ratio <= 1.35) {
          score += 8;
          reasons.push('السعر أعلى قليلاً من الميزانية وقد يقبل التفاوض');
        } else if (ratio < 0.75 && ratio >= 0.4) {
          score += 12;
          reasons.push('السعر أقل من الميزانية المتاحة');
        } else {
          score -= 40;
        }
      }

      if (parsedNeeds.rooms && u.rooms) {
        if (u.rooms >= parsedNeeds.rooms) {
          score += 12;
          reasons.push(`${u.rooms} غرف مناسبة للطلب`);
        } else {
          score -= 12;
        }
      }

      if (
        (u.city && arabicIncludes(nQuery, u.city)) ||
        (u.area_name && arabicIncludes(nQuery, u.area_name))
      ) {
        score += 15;
        reasons.push(`تقع في المنطقة المطلوبة (${u.city} - ${u.area_name})`);
      }

      if (u.finishing && (nQuery.includes('سوبر لوكس') || nQuery.includes('تشطيب كويس'))) {
        if (u.finishing === 'سوبر لوكس' || u.finishing === 'تشطيب كامل') {
          score += 8;
          reasons.push(`تشطيب ${u.finishing}`);
        }
      }

      if (nQuery.includes('دور عالي') && typeof u.floor === 'number' && u.floor >= 4) {
        score += 7;
        reasons.push(`الدور ${u.floor}${u.has_elevator ? ' بأسانسير' : ''}`);
      }

      const clamped = Math.max(0, Math.min(99, Math.round(score)));
      return {
        unit_id: u.id,
        score: clamped,
        reason: reasons.length > 0 ? reasons.join('، ') : `${UNIT_TYPE_LABELS[u.unit_type]} في ${u.city}`,
        unit: u,
      };
    })
    .filter((item) => item.score >= 45)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const summary =
    scored.length > 0
      ? `تم العثور على ${scored.length} وحدات متاحة قريبة من طلب العميل بناءً على النوع والميزانية والمنطقة.`
      : 'لا توجد وحدات متاحة حالياً تطابق هذه المواصفات والميزانية في قاعدة بيانات المكتب.';

  return { matches: scored, summary };
}

export function getRemainingAiQuota(userId: string): { usedToday: number; remainingToday: number } {
  const db = loadDb();
  const today = getCairoTodayDate();
  const usedToday = db.ai_matches.filter(
    (m) => m.user_id === userId && m.created_at.slice(0, 10) === today
  ).length;
  return {
    usedToday,
    remainingToday: Math.max(0, AI_DAILY_LIMIT - usedToday),
  };
}

export async function matchUnitsWithAI(params: {
  userId: string;
  queryText: string;
  clientContext?: Client | null;
}): Promise<AIMatchResponse> {
  const db = loadDb();
  const today = getCairoTodayDate();
  const usedToday = db.ai_matches.filter(
    (m) => m.user_id === params.userId && m.created_at.slice(0, 10) === today
  ).length;

  if (usedToday >= AI_DAILY_LIMIT) {
    throw new Error(`QUOTA_EXCEEDED:وصلت للحد الأقصى اليومي (${AI_DAILY_LIMIT} عملية مطابقة يومياً). يرجى المحاولة غداً.`);
  }

  const availableUnits = db.units.filter((u) => !u.deleted_at && u.status === 'متاحة');

  // PRIVACY: Never send client name, phone, whatsapp, email, or national_id to any AI provider.
  // Only anonymous property requirements (budget, type, city/area, rooms, finishing) are used.
  const anonymousRequirements = params.clientContext
    ? {
        interest_type: params.clientContext.interest_type,
        purpose: params.clientContext.client_type === 'مستأجر' ? 'rent' : 'sale',
        budget_min: params.clientContext.budget_min,
        budget_max: params.clientContext.budget_max,
        city: params.clientContext.city,
        preferred_areas: params.clientContext.preferred_areas,
        rooms_min: params.clientContext.rooms_min,
        area_min: params.clientContext.area_min,
        floor_pref: params.clientContext.floor_pref,
        finishing_pref: params.clientContext.finishing_pref,
      }
    : null;

  const detectedBudget =
    params.clientContext?.budget_max || extractBudgetFromText(params.queryText);
  const detectedType =
    (params.clientContext?.interest_type === 'شقة'
      ? 'apartment'
      : params.clientContext?.interest_type === 'أرض زراعية'
      ? 'land'
      : params.clientContext?.interest_type === 'محل'
      ? 'shop'
      : params.clientContext?.interest_type === 'فيلا'
      ? 'villa'
      : null) || detectUnitTypeFromText(params.queryText);
  const detectedPurpose =
    (params.clientContext?.client_type === 'مستأجر' ? 'rent' : null) ||
    detectPurposeFromText(params.queryText);
  const detectedRooms =
    params.clientContext?.rooms_min || extractRoomsFromText(params.queryText);

  // Narrow candidate list to keep prompt cost small (type + budget ±25%)
  let candidates = availableUnits.filter((u) => {
    if (detectedType && u.unit_type !== detectedType) return false;
    if (detectedPurpose && u.purpose !== detectedPurpose) return false;
    if (detectedBudget && detectedBudget > 0) {
      const minAcceptable = detectedBudget * 0.55;
      const maxAcceptable = detectedBudget * 1.25;
      if (u.price < minAcceptable || u.price > maxAcceptable) return false;
    }
    return true;
  });

  // Check if query explicitly targets an area/city we don't even have or absurd low budget
  const requestedTextNormalized = normalizeArabic(params.queryText);
  const hasExplicitUnknownPlace =
    (requestedTextNormalized.includes('الزمالك') ||
      requestedTextNormalized.includes('التجمع') ||
      requestedTextNormalized.includes('الشيخ زايد') ||
      requestedTextNormalized.includes('مدينتي')) &&
    !availableUnits.some(
      (u) =>
        arabicIncludes(params.queryText, u.city) ||
        arabicIncludes(params.queryText, u.area_name)
    );

  if (candidates.length === 0 && !detectedBudget && !hasExplicitUnknownPlace) {
    candidates = availableUnits.slice(0, 20);
  }

  const unitMap = new Map(availableUnits.map((u) => [u.id, u]));
  const modelName = process.env.AI_MODEL || 'gemini-4-hydrogen';
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;

  let matches: AIMatchItem[] = [];
  let summary = '';
  let usedFallback = false;
  let fallbackNotice: string | undefined;

  if (candidates.length === 0 || hasExplicitUnknownPlace) {
    matches = [];
    summary = 'لا توجد وحدات متاحة حالياً في المكتب تطابق المنطقة أو الميزانية المطلوبة.';
  } else if (!apiKey) {
    usedFallback = true;
    fallbackNotice = 'الترتيب ده بقواعد بسيطة، مش AI';
    const fb = runRuleBasedFallback(params.queryText, candidates, {
      budget: detectedBudget,
      unitType: detectedType,
      purpose: detectedPurpose,
      rooms: detectedRooms,
    });
    matches = fb.matches;
    summary = fb.summary;
  } else {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const compactUnits = candidates.slice(0, 25).map((u) => ({
        unit_id: u.id,
        title: u.title,
        type: UNIT_TYPE_LABELS[u.unit_type],
        purpose: UNIT_PURPOSE_LABELS[u.purpose],
        city: u.city,
        area_name: u.area_name,
        price_egp: u.price,
        is_negotiable: u.is_negotiable,
        rooms: u.rooms,
        floor: u.floor,
        area_sqm: u.area_sqm,
        finishing: u.finishing,
        has_elevator: u.has_elevator,
        feddan: u.feddan_count,
        qirat: u.qirat_count,
        water_source: u.water_source,
        deed_status: u.deed_status,
        description: u.description?.slice(0, 180),
      }));

      const prompt = [
        'أنت خبير تسويق عقاري في مكتب آل عقل للتسويق والاستثمار العقاري بمصر.',
        'قارن احتياج العميل (بدون أي بيانات شخصية) بقائمة الوحدات المتاحة فقط.',
        'ممنوع اختراع أي unit_id غير موجود في القائمة، ولو مفيش وحدة مناسبة بجد رجّع matches فاضية [].',
        `طلب العميل: ${params.queryText}`,
        anonymousRequirements ? `ملخص الاحتياجات المنظمة: ${JSON.stringify(anonymousRequirements)}` : '',
        `الوحدات المتاحة:\n${JSON.stringify(compactUnits)}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction:
            'أجب بصيغة JSON مطابقة للـ schema فقط. قيّم كل وحدة من 0 إلى 100 واكتب سبباً عربياً واضحاً ومختصراً لكل وحدة. لا تخترع وحدات غير موجودة.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    unit_id: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                  required: ['unit_id', 'score', 'reason'],
                },
              },
              summary: { type: Type.STRING },
            },
            required: ['matches', 'summary'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = aiJsonSchema.parse(JSON.parse(rawText));

      // Verify every returned unit_id exists in DB
      matches = parsed.matches
        .filter((m) => unitMap.has(m.unit_id))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((m) => ({
          unit_id: m.unit_id,
          score: Math.round(m.score),
          reason: m.reason,
          unit: unitMap.get(m.unit_id),
        }));
      summary = parsed.summary;
    } catch {
      usedFallback = true;
      fallbackNotice = 'الترتيب ده بقواعد بسيطة، مش AI';
      const fb = runRuleBasedFallback(params.queryText, candidates, {
        budget: detectedBudget,
        unitType: detectedType,
        purpose: detectedPurpose,
        rooms: detectedRooms,
      });
      matches = fb.matches;
      summary = fb.summary;
    }
  }

  await mutateDb((mutDb) => {
    mutDb.ai_matches.unshift({
      id: crypto.randomUUID(),
      user_id: params.userId,
      query_text: params.queryText,
      parsed_needs: {
        detectedBudget,
        detectedType,
        detectedPurpose,
        detectedRooms,
        ...(anonymousRequirements ?? {}),
      },
      results: matches.map(({ unit: _u, ...rest }) => rest),
      model: usedFallback ? 'local-rule-fallback' : modelName,
      used_fallback: usedFallback,
      created_at: new Date().toISOString(),
    });
    if (mutDb.ai_matches.length > 500) {
      mutDb.ai_matches.length = 500;
    }
  });

  const newRemaining = Math.max(0, AI_DAILY_LIMIT - (usedToday + 1));

  return {
    matches,
    summary,
    usedFallback,
    fallbackNotice,
    remainingToday: newRemaining,
    dailyLimit: AI_DAILY_LIMIT,
    model: usedFallback ? 'local-rule-fallback' : modelName,
  };
}
