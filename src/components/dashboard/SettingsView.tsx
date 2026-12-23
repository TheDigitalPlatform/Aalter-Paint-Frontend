import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  getConfidenceThreshold,
  getNotificationPreferences,
  getOutlookTags,
  getRecognitionRules,
  previewConfidenceThreshold,
  updateConfidenceThreshold,
  updateNotificationPreferences,
  updateOutlookTags,
  updateRecognitionRules,
  type MailboxRecognitionRuleItem,
  type NotificationPreferenceItem,
  type OutlookStageKey,
  type OutlookTagSettingItem,
  type QueueEffectSummary,
} from '../../lib/settingsApi';
import { INITIAL_ORDERS, type OrderItem } from '../../data/mockData';
import { useTranslation } from '../../context/LanguageContext';
import type { Language } from '../../locales/loadLocale';

interface SettingsViewProps {
  language?: Language;
  userName?: string;
}

interface NotificationPreference {
  k: string;
  labelNl: string;
  labelEn: string;
  app: boolean;
  mail: boolean;
  push: boolean;
}

interface OutlookTag {
  k: 'ontvangen' | 'review' | 'ok' | 'nok';
  whenNl: string;
  whenEn: string;
  color: string;
  colorNameNl: string;
  colorNameEn: string;
  label: string;
}

const INITIAL_NOTIFICATIONS: NotificationPreference[] = [
  {
    k: 'klaar',
    labelNl: 'Nieuwe order klaar voor controle',
    labelEn: 'New order ready for check',
    app: true,
    mail: false,
    push: false,
  },
  {
    k: 'aandacht',
    labelNl: 'Order vraagt extra aandacht',
    labelEn: 'Order requires extra attention',
    app: true,
    mail: true,
    push: false,
  },
  {
    k: 'wacht',
    labelNl: 'Order wacht langer dan 4 uur op validatie',
    labelEn: 'Order waiting longer than 4 hours for validation',
    app: true,
    mail: true,
    push: true,
  },
  {
    k: 'sync',
    labelNl: 'BC-synchronisatie mislukt',
    labelEn: 'BC synchronization failed',
    app: true,
    mail: true,
    push: true,
  },
  {
    k: 'config',
    labelNl: 'Wijziging aan drempel, herkenningsregels of rollen',
    labelEn: 'Change to threshold, recognition rules or roles',
    app: true,
    mail: false,
    push: false,
  },
];

const INITIAL_TAGS: OutlookTag[] = [
  {
    k: 'ontvangen',
    whenNl: 'Mail herkend',
    whenEn: 'Email recognized',
    color: '#2F6FEB',
    colorNameNl: 'blauw',
    colorNameEn: 'blue',
    label: 'Ontvangen',
  },
  {
    k: 'review',
    whenNl: 'Wacht op controle',
    whenEn: 'Awaiting check',
    color: '#E8590C',
    colorNameNl: 'oranje',
    colorNameEn: 'orange',
    label: 'In review',
  },
  {
    k: 'ok',
    whenNl: 'Goedgekeurd',
    whenEn: 'Approved',
    color: '#1F9D55',
    colorNameNl: 'groen',
    colorNameEn: 'green',
    label: 'Goedgekeurd',
  },
  {
    k: 'nok',
    whenNl: 'Afgewezen',
    whenEn: 'Rejected',
    color: '#6B6B6B',
    colorNameNl: 'grijs',
    colorNameEn: 'gray',
    label: 'Afgewezen',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  language: propLang,
  userName: _userName,
}) => {
  const { language: ctxLang } = useTranslation();
  const lang = propLang || ctxLang || 'NL';
  const isNl = lang === 'NL';

  // 1. Mailbox recognition rules state
  const [mailboxes, setMailboxes] = useState<MailboxRecognitionRuleItem[]>([]);
  const [savedMailboxes, setSavedMailboxes] = useState<MailboxRecognitionRuleItem[]>([]);
  const [loadingMb, setLoadingMb] = useState<boolean>(true);
  const [mbError, setMbError] = useState<string | null>(null);
  const [savingMb, setSavingMb] = useState<boolean>(false);
  const isMbCleanRef = useRef<boolean>(true);

  useEffect(() => {
    isMbCleanRef.current = JSON.stringify(mailboxes) === JSON.stringify(savedMailboxes);
  }, [mailboxes, savedMailboxes]);

  useEffect(() => {
    let cancelled = false;
    setLoadingMb(true);
    setMbError(null);

    const fetchRules = (isInitial: boolean) => {
      getRecognitionRules()
        .then((data) => {
          if (cancelled) return;
          const list = data.rules || [];
          setSavedMailboxes(list);
          if (isInitial || isMbCleanRef.current) {
            setMailboxes(list);
          }
          setMbError(null);
        })
        .catch((err) => {
          if (!cancelled && isInitial) {
            console.error('Failed to load recognition rules:', err);
            setMbError(
              err?.message ||
                (isNl
                  ? 'Kon herkenningsregels niet laden'
                  : 'Failed to load recognition rules')
            );
          }
        })
        .finally(() => {
          if (!cancelled && isInitial) setLoadingMb(false);
        });
    };

    fetchRules(true);
    const intervalId = window.setInterval(() => {
      fetchRules(false);
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isNl]);

  // 2. Confidence threshold state
  const [threshold, setThreshold] = useState<number>(65);
  const [reqAll, setReqAll] = useState<boolean>(true);
  const [draftThr, setDraftThr] = useState<number>(65);
  const [draftReqAll, setDraftReqAll] = useState<boolean>(true);
  const [thrLoaded, setThrLoaded] = useState<boolean>(false);
  const [savingThr, setSavingThr] = useState<boolean>(false);
  const [queueEffect, setQueueEffect] = useState<QueueEffectSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    getConfidenceThreshold()
      .then((data) => {
        if (cancelled) return;
        setThreshold(data.threshold_percent);
        setDraftThr(data.threshold_percent);
        setReqAll(data.require_all_lines_above_threshold);
        setDraftReqAll(data.require_all_lines_above_threshold);
        setQueueEffect(data.queue_effect);
        setThrLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load confidence threshold:', err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!thrLoaded) return;
    const timer = window.setTimeout(() => {
      previewConfidenceThreshold(draftThr, draftReqAll)
        .then((data) => setQueueEffect(data.queue_effect))
        .catch((err) => console.error('Failed to preview confidence threshold:', err));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [draftThr, draftReqAll, thrLoaded]);

  // 3. Notification preferences state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferenceItem[]>([]);
  const [savedNotifPrefs, setSavedNotifPrefs] = useState<NotificationPreferenceItem[]>([]);
  const [notificationEmails, setNotificationEmails] = useState<string[]>([]);
  const [savedNotificationEmails, setSavedNotificationEmails] = useState<string[]>([]);
  const [emailInput, setEmailInput] = useState<string>('');
  const [savingNotif, setSavingNotif] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    getNotificationPreferences()
      .then((data) => {
        if (cancelled) return;
        const prefs = data.preferences || [];
        const emails = data.notification_emails || [];
        setNotifPrefs(prefs);
        setSavedNotifPrefs(prefs);
        setNotificationEmails(emails);
        setSavedNotificationEmails(emails);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load notification preferences:', err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 4. Outlook tags state
  const [tags, setTags] = useState<OutlookTag[]>(INITIAL_TAGS);
  const [savedTags, setSavedTags] = useState<OutlookTag[]>(INITIAL_TAGS);
  const [savingTags, setSavingTags] = useState<boolean>(false);
  const isTagsDirtyRef = useRef<boolean>(false);

  const stageToLocalKey: Record<OutlookStageKey, OutlookTag['k']> = {
    email_recognized: 'ontvangen',
    awaiting_check: 'review',
    approved: 'ok',
    rejected: 'nok',
  };
  const localKeyToStage: Record<OutlookTag['k'], OutlookStageKey> = {
    ontvangen: 'email_recognized',
    review: 'awaiting_check',
    ok: 'approved',
    nok: 'rejected',
  };

  const mergeApiTags = (apiTags: OutlookTagSettingItem[]): OutlookTag[] => {
    const byLocalKey = new Map<OutlookTag['k'], OutlookTagSettingItem>();
    for (const item of apiTags) {
      const localKey = stageToLocalKey[item.stage_key];
      if (localKey) byLocalKey.set(localKey, item);
    }
    return INITIAL_TAGS.map((base) => {
      const match = byLocalKey.get(base.k);
      return match ? { ...base, label: match.tag_name } : base;
    });
  };

  useEffect(() => {
    isTagsDirtyRef.current = JSON.stringify(tags) !== JSON.stringify(savedTags);
  }, [tags, savedTags]);

  useEffect(() => {
    let cancelled = false;
    const fetchTags = async () => {
      try {
        const data = await getOutlookTags();
        if (cancelled || !data?.tags) return;
        const merged = mergeApiTags(data.tags);
        setSavedTags(merged);
        if (!isTagsDirtyRef.current) {
          setTags(merged);
        }
      } catch (err) {
        // Keep existing state on background poll failure
      }
    };

    fetchTags();
    const intervalId = window.setInterval(fetchTags, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  // Clean / Dirty checkers
  const isMbClean = JSON.stringify(mailboxes) === JSON.stringify(savedMailboxes);
  const isThrClean = draftThr === threshold && draftReqAll === reqAll;
  const isNotifClean =
    JSON.stringify(
      notifPrefs.map((p) => ({
        event_key: p.event_key,
        in_app_enabled: p.in_app_enabled,
        email_enabled: p.email_enabled,
      }))
    ) ===
      JSON.stringify(
        savedNotifPrefs.map((p) => ({
          event_key: p.event_key,
          in_app_enabled: p.in_app_enabled,
          email_enabled: p.email_enabled,
        }))
      ) && JSON.stringify(notificationEmails) === JSON.stringify(savedNotificationEmails);
  const isTagsClean = JSON.stringify(tags) === JSON.stringify(savedTags);

  // Handlers for mailbox recognition rules
  const updateMailbox = (mailbox: string, patch: Partial<MailboxRecognitionRuleItem>) => {
    setMailboxes((prev) =>
      prev.map((m) => (m.mailbox === mailbox ? { ...m, ...patch } : m))
    );
  };

  const handleSaveMb = async () => {
    if (savingMb || isMbClean) return;
    setSavingMb(true);
    try {
      const payload = mailboxes.map((m) => ({
        mailbox: m.mailbox,
        is_monitored: m.is_monitored,
        keywords: m.keywords,
        require_known_bc_sender: m.require_known_bc_sender,
        require_pdf_or_scan_attachment: m.require_pdf_or_scan_attachment,
      }));
      const data = await updateRecognitionRules(payload);
      const list = data.rules || [];
      setMailboxes(list);
      setSavedMailboxes(list);
      toast.success(
        isNl ? 'Herkenningsregels opgeslagen' : 'Recognition rules saved'
      );
    } catch (err: any) {
      toast.error(
        err?.message ||
          (isNl ? 'Opslaan van herkenningsregels mislukt' : 'Failed to save recognition rules')
      );
    } finally {
      setSavingMb(false);
    }
  };

  // Handlers for threshold
  const handleSaveThr = async () => {
    if (savingThr) return;
    setSavingThr(true);
    try {
      const data = await updateConfidenceThreshold({
        threshold_percent: draftThr,
        require_all_lines_above_threshold: draftReqAll,
      });
      setThreshold(data.threshold_percent);
      setDraftThr(data.threshold_percent);
      setReqAll(data.require_all_lines_above_threshold);
      setDraftReqAll(data.require_all_lines_above_threshold);
      setQueueEffect(data.queue_effect);
      toast.success(
        isNl
          ? `Drempel opgeslagen: ${data.threshold_percent}%`
          : `Threshold saved: ${data.threshold_percent}%`
      );
    } catch (err: any) {
      toast.error(
        err?.message ||
          (isNl ? 'Opslaan van drempel mislukt' : 'Failed to save threshold')
      );
    } finally {
      setSavingThr(false);
    }
  };

  // Handlers for notifications
  const toggleNotif = (eventKey: string, channel: 'in_app_enabled' | 'email_enabled') => {
    setNotifPrefs((prev) =>
      prev.map((n) => (n.event_key === eventKey ? { ...n, [channel]: !n[channel] } : n))
    );
  };

  const addEmailsFromText = (rawText: string) => {
    const parts = rawText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return;

    const valid: string[] = [];
    const invalid: string[] = [];
    for (const part of parts) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) {
        valid.push(part);
      } else {
        invalid.push(part);
      }
    }

    if (valid.length > 0) {
      setNotificationEmails((prev) => {
        const next = [...prev];
        for (const v of valid) {
          if (!next.includes(v)) next.push(v);
        }
        return next;
      });
    }
    if (invalid.length > 0) {
      toast.error(
        isNl
          ? `Ongeldig e-mailadres: ${invalid.join(', ')}`
          : `Invalid email address: ${invalid.join(', ')}`
      );
    }
    setEmailInput('');
  };

  const handleRemoveNotificationEmail = (emailToRemove: string) => {
    setNotificationEmails((prev) => prev.filter((e) => e !== emailToRemove));
  };

  const handleSaveNotif = async () => {
    if (savingNotif) return;
    setSavingNotif(true);
    try {
      const data = await updateNotificationPreferences({
        preferences: notifPrefs.map((p) => ({
          event_key: p.event_key,
          in_app_enabled: p.in_app_enabled,
          email_enabled: p.email_enabled,
        })),
        notification_emails: notificationEmails,
      });
      const prefs = data.preferences || [];
      const emails = data.notification_emails || [];
      setNotifPrefs(prefs);
      setSavedNotifPrefs(prefs);
      setNotificationEmails(emails);
      setSavedNotificationEmails(emails);
      toast.success(
        isNl ? 'Meldingsvoorkeuren opgeslagen' : 'Notification preferences saved'
      );
    } catch (err: any) {
      toast.error(
        err?.message ||
          (isNl ? 'Opslaan van meldingsvoorkeuren mislukt' : 'Failed to save notification preferences')
      );
    } finally {
      setSavingNotif(false);
    }
  };

  // Handlers for tags
  const updateTagLabel = (key: 'ontvangen' | 'review' | 'ok' | 'nok', label: string) => {
    setTags((prev) =>
      prev.map((t) => (t.k === key ? { ...t, label } : t))
    );
  };

  const handleSaveTags = async () => {
    if (savingTags || isTagsClean) return;
    setSavingTags(true);
    try {
      const payload = {
        tags: tags.map((t) => ({
          stage_key: localKeyToStage[t.k],
          tag_name: t.label.trim(),
        })),
      };
      const data = await updateOutlookTags(payload);
      const merged = data?.tags ? mergeApiTags(data.tags) : tags;
      setTags(merged);
      setSavedTags(merged);
      toast.success(
        isNl ? 'Outlook-tags opgeslagen' : 'Outlook tags saved'
      );
    } catch (err: any) {
      toast.error(
        err?.message ||
          (isNl ? 'Kon Outlook-tags niet opslaan' : 'Failed to save Outlook tags')
      );
    } finally {
      setSavingTags(false);
    }
  };

  // Calculate dynamic queue preview effect from INITIAL_ORDERS
  const pendingOrders: OrderItem[] = INITIAL_ORDERS.filter(
    (o) => o.st === 'pending' || o.st === 'aandacht' || o.st === 'klaar'
  );

  const draftAtt = pendingOrders.filter((o) => {
    const n = o.lines.length;
    const u = o.lines.filter((l) => l.conf < draftThr).length;
    const avg = n ? o.lines.reduce((sum, l) => sum + l.conf, 0) / n : 100;
    return draftReqAll ? u > 0 : avg < draftThr;
  }).length;

  const currentAtt = pendingOrders.filter((o) => {
    const n = o.lines.length;
    const u = o.lines.filter((l) => l.conf < threshold).length;
    const avg = n ? o.lines.reduce((sum, l) => sum + l.conf, 0) / n : 100;
    return reqAll ? u > 0 : avg < threshold;
  }).length;

  const openCount = queueEffect ? queueEffect.open_orders_count : pendingOrders.length;
  const previewDraftAtt = queueEffect ? queueEffect.projected_extra_attention_count : draftAtt;
  const previewCurrentAtt = queueEffect ? queueEffect.current_extra_attention_count : currentAtt;

  const previewText = isNl
    ? `met ${draftThr}% krijgen ${previewDraftAtt} van de ${openCount} open orders extra aandacht${
        draftThr !== threshold || draftReqAll !== reqAll ? ` (nu ${previewCurrentAtt})` : ''
      }. Alle ${openCount} worden nog steeds door een medewerker goedgekeurd.`
    : `with ${draftThr}%, ${previewDraftAtt} of the ${openCount} open orders require extra attention${
        draftThr !== threshold || draftReqAll !== reqAll ? ` (currently ${previewCurrentAtt})` : ''
      }. All ${openCount} orders are still approved by an employee.`;

  return (
    <div className="a-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Page Title & Subtitle */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <h1
          style={{
            margin: 0,
            fontFamily: "'Archivo', system-ui, sans-serif",
            fontWeight: 700,
            fontSize: '32px',
            lineHeight: 1.15,
            color: '#1A1A1A',
          }}
        >
          {isNl ? 'Instellingen' : 'Settings'}
        </h1>
        <p style={{ margin: 0, color: '#4D4D4D' }}>
          {isNl
            ? 'Elke wijziging komt in de audittrail.'
            : 'Every change is recorded in the audit trail.'}
        </p>
      </div>

      {/* ================= SECTION 1: HERKENNINGSREGELS ================= */}
      <section
        aria-label={isNl ? 'Herkenningsregels' : 'Recognition rules'}
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <h2
              style={{
                margin: 0,
                fontFamily: "'Archivo', system-ui, sans-serif",
                fontWeight: 700,
                fontSize: '19px',
                letterSpacing: 0,
                color: '#1A1A1A',
              }}
            >
              {isNl ? 'Herkenningsregels voor bestelmails' : 'Recognition rules for order emails'}
            </h2>
            <span style={{ fontSize: '14px', color: '#4D4D4D' }}>
              {isNl
                ? 'Enkel mails die aan de regels voldoen worden gelezen en getagd. Andere mails blijven ongewijzigd in Outlook.'
                : 'Only emails matching the rules are read and tagged. Other emails remain unchanged in Outlook.'}
            </span>
          </div>

          <button
            className="bd"
            onClick={handleSaveMb}
            disabled={isMbClean || savingMb}
            style={{
              minHeight: '44px',
              padding: '0 16px',
              background: '#FFFFFF',
              color: isMbClean || savingMb ? '#8C8C8C' : '#E20714',
              border: `1px solid ${isMbClean || savingMb ? '#C9C9C9' : '#E20714'}`,
              borderRadius: 0,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: '13px',
              cursor: isMbClean || savingMb ? 'not-allowed' : 'pointer',
              opacity: isMbClean || savingMb ? 0.5 : 1,
              transition: 'all 0.15s ease-in-out',
            }}
          >
            {savingMb
              ? isNl
                ? 'Opslaan...'
                : 'Saving...'
              : isNl
                ? 'Regels opslaan'
                : 'Save rules'}
          </button>
        </div>

        {/* Mailboxes Grid */}
        <style>{`
          .settings-mailboxes-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
            gap: 12px;
          }
          @media (max-width: 860px) {
            .settings-mailboxes-grid {
              grid-template-columns: 1fr !important;
            }
          }
        `}</style>
        <div
          className="settings-mailboxes-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '12px',
          }}
        >
          {loadingMb && (
            <div style={{ fontSize: '14px', color: '#4D4D4D', padding: '12px 0' }}>
              {isNl ? 'Herkenningsregels laden...' : 'Loading recognition rules...'}
            </div>
          )}
          {!loadingMb && mbError && (
            <div
              style={{
                fontSize: '14px',
                color: '#E20714',
                background: '#FFF5F5',
                border: '1px solid #F5C2C7',
                padding: '12px',
              }}
            >
              {mbError}
            </div>
          )}
          {!loadingMb && !mbError && mailboxes.length === 0 && (
            <div style={{ fontSize: '14px', color: '#4D4D4D', padding: '12px 0' }}>
              {isNl
                ? 'Geen mailbox-herkenningsregels gevonden.'
                : 'No mailbox recognition rules found.'}
            </div>
          )}
          {!loadingMb && !mbError && mailboxes.map((m) => (
            <div
              key={m.mailbox}
              style={{
                border: '1px solid #DADADA',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                borderRadius: 0,
                background: '#FFFFFF',
              }}
            >
              {/* Mailbox Header & Guarded Checkbox */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <span style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontWeight: 700, color: '#1A1A1A', fontSize: '15px' }}>
                    {m.mailbox}
                  </span>
                  <span style={{ fontSize: '13px', color: '#4D4D4D' }}>
                    {m.label}
                  </span>
                </span>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    userSelect: 'none',
                    color: '#1A1A1A',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={m.is_monitored}
                    onChange={(e) => updateMailbox(m.mailbox, { is_monitored: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
                  />
                  {isNl ? 'Bewaakt' : 'Monitored'}
                </label>
              </div>

              {/* Keywords Input */}
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#1A1A1A',
                }}
              >
                {isNl ? 'Trefwoorden in onderwerp of tekst' : 'Keywords in subject or text'}
                <input
                  type="text"
                  value={m.keywords}
                  onChange={(e) => updateMailbox(m.mailbox, { keywords: e.target.value })}
                  style={{
                    height: '40px',
                    padding: '0 10px',
                    border: '1px solid #C9C9C9',
                    borderRadius: 0,
                    fontSize: '14px',
                    fontWeight: 400,
                    color: '#1A1A1A',
                    background: '#FFFFFF',
                  }}
                />
              </label>

              {/* Checkbox: Known Customer */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '14px',
                  cursor: 'pointer',
                  userSelect: 'none',
                  color: '#242424',
                }}
              >
                <input
                  type="checkbox"
                  checked={m.require_known_bc_sender}
                  onChange={(e) => updateMailbox(m.mailbox, { require_known_bc_sender: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
                />
                {isNl
                  ? 'Afzender is gekende klant of contact in BC'
                  : 'Sender is known customer or contact in BC'}
              </label>

              {/* Checkbox: Attachment is PDF */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '14px',
                  cursor: 'pointer',
                  userSelect: 'none',
                  color: '#242424',
                }}
              >
                <input
                  type="checkbox"
                  checked={m.require_pdf_or_scan_attachment}
                  onChange={(e) => updateMailbox(m.mailbox, { require_pdf_or_scan_attachment: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
                />
                {isNl ? 'Bijlage is een PDF of scan' : 'Attachment is a PDF or scan'}
              </label>

              {/* Bottom Stat Footnote */}
              <span
                style={{
                  fontSize: '12px',
                  color: '#4D4D4D',
                  paddingTop: '8px',
                  borderTop: '1px solid #EBEBEB',
                  lineHeight: 1.4,
                }}
              >
                {isNl
                  ? `Laatste 7 dagen: ${m.stats?.recognized_count_7d ?? 0} bestelmails herkend, ${m.stats?.untouched_count_7d ?? 0} andere mails ongemoeid`
                  : `Last 7 days: ${m.stats?.recognized_count_7d ?? 0} order emails recognized, ${m.stats?.untouched_count_7d ?? 0} other emails untouched`}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* ================= SECTION 2: CONFIDENCE-DREMPEL ================= */}
      <section
        aria-label={isNl ? 'Confidence-drempel' : 'Confidence threshold'}
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <h2
              style={{
                margin: 0,
                fontFamily: "'Archivo', system-ui, sans-serif",
                fontWeight: 700,
                fontSize: '19px',
                letterSpacing: 0,
                color: '#1A1A1A',
              }}
            >
              {isNl ? 'Confidence-drempel' : 'Confidence threshold'}
            </h2>
            <span style={{ fontSize: '14px', color: '#4D4D4D' }}>
              {isNl
                ? 'De drempel bepaalt enkel het soort controle. Elke order wordt door een medewerker goedgekeurd.'
                : 'The threshold only determines the type of check. Every order is approved by an employee.'}
            </span>
          </div>

          <button
            className="bd"
            onClick={handleSaveThr}
            disabled={isThrClean}
            style={{
              minHeight: '44px',
              padding: '0 16px',
              background: '#FFFFFF',
              color: isThrClean ? '#8C8C8C' : '#E20714',
              border: `1px solid ${isThrClean ? '#C9C9C9' : '#E20714'}`,
              borderRadius: 0,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: '13px',
              cursor: isThrClean ? 'not-allowed' : 'pointer',
              opacity: isThrClean ? 0.5 : 1,
              transition: 'all 0.15s ease-in-out',
            }}
          >
            {isNl ? 'Drempel opslaan' : 'Save threshold'}
          </button>
        </div>

        {/* Slider & Visual Threshold Bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '24px',
            alignItems: 'center',
          }}
        >
          <label
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              fontSize: '13px',
              fontWeight: 600,
              flex: '1 1 320px',
              color: '#1A1A1A',
            }}
          >
            <span>
              {isNl ? 'Drempel: ' : 'Threshold: '}
              <strong style={{ fontSize: '15px' }}>{draftThr}%</strong>
            </span>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={draftThr}
              onChange={(e) => setDraftThr(parseInt(e.target.value, 10))}
              style={{
                width: '100%',
                accentColor: '#242424',
                cursor: 'pointer',
                height: '6px',
              }}
            />
          </label>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              flex: '1 1 320px',
            }}
          >
            {/* Visual Dual-Color Indicator Bar */}
            <div
              style={{
                display: 'flex',
                height: '28px',
                fontSize: '12px',
                fontWeight: 700,
                borderRadius: 0,
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  width: `${draftThr}%`,
                  background: '#FDEBDD',
                  color: '#8A3405',
                  display: 'flex',
                  alignItems: 'center',
                  paddingLeft: '8px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  transition: 'width 0.2s ease',
                }}
              >
                {isNl ? 'Extra aandacht' : 'Extra attention'}
              </span>
              <span
                style={{
                  flexGrow: 1,
                  background: '#E3F2E9',
                  color: '#11603B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingRight: '8px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                }}
              >
                {isNl ? 'Normale controle' : 'Normal check'}
              </span>
            </div>
            <span style={{ fontSize: '13px', color: '#4D4D4D' }}>
              {isNl
                ? `0%, onder ${draftThr}% extra aandacht, vanaf ${draftThr}% normale controle, 100%`
                : `0%, below ${draftThr}% extra attention, from ${draftThr}% normal check, 100%`}
            </span>
          </div>
        </div>

        {/* Checkbox: Require all lines above threshold */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
            cursor: 'pointer',
            userSelect: 'none',
            color: '#242424',
          }}
        >
          <input
            type="checkbox"
            checked={draftReqAll}
            onChange={(e) => setDraftReqAll(e.target.checked)}
            style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
          />
          {isNl
            ? 'Eis dat elke orderregel boven de drempel zit voor normale controle (anders telt het ordergemiddelde)'
            : 'Require every order line to be above threshold for normal check (otherwise order average counts)'}
        </label>

        {/* Dynamic Queue Effect Box */}
        <div
          style={{
            padding: '12px 14px',
            background: '#F5F5F5',
            fontSize: '14px',
            color: '#242424',
            borderLeft: '4px solid #E20714',
            lineHeight: 1.5,
          }}
        >
          <span style={{ fontWeight: 700 }}>
            {isNl ? 'Effect op de wachtrij: ' : 'Effect on the queue: '}
          </span>
          {previewText}
        </div>
      </section>

      {/* ================= SECTION 3: MELDINGSVOORKEUREN ================= */}
      <section
        aria-label={isNl ? 'Meldingsvoorkeuren' : 'Notification preferences'}
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: "'Archivo', system-ui, sans-serif",
              fontWeight: 700,
              fontSize: '19px',
              letterSpacing: 0,
              color: '#1A1A1A',
            }}
          >
            {isNl ? 'Meldingsvoorkeuren' : 'Notification preferences'}
          </h2>

          <button
            className="bd"
            onClick={handleSaveNotif}
            disabled={isNotifClean || savingNotif}
            style={{
              minHeight: '44px',
              padding: '0 16px',
              background: '#FFFFFF',
              color: isNotifClean || savingNotif ? '#9E9E9E' : '#E20714',
              border: `1px solid ${isNotifClean || savingNotif ? '#DADADA' : '#E20714'}`,
              borderRadius: 0,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: '13px',
              cursor: isNotifClean || savingNotif ? 'not-allowed' : 'pointer',
              opacity: isNotifClean || savingNotif ? 0.65 : 1,
              transition: 'all 0.15s ease-in-out',
            }}
          >
            {savingNotif
              ? isNl
                ? 'Opslaan...'
                : 'Saving...'
              : isNl
              ? 'Voorkeuren opslaan'
              : 'Save preferences'}
          </button>
        </div>

        {/* Notifications Matrix Table */}
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: '460px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(240px, 1fr) 90px 90px',
                gap: '12px',
                padding: '8px 12px',
                borderBottom: '1px solid #DADADA',
                background: '#FAFAFA',
                fontSize: '13px',
                fontWeight: 600,
                color: '#6B6B6B',
              }}
            >
              <span>{isNl ? 'Gebeurtenis' : 'Event'}</span>
              <span style={{ textAlign: 'center' }}>In-app</span>
              <span style={{ textAlign: 'center' }}>E-mail</span>
            </div>

            {notifPrefs.map((n) => (
              <div
                key={n.event_key}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(240px, 1fr) 90px 90px',
                  gap: '12px',
                  padding: '12px',
                  borderBottom: '1px solid #EBEBEB',
                  alignItems: 'center',
                  fontSize: '14px',
                  color: '#242424',
                }}
              >
                <span style={{ fontWeight: 500 }}>{n.label}</span>
                <span style={{ display: 'flex', justifyContent: 'center' }}>
                  <input
                    type="checkbox"
                    aria-label="In-app"
                    checked={n.in_app_enabled}
                    onChange={() => toggleNotif(n.event_key, 'in_app_enabled')}
                    style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
                  />
                </span>
                <span style={{ display: 'flex', justifyContent: 'center' }}>
                  <input
                    type="checkbox"
                    aria-label="E-mail"
                    checked={n.email_enabled}
                    onChange={() => toggleNotif(n.event_key, 'email_enabled')}
                    style={{ width: '18px', height: '18px', accentColor: '#E20714', cursor: 'pointer' }}
                  />
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= SECTION 3B: NOTIFICATION EMAILS ================= */}
      <section
        aria-label={isNl ? 'E-mailadressen voor meldingen' : 'Notification emails'}
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <h2
              style={{
                margin: 0,
                fontFamily: "'Archivo', system-ui, sans-serif",
                fontWeight: 700,
                fontSize: '19px',
                letterSpacing: 0,
                color: '#1A1A1A',
              }}
            >
              {isNl ? 'E-mailadressen voor meldingen' : 'Notification emails'}
            </h2>
            <p style={{ margin: 0, fontSize: '13px', color: '#6B6B6B' }}>
              {isNl
                ? 'U kunt meerdere e-mailadressen toevoegen om e-mailmeldingen te ontvangen.'
                : 'You can add multiple email addresses to receive notification alerts.'}
            </p>
          </div>

          <button
            className="bd"
            type="button"
            onClick={handleSaveNotif}
            disabled={isNotifClean || savingNotif}
            style={{
              minHeight: '44px',
              padding: '0 16px',
              background: '#FFFFFF',
              color: isNotifClean || savingNotif ? '#9E9E9E' : '#E20714',
              border: `1px solid ${isNotifClean || savingNotif ? '#DADADA' : '#E20714'}`,
              borderRadius: 0,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: '13px',
              cursor: isNotifClean || savingNotif ? 'not-allowed' : 'pointer',
              opacity: isNotifClean || savingNotif ? 0.65 : 1,
              transition: 'all 0.15s ease-in-out',
            }}
          >
            {savingNotif
              ? isNl
                ? 'Opslaan...'
                : 'Saving...'
              : isNl
              ? 'E-mail opslaan'
              : 'Save email'}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              id="notification-email-input"
              type="text"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
                  e.preventDefault();
                  if (emailInput.trim()) {
                    addEmailsFromText(emailInput);
                  }
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted && /[\s,;]/.test(pasted)) {
                  e.preventDefault();
                  addEmailsFromText(`${emailInput} ${pasted}`);
                }
              }}
              placeholder={isNl ? 'bijv. naam@bedrijf.be, team@aalterpaint.be' : 'e.g. ops@aalterpaint.be, admin@aalterpaint.be'}
              style={{
                flex: '1 1 240px',
                minHeight: '38px',
                padding: '6px 10px',
                border: '1px solid #CCCCCC',
                fontSize: '14px',
              }}
            />
          </div>
          {notificationEmails.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
              {notificationEmails.map((email) => (
                <span
                  key={email}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 8px',
                    background: '#FAFAFA',
                    border: '1px solid #DADADA',
                    fontSize: '13px',
                    color: '#242424',
                  }}
                >
                  {email}
                  <button
                    type="button"
                    aria-label={`Remove ${email}`}
                    onClick={() => handleRemoveNotificationEmail(email)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#E20714',
                      cursor: 'pointer',
                      fontWeight: 700,
                      padding: 0,
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6B6B6B' }}>
            {isNl
              ? 'Druk op Enter, komma of spatie om een e-mail toe te voegen. Meerdere door komma’s gescheiden e-mails plakken wordt ondersteund.'
              : 'Press Enter, comma, or space to add an email. Pasting multiple comma-separated emails is supported.'}
          </p>
        </div>
      </section>

      {/* ================= SECTION 4: OUTLOOK-TAGS ================= */}
      <section
        aria-label={isNl ? 'Outlook-tags' : 'Outlook tags'}
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <h2
              style={{
                margin: 0,
                fontFamily: "'Archivo', system-ui, sans-serif",
                fontWeight: 700,
                fontSize: '19px',
                letterSpacing: 0,
                color: '#1A1A1A',
              }}
            >
              {isNl ? 'Outlook-tags' : 'Outlook tags'}
            </h2>
            <span style={{ fontSize: '14px', color: '#4D4D4D' }}>
              {isNl
                ? 'De bronmail krijgt in Outlook een categorie per status, zodat iedereen in de mailbox ziet waar een bestelling staat.'
                : 'The source email receives an Outlook category per status, so everyone in the mailbox sees where an order stands.'}
            </span>
          </div>

          <button
            className="bd"
            onClick={handleSaveTags}
            disabled={savingTags || isTagsClean}
            style={{
              minHeight: '38px',
              padding: '0 16px',
              background: '#FFFFFF',
              color: savingTags || isTagsClean ? '#9CA3AF' : '#E20714',
              border: `1px solid ${savingTags || isTagsClean ? '#E5E7EB' : '#E20714'}`,
              borderRadius: 0,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: '12.5px',
              cursor: savingTags || isTagsClean ? 'not-allowed' : 'pointer',
              opacity: 1,
              transition: 'all 0.15s ease-in-out',
            }}
          >
            {savingTags
              ? isNl
                ? 'Opslaan...'
                : 'Saving...'
              : isNl
                ? 'Tags opslaan'
                : 'Save tags'}
          </button>
        </div>

        {/* 4 Outlook Tag Cards Grid - 4 Columns in single row */}
        <div className="outlook-tags-grid">
          {tags.map((t) => (
            <label
              key={t.k}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '12px 14px',
                border: '1px solid #DADADA',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: 0,
                background: '#FFFFFF',
                color: '#1A1A1A',
                boxSizing: 'border-box',
                minWidth: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <span
                  style={{
                    width: '10px',
                    height: '10px',
                    background: t.color,
                    display: 'inline-block',
                    flexShrink: 0,
                    marginTop: '3px',
                    borderRadius: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 700,
                    color: '#1A1A1A',
                    lineHeight: '1.25',
                    wordBreak: 'break-word',
                  }}
                >
                  {isNl ? t.whenNl : t.whenEn} · {isNl ? `categorie ${t.colorNameNl}` : `category ${t.colorNameEn}`}
                </span>
              </div>
              <input
                type="text"
                value={t.label}
                onChange={(e) => updateTagLabel(t.k, e.target.value)}
                style={{
                  width: '100%',
                  height: '38px',
                  padding: '0 10px',
                  border: '1px solid #C9C9C9',
                  borderRadius: 0,
                  fontSize: '14.5px',
                  fontWeight: 400,
                  color: '#1A1A1A',
                  background: '#FFFFFF',
                  boxSizing: 'border-box',
                }}
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
