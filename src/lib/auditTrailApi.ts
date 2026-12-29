import { getApiBaseUrl, getAuthHeaders, handleUnauthorizedSession } from './auth';

export type AuditCategory = 'order' | 'ai' | 'bc_sync' | 'settings' | 'roles_and_access';

export interface AuditEventItem {
  id: number;
  occurred_at: string;
  category: AuditCategory | string;
  event_key: string;
  actor_type: string;
  actor_name: string;
  actor_badge: string;
  order_id: number | null;
  order_number: string | null;
  email_id: number | null;
  entity_type: string;
  entity_label: string | null;
  message: string;
  message_key: string;
  message_params: Record<string, unknown>;
  severity: string;
  workflow_key: string | null;
  n8n_execution_id: string | null;
}

export interface AuditCategoryCounts {
  all: number;
  order: number;
  ai: number;
  bc_sync: number;
  settings: number;
  roles_and_access: number;
}

export interface AuditTrailListData {
  items: AuditEventItem[];
  total: number;
  limit: number;
  offset: number;
  counts: AuditCategoryCounts;
}

export interface GetAuditTrailParams {
  category?: AuditCategory;
  order_number?: string;
  actor_type?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    handleUnauthorizedSession();
    throw new Error('Session expired');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(body?.message || body?.detail || `Request failed with status ${res.status}`);
  }
  return body.data as T;
}

export async function getAuditTrail(params: GetAuditTrailParams = {}): Promise<AuditTrailListData> {
  const search = new URLSearchParams();
  if (params.category) search.set('category', params.category);
  if (params.order_number?.trim()) search.set('order_number', params.order_number.trim());
  if (params.actor_type?.trim()) search.set('actor_type', params.actor_type.trim());
  if (params.q?.trim()) search.set('q', params.q.trim());
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  if (params.offset !== undefined) search.set('offset', String(params.offset));

  const qs = search.toString();
  const url = `${getApiBaseUrl()}/audit-trail${qs ? `?${qs}` : ''}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
  });
  return parseJsonOrThrow<AuditTrailListData>(res);
}

