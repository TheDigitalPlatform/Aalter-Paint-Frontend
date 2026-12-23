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

export interface MailboxRecognitionRuleStats {
  recognized_count_7d: number;
  untouched_count_7d: number;
}

export interface MailboxRecognitionRuleItem {
  id: number;
  mailbox: string;
  label: string;
  display_order: number;
  is_monitored: boolean;
  keywords: string;
  require_known_bc_sender: boolean;
  require_pdf_or_scan_attachment: boolean;
  stats: MailboxRecognitionRuleStats;
  updated_at?: string | null;
  updated_by_user_id?: number | null;
}

export interface MailboxRecognitionRulesResponse {
  rules: MailboxRecognitionRuleItem[];
}

export interface MailboxRecognitionRuleUpdateItem {
  mailbox: string;
  is_monitored: boolean;
  keywords: string;
  require_known_bc_sender: boolean;
  require_pdf_or_scan_attachment: boolean;
}

export async function getRecognitionRules(): Promise<MailboxRecognitionRulesResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/recognition-rules`, {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
  });
  return parseJsonOrThrow<MailboxRecognitionRulesResponse>(res);
}

export async function updateRecognitionRules(
  rules: MailboxRecognitionRuleUpdateItem[]
): Promise<MailboxRecognitionRulesResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/recognition-rules`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ rules }),
  });
  return parseJsonOrThrow<MailboxRecognitionRulesResponse>(res);
}

export interface NotificationPreferenceItem {
  id: number;
  event_key: string;
  label: string;
  display_order: number;
  in_app_enabled: boolean;
  email_enabled: boolean;
  updated_at?: string | null;
  updated_by_user_id?: number | null;
  updated_by_name?: string | null;
}

export interface NotificationPreferencesResponse {
  preferences: NotificationPreferenceItem[];
  notification_emails: string[];
}

export interface NotificationPreferenceUpdateItem {
  event_key: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
}

export interface NotificationPreferencesUpdateRequest {
  preferences: NotificationPreferenceUpdateItem[];
  notification_emails?: string[];
}

export async function getNotificationPreferences(): Promise<NotificationPreferencesResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/notification-preferences`, {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
  });
  return parseJsonOrThrow<NotificationPreferencesResponse>(res);
}

export async function updateNotificationPreferences(
  payload: NotificationPreferencesUpdateRequest
): Promise<NotificationPreferencesResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/notification-preferences`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<NotificationPreferencesResponse>(res);
}

export type OutlookStageKey =
  | 'email_recognized'
  | 'awaiting_check'
  | 'approved'
  | 'rejected';

export interface OutlookTagSettingItem {
  id: number;
  stage_key: OutlookStageKey;
  label: string;
  color: string;
  graph_color_preset: string;
  tag_name: string;
  display_order: number;
  updated_at?: string | null;
  updated_by_user_id?: number | null;
  updated_by_name?: string | null;
}

export interface OutlookTagsResponse {
  tags: OutlookTagSettingItem[];
  managed_tag_names: string[];
}

export interface OutlookTagUpdateItem {
  stage_key: OutlookStageKey;
  tag_name: string;
}

export interface OutlookTagsUpdateRequest {
  tags: OutlookTagUpdateItem[];
}

export async function getOutlookTags(): Promise<OutlookTagsResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/outlook-tags`, {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
  });
  return parseJsonOrThrow<OutlookTagsResponse>(res);
}

export async function updateOutlookTags(
  payload: OutlookTagsUpdateRequest
): Promise<OutlookTagsResponse> {
  const res = await fetch(`${getApiBaseUrl()}/settings/outlook-tags`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<OutlookTagsResponse>(res);
}

