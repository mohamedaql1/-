import type {
  ActivityLog,
  AIMatchResponse,
  AttendanceRecord,
  AttendanceStatus,
  Client,
  ClientInteraction,
  Deal,
  OfficeSettings,
  Owner,
  Profile,
  Task,
  Unit,
} from '../shared/types';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let msg = 'حدث خطأ في الاتصال بالخادم';
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(msg);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadCsv(entity: 'clients' | 'units' | 'deals'): Promise<void> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(`/api/export/${entity}`, { headers });
  if (!res.ok) {
    throw new Error('تعذر تصدير الملف');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alaql-${entity}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Compress an image file in the browser before uploading (max width 1280px, JPEG 0.8)
 */
export function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة غير صالح'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة في المتصفح'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface DashboardResponse {
  kpis: {
    clientsCount: number;
    availableUnitsCount: number;
    totalUnitsCount: number;
    completedDealsMonthCount: number;
    completedDealsTotalCount: number;
    collectedCommissions: number;
    overdueTasksCount: number;
  };
  staffRows: Array<{
    id: string;
    full_name: string;
    role: 'admin' | 'employee';
    is_active: boolean;
    attendance_status: string;
    check_in_at: string | null;
    last_activity_summary: string;
    last_activity_at: string | null;
    open_tasks_count: number;
    deals_month_count: number;
  }>;
  recentActivity: ActivityLog[];
  alerts: {
    overdueTasks: Task[];
    overdueFollowUps: Client[];
  };
  myAttendance: AttendanceRecord | null;
  today: string;
}

export const api = {
  getAuthStatus: () => request<{ needsBootstrap: boolean; office: OfficeSettings }>('/api/auth/status'),
  bootstrap: (body: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    office_name?: string;
    seed_sample_data?: boolean;
  }) =>
    request<{ token: string; user: Profile; office: OfficeSettings }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: Profile; office: OfficeSettings }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getMe: () => request<{ user: Profile; office: OfficeSettings }>('/api/auth/me'),

  getDashboard: () => request<DashboardResponse>('/api/dashboard'),

  getProfiles: () => request<Profile[]>('/api/profiles'),
  createProfile: (body: {
    full_name: string;
    email: string;
    phone: string;
    role: 'admin' | 'employee';
    password: string;
  }) => request<Profile>('/api/profiles', { method: 'POST', body: JSON.stringify(body) }),
  updateProfile: (
    id: string,
    body: Partial<{
      full_name: string;
      phone: string;
      role: 'admin' | 'employee';
      is_active: boolean;
      password: string;
    }>
  ) => request<Profile>(`/api/profiles/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  updateOfficeSettings: (body: Partial<OfficeSettings>) =>
    request<OfficeSettings>('/api/settings/office', { method: 'PATCH', body: JSON.stringify(body) }),

  uploadImage: (filename: string, dataUrl: string) =>
    request<{ url: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename, dataUrl }),
    }),

  getClients: () => request<Client[]>('/api/clients'),
  createClient: (body: Partial<Client>) =>
    request<Client>('/api/clients', { method: 'POST', body: JSON.stringify(body) }),
  updateClient: (id: string, body: Partial<Client>) =>
    request<Client>(`/api/clients/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteClient: (id: string) => request<{ ok: boolean }>(`/api/clients/${id}`, { method: 'DELETE' }),
  getClientInteractions: (id: string) =>
    request<ClientInteraction[]>(`/api/clients/${id}/interactions`),
  addClientInteraction: (id: string, body: { type: ClientInteraction['type']; notes: string }) =>
    request<ClientInteraction>(`/api/clients/${id}/interactions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getOwners: () => request<Owner[]>('/api/owners'),
  createOwner: (body: Partial<Owner>) =>
    request<Owner>('/api/owners', { method: 'POST', body: JSON.stringify(body) }),
  updateOwner: (id: string, body: Partial<Owner>) =>
    request<Owner>(`/api/owners/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteOwner: (id: string) => request<{ ok: boolean }>(`/api/owners/${id}`, { method: 'DELETE' }),

  getUnits: () => request<Unit[]>('/api/units'),
  createUnit: (body: Partial<Unit>) =>
    request<Unit>('/api/units', { method: 'POST', body: JSON.stringify(body) }),
  updateUnit: (id: string, body: Partial<Unit>) =>
    request<Unit>(`/api/units/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteUnit: (id: string) => request<{ ok: boolean }>(`/api/units/${id}`, { method: 'DELETE' }),

  getDeals: () => request<Deal[]>('/api/deals'),
  createDeal: (body: Partial<Deal>) =>
    request<Deal>('/api/deals', { method: 'POST', body: JSON.stringify(body) }),
  updateDeal: (id: string, body: Partial<Deal>) =>
    request<Deal>(`/api/deals/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteDeal: (id: string) => request<{ ok: boolean }>(`/api/deals/${id}`, { method: 'DELETE' }),

  getTasks: () => request<{ tasks: Task[]; templates: Task[] }>('/api/tasks'),
  createTask: (body: Partial<Task>) =>
    request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id: string, body: Partial<Task>) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTask: (id: string) => request<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  getAttendance: (date?: string) =>
    request<AttendanceRecord[]>(date ? `/api/attendance?date=${encodeURIComponent(date)}` : '/api/attendance'),
  checkIn: () => request<AttendanceRecord>('/api/attendance/check-in', { method: 'POST' }),
  checkOut: () => request<AttendanceRecord>('/api/attendance/check-out', { method: 'POST' }),
  adminSetAttendance: (body: {
    user_id: string;
    work_date: string;
    status: AttendanceStatus;
    note?: string;
  }) => request<AttendanceRecord>('/api/attendance/admin', { method: 'POST', body: JSON.stringify(body) }),

  getActivity: () => request<ActivityLog[]>('/api/activity'),

  getAiQuota: () =>
    request<{ usedToday: number; remainingToday: number; dailyLimit: number; recent: unknown[] }>(
      '/api/ai/quota'
    ),
  matchUnitsAI: (body: { queryText: string; clientId?: string }) =>
    request<AIMatchResponse>('/api/ai/match', { method: 'POST', body: JSON.stringify(body) }),
};
