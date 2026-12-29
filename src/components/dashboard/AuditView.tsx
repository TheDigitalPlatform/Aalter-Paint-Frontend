import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from '../../context/LanguageContext';
import type { Language } from '../../locales/loadLocale';
import {
  getAuditTrail,
  type AuditCategory,
  type AuditCategoryCounts,
  type AuditEventItem,
} from '../../lib/auditTrailApi';

interface AuditViewProps {
  language?: Language;
}

type UiCategoryKey = 'all' | AuditCategory;

const TYPE_CONFIG: { k: UiCategoryKey; lNl: string; lEn: string }[] = [
  { k: 'all', lNl: 'Alle', lEn: 'All' },
  { k: 'order', lNl: 'Order', lEn: 'Order' },
  { k: 'ai', lNl: 'AI', lEn: 'AI' },
  { k: 'bc_sync', lNl: 'BC-sync', lEn: 'BC sync' },
  { k: 'settings', lNl: 'Instellingen', lEn: 'Settings' },
  { k: 'roles_and_access', lNl: 'Rollen en toegang', lEn: 'Roles and access' },
];

const TYPE_LABELS: Record<string, { nl: string; en: string }> = {
  order: { nl: 'Order', en: 'Order' },
  ai: { nl: 'AI', en: 'AI' },
  bc_sync: { nl: 'BC-sync', en: 'BC sync' },
  settings: { nl: 'Instellingen', en: 'Settings' },
  roles_and_access: { nl: 'Rollen en toegang', en: 'Roles and access' },
};

const EMPTY_COUNTS: AuditCategoryCounts = {
  all: 0,
  order: 0,
  ai: 0,
  bc_sync: 0,
  settings: 0,
  roles_and_access: 0,
};

const PAGE_SIZE = 50;

function formatTimestamp(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const AuditView: React.FC<AuditViewProps> = ({ language: propLang }) => {
  const { language: ctxLang } = useTranslation();
  const lang = propLang || ctxLang || 'NL';
  const isNl = lang === 'NL';

  const [activeType, setActiveType] = useState<UiCategoryKey>('all');
  const [orderFilter, setOrderFilter] = useState<string>('');
  const [debouncedOrderFilter, setDebouncedOrderFilter] = useState<string>('');

  const [events, setEvents] = useState<AuditEventItem[]>([]);
  const [counts, setCounts] = useState<AuditCategoryCounts>(EMPTY_COUNTS);
  const [total, setTotal] = useState<number>(0);
  const [offset, setOffset] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedOrderFilter(orderFilter);
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [orderFilter]);

  const fetchAuditEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAuditTrail({
        category: activeType === 'all' ? undefined : activeType,
        order_number: debouncedOrderFilter || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setEvents(data.items);
      setCounts(data.counts);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit trail');
    } finally {
      setLoading(false);
    }
  }, [activeType, debouncedOrderFilter, offset]);

  useEffect(() => {
    fetchAuditEvents();
  }, [fetchAuditEvents]);

  const handleCategoryChange = (cat: UiCategoryKey) => {
    setActiveType(cat);
    setOffset(0);
  };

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
          {isNl ? 'Audittrail' : 'Audit trail'}
        </h1>
        <p style={{ margin: 0, color: '#4D4D4D' }}>
          {isNl
            ? 'Alles wat er met een order of de configuratie gebeurt, door wie of wat, in volgorde.'
            : 'Everything that happens with an order or configuration, by who or what, in order.'}
        </p>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'flex-end',
          padding: '14px 16px',
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          borderRadius: 0,
        }}
      >
        {/* Type Filter Buttons */}
        <div role="group" aria-label="Type" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {TYPE_CONFIG.map((t) => {
            const count = counts[t.k] ?? 0;
            const isOn = activeType === t.k;
            const label = isNl ? t.lNl : t.lEn;

            return (
              <button
                key={t.k}
                onClick={() => handleCategoryChange(t.k)}
                aria-pressed={isOn}
                style={{
                  minHeight: '40px',
                  padding: '0 12px',
                  border: `1px solid ${isOn ? '#E20714' : '#DADADA'}`,
                  background: '#FFFFFF',
                  color: isOn ? '#E20714' : '#1A1A1A',
                  borderRadius: 0,
                  fontSize: '14px',
                  fontWeight: isOn ? 700 : 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{label}</span>
                <span style={{ fontWeight: isOn ? 700 : 400, color: isOn ? '#E20714' : '#4D4D4D' }}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Order Search Filter */}
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            fontSize: '13px',
            fontWeight: 600,
            flex: '1 1 240px',
            color: '#1A1A1A',
          }}
        >
          {isNl ? 'Filter op order' : 'Filter by order'}
          <input
            type="search"
            value={orderFilter}
            onChange={(e) => setOrderFilter(e.target.value)}
            placeholder={isNl ? 'bv. AP-26-04819' : 'e.g. AP-26-04819'}
            style={{
              height: '40px',
              padding: '0 10px',
              border: '1px solid #C9C9C9',
              borderRadius: 0,
              fontSize: '15px',
              fontWeight: 400,
              background: '#FFFFFF',
              color: '#1A1A1A',
            }}
          />
        </label>

        {/* Counter */}
        <span
          style={{
            fontSize: '13px',
            color: '#4D4D4D',
            marginLeft: 'auto',
            alignSelf: 'center',
            paddingTop: '8px',
          }}
        >
          {isNl
            ? `${total} van ${counts.all} gebeurtenissen`
            : `${total} of ${counts.all} events`}
        </span>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            color: '#991B1B',
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>{error}</span>
          <button
            onClick={fetchAuditEvents}
            style={{
              padding: '4px 10px',
              border: '1px solid #991B1B',
              background: '#FFFFFF',
              color: '#991B1B',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isNl ? 'Opnieuw proberen' : 'Retry'}
          </button>
        </div>
      )}

      {/* Events Feed Container */}
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #DADADA',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 0,
        }}
      >
        {loading && (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: '#4D4D4D', fontSize: '14px' }}>
            {isNl ? 'Audittrail laden...' : 'Loading audit trail...'}
          </div>
        )}

        {!loading &&
          events.map((e) => {
            const typeLabel = TYPE_LABELS[e.category]
              ? isNl
                ? TYPE_LABELS[e.category].nl
                : TYPE_LABELS[e.category].en
              : e.category;

            const actorTypeLower = (e.actor_type || '').toLowerCase();
            const isAi = actorTypeLower === 'ai' || e.actor_name === 'AI';
            const isSys = actorTypeLower === 'system' || actorTypeLower === 'systeem' || actorTypeLower === 'n8n';
            const actorBg = isAi ? '#FFF3B8' : isSys ? '#F2F2F2' : '#E7EEFC';
            const actorFg = isAi ? '#5C4A00' : isSys ? '#4D4D4D' : '#1D4FBF';

            return (
              <div
                key={e.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '172px minmax(0, 1fr) auto',
                  gap: '8px 16px',
                  padding: '12px 16px',
                  borderBottom: '1px solid #EBEBEB',
                  alignItems: 'start',
                  fontSize: '14px',
                }}
              >
                {/* Timestamp */}
                <span
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: '13px',
                    color: '#242424',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatTimestamp(e.occurred_at)}
                </span>

                {/* Event Content & Tags */}
                <span style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                  <span style={{ fontSize: '14px', color: '#1A1A1A', lineHeight: 1.4 }}>
                    {e.message}
                  </span>

                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '12px',
                        padding: '1px 7px',
                        border: '1px solid #C9C9C9',
                        color: '#4D4D4D',
                        background: '#FFFFFF',
                        borderRadius: '2px',
                      }}
                    >
                      {typeLabel}
                    </span>

                    {e.order_number && (
                      <button
                        className="lk"
                        onClick={() => setOrderFilter(e.order_number || '')}
                        title={isNl ? `Filter op order ${e.order_number}` : `Filter by order ${e.order_number}`}
                        style={{
                          border: 0,
                          background: 'transparent',
                          padding: '0 4px',
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: '12px',
                          color: '#242424',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                        }}
                      >
                        {e.order_number}
                      </button>
                    )}
                  </span>
                </span>

                {/* Actor Badge */}
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '3px 10px',
                    background: actorBg,
                    color: actorFg,
                    whiteSpace: 'nowrap',
                    borderRadius: '2px',
                    flex: 'none',
                  }}
                >
                  {e.actor_name}
                </span>
              </div>
            );
          })}

        {!loading && events.length === 0 && !error && (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: '#4D4D4D', fontSize: '14px' }}>
            {isNl ? 'Geen gebeurtenissen voor deze filter.' : 'No events found for this filter.'}
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '13px',
            color: '#4D4D4D',
          }}
        >
          <span>
            {isNl
              ? `Toont ${offset + 1}–${Math.min(offset + PAGE_SIZE, total)} van ${total}`
              : `Showing ${offset + 1}–${Math.min(offset + PAGE_SIZE, total)} of ${total}`}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              disabled={offset === 0 || loading}
              onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              style={{
                padding: '6px 12px',
                border: '1px solid #DADADA',
                background: '#FFFFFF',
                color: offset === 0 ? '#9CA3AF' : '#1A1A1A',
                cursor: offset === 0 ? 'not-allowed' : 'pointer',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              {isNl ? 'Vorige' : 'Previous'}
            </button>
            <button
              disabled={offset + PAGE_SIZE >= total || loading}
              onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              style={{
                padding: '6px 12px',
                border: '1px solid #DADADA',
                background: '#FFFFFF',
                color: offset + PAGE_SIZE >= total ? '#9CA3AF' : '#1A1A1A',
                cursor: offset + PAGE_SIZE >= total ? 'not-allowed' : 'pointer',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              {isNl ? 'Volgende' : 'Next'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
