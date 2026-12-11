const ORG_TOKEN_KEY = 'eventcraft_org_token';
const ADMIN_TOKEN_KEY = 'eventcraft_admin_token';

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[] | string>;

  constructor(
    message: string,
    status: number,
    fieldErrors?: Record<string, string[] | string>
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function getOrgToken(): string | null {
  return localStorage.getItem(ORG_TOKEN_KEY);
}

export function setOrgToken(token: string | null) {
  if (token) {
    localStorage.setItem(ORG_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ORG_TOKEN_KEY);
  }
}

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { authMode?: 'org' | 'admin' | 'none' } = {}
): Promise<T> {
  const { authMode = 'org', headers, body, ...rest } = options;

  const requestHeaders = new Headers(headers || {});
  if (!(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (authMode === 'org') {
    const token = getOrgToken();
    if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  } else if (authMode === 'admin') {
    const token = getAdminToken();
    if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...rest,
    headers: requestHeaders,
    body,
    credentials: 'include',
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(
      payload?.error || `Request failed with status ${response.status}`,
      response.status,
      payload?.fieldErrors
    );
  }

  return payload as T;
}

export async function uploadImageAsset(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await apiRequest<{ url: string }>('/api/org/upload', {
    method: 'POST',
    body: fd,
    authMode: 'org',
  });
  return res.url;
}

export async function downloadCsvExport(eventId: string, slug: string): Promise<void> {
  const token = getOrgToken();
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`/api/events/${eventId}/registrations/export`, {
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error('Failed to export participants CSV.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-participants.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
