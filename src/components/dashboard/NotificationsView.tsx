import React, { useState } from 'react';
import { type ReviewNotificationItem, updateNotificationStatus } from '../../lib/ordersApi';
import { TablePagination } from '../common/TablePagination';

interface NotificationsViewProps {
  language: 'NL' | 'EN' | 'GB';
  notifications: ReviewNotificationItem[];
  onUpdateNotifications: React.Dispatch<React.SetStateAction<ReviewNotificationItem[]>>;
  onOpenOrder: (orderNr: string, orderId?: number) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  language,
  notifications,
  onUpdateNotifications,
  onOpenOrder,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  const unreadCount = notifications.filter((n) => n.status !== 'read').length;
  const visibleNotifications =
    filter === 'unread' ? notifications.filter((n) => n.status !== 'read') : notifications;

  const totalPages = Math.max(1, Math.ceil(visibleNotifications.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedNotifications = visibleNotifications.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleFilterChange = (nextFilter: 'all' | 'unread') => {
    setFilter(nextFilter);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  const handleMarkAllRead = () => {
    const unread = notifications.filter((n) => n.status !== 'read');
    if (unread.length === 0) return;
    onUpdateNotifications((prev) => prev.map((n) => ({ ...n, status: 'read' })));
    unread.forEach((n) => {
      updateNotificationStatus(n.id, { status: 'read' }).catch(() => {});
    });
  };

  const handleMarkAsRead = (n: ReviewNotificationItem) => {
    if (n.status === 'read') return;
    onUpdateNotifications((prev) =>
      prev.map((item) => (item.id === n.id ? { ...item, status: 'read' } : item))
    );
    updateNotificationStatus(n.id, { status: 'read' }).catch(() => {});
  };

  const handleNotificationClick = (n: ReviewNotificationItem) => {
    handleMarkAsRead(n);
    if (n.order_number) {
      onOpenOrder(n.order_number, n.order_id);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700, color: '#111827' }}>
            {language === 'NL' ? 'Meldingen' : 'Notifications'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#6B7280' }}>
            {language === 'NL'
              ? `${unreadCount} ongelezen meldingen`
              : `${unreadCount} unread notifications`}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              display: 'inline-flex',
              background: '#F3F4F6',
              borderRadius: '8px',
              padding: '3px',
            }}
          >
            <button
              onClick={() => handleFilterChange('all')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 0,
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                background: filter === 'all' ? '#FFFFFF' : 'transparent',
                color: filter === 'all' ? '#111827' : '#6B7280',
                boxShadow: filter === 'all' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {language === 'NL' ? 'Alle' : 'All'} ({notifications.length})
            </button>
            <button
              onClick={() => handleFilterChange('unread')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 0,
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                background: filter === 'unread' ? '#FFFFFF' : 'transparent',
                color: filter === 'unread' ? '#111827' : '#6B7280',
                boxShadow: filter === 'unread' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {language === 'NL' ? 'Ongelezen' : 'Unread'} ({unreadCount})
            </button>
          </div>

          <button
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: unreadCount === 0 ? '#9CA3AF' : '#111827',
              fontSize: '13px',
              fontWeight: 600,
              cursor: unreadCount === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {language === 'NL' ? 'Alles als gelezen markeren' : 'Mark all read'}
          </button>
        </div>
      </div>

      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #E5E7EB',
          borderRadius: '12px',
          overflow: 'hidden',
        }}
      >
        {visibleNotifications.length === 0 ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: '#6B7280', fontSize: '14px' }}>
            {language === 'NL' ? 'Geen meldingen gevonden' : 'No notifications found'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {paginatedNotifications.map((n, idx) => {
              const isRead = n.status === 'read';
              const dotColor = isRead ? '#D1D5DB' : '#B91C1C';
              const titleText =
                n.title ||
                (n.order_number
                  ? `${n.order_number}${n.trigger ? ` · ${n.trigger}` : ''}`
                  : `Notification #${n.id}`);
              const subText =
                n.message ||
                n.error_message ||
                [n.customer_name, n.status].filter(Boolean).join(' · ');
              const dateStr = n.created_at
                ? new Date(n.created_at).toLocaleString([], {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })
                : '';

              return (
                <div
                  key={n.id}
                  onClick={() => handleNotificationClick(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNotificationClick(n);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '14px 18px',
                    border: 0,
                    borderTop: idx > 0 ? '1px solid #F3F4F6' : 'none',
                    background: isRead ? '#FFFFFF' : '#FEF2F2',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                  }}
                >
                  <button
                    type="button"
                    title={
                      isRead
                        ? language === 'NL'
                          ? 'Gelezen'
                          : 'Read'
                        : language === 'NL'
                        ? 'Markeer als gelezen'
                        : 'Mark as read'
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkAsRead(n);
                    }}
                    style={{
                      padding: '4px',
                      margin: '2px -4px -4px -4px',
                      border: 0,
                      background: 'transparent',
                      cursor: isRead ? 'default' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: dotColor,
                      }}
                    />
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: isRead ? 500 : 700,
                          color: '#111827',
                        }}
                      >
                        {titleText}
                      </span>
                      {dateStr && (
                        <span style={{ fontSize: '12px', color: '#6B7280', flexShrink: 0 }}>
                          {dateStr}
                        </span>
                      )}
                    </div>
                    {subText && (
                      <div style={{ fontSize: '13px', color: '#4B5563', marginTop: '3px' }}>
                        {subText}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {visibleNotifications.length > 0 && (
        <TablePagination
          currentPage={safePage}
          pageSize={pageSize}
          totalItems={visibleNotifications.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={handlePageSizeChange}
          pageSizeOptions={[10, 25, 50]}
          itemLabel={language === 'NL' ? 'meldingen' : 'notifications'}
          language={language === 'NL' ? 'NL' : 'EN'}
        />
      )}
    </div>
  );
};

