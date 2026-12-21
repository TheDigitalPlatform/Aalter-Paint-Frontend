import { getApiBaseUrl, getAuthHeaders, handleUnauthorizedSession } from './auth';

export interface QueueEffectSummary {
  open_orders_count: number;
  current_extra_attention_count: number;
  projected_extra_attention_count: number;
  projected_normal_check_count: number;
}

export interface ConfidenceThresholdData {
  threshold_percent: number;
  threshold_decimal: number;
  min_threshold_percent: number;
  max_threshold_percent: number;
  require_all_lines_above_threshold: boolean;
  queue_effect: QueueEffectSummary;
  updated_at?: string | null;
  updated_by_user_id?: number | null;
  updated_by_name?: string | null;
}

export interface ConfidenceThresholdPreviewData {
  threshold_percent: number;
  threshold_decimal: number;
  require_all_lines_above_threshold: boolean;
  queue_effect: QueueEffectSummary;
}

export interface ConfidenceThresholdUpdateData extends ConfidenceThresholdData {
  recalculated_open_orders_count: number;
  moved_to_extra_attention_count: number;
  moved_to_normal_check_count: number;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    handleUnauthorizedSession();
    throw new Error('Session expired');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(body?.message || `Request failed with status ${res.status}`);
  }
  return body.data as T;
}

export async function getConfidenceThreshold(): Promise<ConfidenceThresholdData> {
  const res = await fetch(`${getApiBaseUrl()}/settings/confidence-threshold`, {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
  });
  return parseJsonOrThrow<ConfidenceThresholdData>(res);
}

export async function previewConfidenceThreshold(
  thresholdPercent: number,
  requireAllLinesAboveThreshold: boolean
): Promise<ConfidenceThresholdPreviewData> {
  const params = new URLSearchParams({
    threshold_percent: String(thresholdPercent),
    require_all_lines_above_threshold: String(requireAllLinesAboveThreshold),
  });
  const res = await fetch(
    `${getApiBaseUrl()}/settings/confidence-threshold/preview?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        ...getAuthHeaders(),
      },
    }
  );
  return parseJsonOrThrow<ConfidenceThresholdPreviewData>(res);
}

export async function updateConfidenceThreshold(payload: {
  threshold_percent: number;
  require_all_lines_above_threshold: boolean;
}): Promise<ConfidenceThresholdUpdateData> {
  const res = await fetch(`${getApiBaseUrl()}/settings/confidence-threshold`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<ConfidenceThresholdUpdateData>(res);
}

