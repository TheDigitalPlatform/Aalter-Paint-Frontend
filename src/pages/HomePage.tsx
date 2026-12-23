import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ConfidenceBadge } from '../components/common/ConfidenceBadge';
import { LanguageToggle } from '../components/common/LanguageToggle';
import { InsightsView } from '../components/dashboard/InsightsView';
import { OrdersView } from '../components/dashboard/OrdersView';
import { ValidationView } from '../components/dashboard/ValidationView';
import { ExceptionsView } from '../components/dashboard/ExceptionsView';
import { NotificationsView } from '../components/dashboard/NotificationsView';
import { SettingsView } from '../components/dashboard/SettingsView';
import { RolesView } from '../components/dashboard/RolesView';
import { AuditView } from '../components/dashboard/AuditView';
import { LearningView } from '../components/dashboard/LearningView';
import { ProfileView } from '../components/dashboard/ProfileView';
import { getInitials, fetchMyProfile, getRoleName } from '../lib/profileApi';
import { getRoleBadgeStyle } from '../lib/roleModuleApi';
import { getModuleDisplayName, type FrontendModuleId } from '../lib/rbac';
import {
  fetchOrdersCount,
  fetchValidationOrdersCount,
  fetchExceptionsOrdersCount,
  fetchWaitingForYouOrders,
  fetchOrdersTodaySummary,
  type WaitingOrderItem,
  type OrdersTodaySummaryData,
} from '../lib/ordersApi';
import { User, LogOut, ChevronDown, ChevronUp, Shield } from 'lucide-react';
import { toast } from 'sonner';
import {
  fetchDashboardNotifications,
  updateNotificationStatus,
  type ReviewNotificationItem,
} from '../lib/ordersApi';

export type ActiveModule = FrontendModuleId;

const FLOW_STEP_LABELS: Record<string, { nl: string; en: string }> = {
  'Received': { nl: 'Ontvangen', en: 'Received' },
  'Incorporated': { nl: 'Verwerkt door AI', en: 'Incorporated' },
  'Awaiting inspection': { nl: 'Wacht op controle', en: 'Awaiting inspection' },
  'Approved': { nl: 'Goedgekeurd', en: 'Approved' },
  'Rejected': { nl: 'Afgewezen', en: 'Rejected' },
  'Synchronized with BC': { nl: 'Gesynchroniseerd met BC', en: 'Synchronized with BC' },
};

interface HomePageProps {
  initialModule?: ActiveModule;
}

export const HomePage: React.FC<HomePageProps> = ({ initialModule = 'overview' }) => {
  const {
    user,
    logout,
    updateUser,
    hasPermission,
    firstAllowedModule,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { orderId: routeOrderId } = useParams<{ orderId?: string }>();
  const { language, setLanguage } = useLanguage();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.search]);

  const getUrlOrderId = (): string | undefined => {
    if (routeOrderId) return routeOrderId;
    const match = window.location.pathname.match(/\/(?:validation|orders)\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]) : undefined;
  };

  const initialOrderIdParam = getUrlOrderId();

  // Dynamically synchronize live profile and role on dashboard mount
  useEffect(() => {
    let isCancelled = false;
    fetchMyProfile()
      .then((data) => {
        if (isCancelled || !data) return;
        const roleStr = getRoleName(data.role);
        updateUser({
          name: data.name,
          email: data.email,
          role: roleStr || (typeof data.role === 'string' ? data.role : data.role?.name) || '',
          status: data.status || (data.is_active === false ? 'Inactive' : 'Active'),
        });
      })
      .catch(() => {});
    return () => {
      isCancelled = true;
    };
  }, [updateUser]);

  const getModuleFromPath = (path: string): ActiveModule => {
    const p = path.toLowerCase();
    if (p.includes('/profile')) return 'profile';
    if (p.includes('/audit')) return 'audit';
    if (p.includes('/learning')) return 'learning';
    if (p.includes('/insights')) return 'insights';
    if (p.includes('/validation')) return 'validation';
    if (p.includes('/orders')) return 'orders';
    if (p.includes('/exceptions')) return 'exceptions';
    if (p.includes('/notifications')) return 'notifications';
    if (p.includes('/institutions')) return 'institutions';
    if (p.includes('/roles')) return 'roles';
    return initialModule || 'overview';
  };

  const [activeModule, setActiveModule] = useState<ActiveModule>(() => getModuleFromPath(location.pathname));
  const [selectedOrderNr, setSelectedOrderNr] = useState<string>(() => {
    if (initialOrderIdParam) return initialOrderIdParam;
    try {
      return sessionStorage.getItem('selected_order_nr') || 'AP-26-04819';
    } catch {
      return 'AP-26-04819';
    }
  });
  const [selectedOrderId, setSelectedOrderId] = useState<number | undefined>(() => {
    if (initialOrderIdParam) {
      if (initialOrderIdParam.includes('-')) {
        const parts = initialOrderIdParam.split('-');
        const parsed = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      } else {
        const parsed = parseInt(initialOrderIdParam, 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    }
    try {
      const val = sessionStorage.getItem('selected_order_id');
      return val ? parseInt(val, 10) : undefined;
    } catch {
      return undefined;
    }
  });
  const [selectedEmailId, setSelectedEmailId] = useState<number | undefined>(() => {
    try {
      const val = sessionStorage.getItem('selected_email_id');
      return val ? parseInt(val, 10) : undefined;
    } catch {
      return undefined;
    }
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<ReviewNotificationItem[]>([]);
  const [notifRead, setNotifRead] = useState(false);
  const [ordersCount, setOrdersCount] = useState<number>(() => {
    try {
      const cached = sessionStorage.getItem('live_orders_total');
      return cached ? parseInt(cached, 10) : 13;
    } catch {
      return 13;
    }
  });

  const [validationCount, setValidationCount] = useState<number>(() => {
    try {
      const cached = sessionStorage.getItem('live_validation_total');
      return cached ? parseInt(cached, 10) : 0;
    } catch {
      return 0;
    }
  });

  const [exceptionsCount, setExceptionsCount] = useState<number>(() => {
    try {
      const cached = sessionStorage.getItem('live_exceptions_total');
      return cached ? parseInt(cached, 10) : 0;
    } catch {
      return 0;
    }
  });

  const [viewingValidationDetail, setViewingValidationDetail] = useState<boolean>(() => {
    const rawId = initialOrderIdParam;
    const p = window.location.pathname.toLowerCase();
    return Boolean(rawId && (p.includes('/validation') || p.includes('/orders/')));
  });
  const [waitingOrders, setWaitingOrders] = useState<WaitingOrderItem[]>([]);
  const [loadingWaitingOrders, setLoadingWaitingOrders] = useState<boolean>(true);
  const [todaySummary, setTodaySummary] = useState<OrdersTodaySummaryData | null>(null);

  // Dynamically load live sidebar order & validation counts
  useEffect(() => {
    let isCancelled = false;

    const loadSidebarCounts = async () => {
      try {
        const total = await fetchOrdersCount();
        if (!isCancelled && typeof total === 'number') {
          setOrdersCount(total);
          try {
            sessionStorage.setItem('live_orders_total', String(total));
          } catch {}
        }
      } catch (err) {
        console.warn('fetchOrdersCount failed:', err);
      }

      try {
        const valTotal = await fetchValidationOrdersCount();
        if (!isCancelled && typeof valTotal === 'number') {
          setValidationCount(valTotal);
          try {
            sessionStorage.setItem('live_validation_total', String(valTotal));
          } catch {}
        }
      } catch (err) {
        console.warn('fetchValidationOrdersCount failed:', err);
      }

      try {
        const excTotal = await fetchExceptionsOrdersCount();
        if (!isCancelled && typeof excTotal === 'number') {
          setExceptionsCount(excTotal);
          try {
            sessionStorage.setItem('live_exceptions_total', String(excTotal));
          } catch {}
        }
      } catch (err) {
        console.warn('fetchExceptionsOrdersCount failed:', err);
      }
    };

    loadSidebarCounts();

    // Auto-reload every 1 minute (60,000 ms) for sidebar counts
    const intervalId = setInterval(() => {
      loadSidebarCounts();
    }, 60000);

    // Immediate reactive update whenever OrdersView fetches orders
    const handleOrdersCountEvent = (e: Event) => {
      const customEvt = e as CustomEvent<number>;
      if (typeof customEvt.detail === 'number') {
        setOrdersCount(customEvt.detail);
        try {
          sessionStorage.setItem('live_orders_total', String(customEvt.detail));
        } catch {}
      }
    };

    const handleValidationCountEvent = (e: Event) => {
      const customEvt = e as CustomEvent<number>;
      if (typeof customEvt.detail === 'number') {
        setValidationCount(customEvt.detail);
        try {
          sessionStorage.setItem('live_validation_total', String(customEvt.detail));
        } catch {}
      }
    };

    let lastFocusTime = 0;
    const handleFocus = () => {
      const now = Date.now();
      // Cooldown of 30 seconds to prevent spam when clicking between DevTools and browser
      if (now - lastFocusTime > 30000) {
        lastFocusTime = now;
        loadSidebarCounts();
      }
    };

    window.addEventListener('orders_count_updated', handleOrdersCountEvent);
    window.addEventListener('validation_count_updated', handleValidationCountEvent);
    window.addEventListener('orders_refreshed', loadSidebarCounts);
    window.addEventListener('focus', handleFocus);

    return () => {
      isCancelled = true;
      clearInterval(intervalId);
      window.removeEventListener('orders_count_updated', handleOrdersCountEvent);
      window.removeEventListener('validation_count_updated', handleValidationCountEvent);
      window.removeEventListener('orders_refreshed', loadSidebarCounts);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Dynamically load top waiting orders ONLY when on the overview module
  useEffect(() => {
    if (activeModule !== 'overview') return;

    let isCancelled = false;
    setLoadingWaitingOrders(true);

    fetchWaitingForYouOrders(10)
      .then((waitingData) => {
        if (!isCancelled && waitingData) {
          setWaitingOrders(waitingData.items || []);
          if (typeof waitingData.total_waiting === 'number') {
            setValidationCount(waitingData.total_waiting);
            try {
              sessionStorage.setItem('live_validation_total', String(waitingData.total_waiting));
            } catch {}
          }
        }
      })
      .catch((err) => {
        console.warn('fetchWaitingForYouOrders failed:', err);
      })
      .finally(() => {
        if (!isCancelled) {
          setLoadingWaitingOrders(false);
        }
      });

    fetchOrdersTodaySummary()
      .then((summaryData) => {
        if (!isCancelled && summaryData) {
          setTodaySummary(summaryData);
        }
      })
      .catch((err) => {
        console.warn('fetchOrdersTodaySummary failed:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeModule]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  interface NavItem {
    id: ActiveModule;
    labelNl: string;
    labelEn: string;
    badge?: number;
    badgeBg?: string;
    badgeColor?: string;
    badgeBorder?: string;
    icon: (active: boolean) => React.ReactNode;
  }

  const flowNavItems: NavItem[] = [
    {
      id: 'overview',
      labelNl: 'Overzicht',
      labelEn: 'Overview',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <rect x="3" y="3" width="7" height="9" />
          <rect x="14" y="3" width="7" height="5" />
          <rect x="14" y="12" width="7" height="9" />
          <rect x="3" y="16" width="7" height="5" />
        </svg>
      ),
    },
    {
      id: 'insights',
      labelNl: 'Inzichten',
      labelEn: 'Insights',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M4 20V11M10 20V5M16 20v-6M2 20h20" />
        </svg>
      ),
    },
    {
      id: 'orders',
      labelNl: 'Orders',
      labelEn: 'Orders',
      badge: ordersCount,
      badgeBg: '#FEF2F2',
      badgeColor: '#B91C1C',
      badgeBorder: '1px solid #FECACA',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      ),
    },
    {
      id: 'validation',
      labelNl: 'Validatie',
      labelEn: 'Validation',
      badge: validationCount,
      badgeBg: '#FEF2F2',
      badgeColor: '#B91C1C',
      badgeBorder: '1px solid #FECACA',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M9 11l3 3 8-8" />
          <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      id: 'exceptions',
      labelNl: 'Uitzonderingen en BC-sync',
      labelEn: 'Exceptions and BC-sync',
      badge: exceptionsCount,
      badgeBg: '#FEF2F2',
      badgeColor: '#B91C1C',
      badgeBorder: '1px solid #FECACA',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
          <path d="M12 8v5" />
          <path d="M12 16.5v.01" />
        </svg>
      ),
    },
  ];

  const manageNavItems: NavItem[] = [
    {
      id: 'notifications',
      labelNl: 'Meldingen',
      labelEn: 'Notifications',
      badge: notifications.filter((n) => n.status !== 'read').length > 0
        ? notifications.filter((n) => n.status !== 'read').length
        : undefined,
      badgeBg: '#FEF2F2',
      badgeColor: '#B91C1C',
      badgeBorder: '1px solid #FECACA',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
    },
    {
      id: 'institutions',
      labelNl: 'Instellingen',
      labelEn: 'Settings',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
        </svg>
      ),
    },
    {
      id: 'roles',
      labelNl: 'Rollen en toegang',
      labelEn: 'Roles and access',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      id: 'audit',
      labelNl: 'Audittrail',
      labelEn: 'Audit trail',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      ),
    },
    {
      id: 'learning',
      labelNl: 'Learning loop',
      labelEn: 'Learning loop',
      icon: (active) => (
        <svg className="i" viewBox="0 0 24 24" style={{ color: active ? '#E20714' : 'currentColor' }}>
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      ),
    },
  ];

  // Dynamically filter navigation menus strictly based on backend permissions
  const visibleFlowNavItems = flowNavItems.filter((item) => hasPermission(item.id));
  const visibleManageNavItems = manageNavItems.filter((item) => hasPermission(item.id));

  const renderNavButton = (item: NavItem) => {
    const isActive = activeModule === item.id;
    const label = language === 'NL' ? item.labelNl : item.labelEn;
    const tooltip = item.badge !== undefined ? `${label} (${item.badge})` : label;

    // Dark solid red background only when active on that page, soft light red (like exception count) when inactive
    const badgeBg = isActive ? '#E20714' : (item.badgeBg || '#FEF2F2');
    const badgeColor = isActive ? '#FFFFFF' : (item.badgeColor || '#B91C1C');
    const badgeBorder = isActive ? '1px solid #E20714' : (item.badgeBorder || '1px solid #FECACA');

    return (
      <button
        key={item.id}
        onClick={() => handleNav(item.id)}
        className="nav"
        title={tooltip}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
          gap: sidebarCollapsed ? '0' : '9px',
          width: '100%',
          minHeight: '38px',
          height: 'auto',
          padding: sidebarCollapsed ? '8px 0' : '8px 10px',
          border: 0,
          borderRadius: '6px',
          borderLeft: isActive ? '3px solid #E20714' : '3px solid transparent',
          borderRight: sidebarCollapsed ? '3px solid transparent' : 'none',
          background: isActive ? '#F5F5F5' : 'transparent',
          color: isActive ? '#E20714' : '#242424',
          textAlign: sidebarCollapsed ? 'center' : 'left',
          fontSize: '13.5px',
          fontWeight: isActive ? 700 : 600,
          cursor: 'pointer',
          position: 'relative',
          transition: 'background 0.15s ease, color 0.15s ease, border-left-color 0.15s ease',
          marginBottom: '1px',
          boxSizing: 'border-box',
        }}
      >
        {/* Icon container - perfectly centered */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            width: '22px',
            height: '22px',
          }}
        >
          {item.icon(isActive)}
        </div>

        {/* Collapsed Badge Pill */}
        {sidebarCollapsed && item.badge !== undefined && (
          <span
            style={{
              position: 'absolute',
              top: '3px',
              right: '6px',
              fontSize: '9.5px',
              fontWeight: 700,
              minWidth: '15px',
              height: '15px',
              padding: '0 3.5px',
              background: badgeBg,
              color: badgeColor,
              borderRadius: '2px',
              border: badgeBorder,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
              boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
            }}
          >
            {item.badge}
          </span>
        )}

        {/* Expanded Label */}
        {!sidebarCollapsed && (
          <span
            style={{
              flexGrow: 1,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.25,
            }}
          >
            {label}
          </span>
        )}

        {/* Expanded Badge */}
        {!sidebarCollapsed && item.badge !== undefined && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '1px 6px',
              background: badgeBg,
              color: badgeColor,
              borderRadius: '2px',
              border: badgeBorder,
              minWidth: '18px',
              textAlign: 'center',
              lineHeight: '16px',
              flexShrink: 0,
              transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease',
            }}
          >
            {item.badge}
          </span>
        )}

        {/* Expanded Active Arrow */}
        {!sidebarCollapsed && (
          <svg
            className="s"
            viewBox="0 0 24 24"
            style={{
              color: isActive ? '#E20714' : 'transparent',
              flexShrink: 0,
              transition: 'color 0.15s ease',
            }}
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
    );
  };

  useEffect(() => {
    const mod = getModuleFromPath(location.pathname);
    setActiveModule(mod);

    const match = location.pathname.match(/\/(?:validation|orders)\/([^/?#]+)/i);
    const rawId = routeOrderId || (match ? decodeURIComponent(match[1]) : undefined);

    if (mod === 'validation' || mod === 'orders') {
      if (rawId) {
        setViewingValidationDetail(true);
        setSelectedOrderNr(rawId);
        try {
          sessionStorage.setItem('selected_order_nr', rawId);
        } catch {}

        let parsedId: number | undefined;
        if (rawId.includes('-')) {
          const parts = rawId.split('-');
          const last = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(last) && last > 0) parsedId = last;
        } else {
          const num = parseInt(rawId, 10);
          if (!isNaN(num) && num > 0) parsedId = num;
        }

        if (parsedId !== undefined) {
          setSelectedOrderId(parsedId);
          try {
            sessionStorage.setItem('selected_order_id', String(parsedId));
          } catch {}
        }
      } else {
        setViewingValidationDetail(false);
      }
    } else {
      setViewingValidationDetail(false);
    }
  }, [location.pathname, routeOrderId, initialModule]);

  const handleNav = (mod: ActiveModule, orderNr?: string, orderId?: number, emailId?: number) => {
    if (mod !== 'profile' && !hasPermission(mod)) {
      toast.error(
        language === 'NL'
          ? `U heeft geen toegang tot de module ${getModuleDisplayName(mod, 'NL')}`
          : `You do not have permission to access the ${getModuleDisplayName(mod, 'EN')} module`
      );
      return;
    }
    if (orderNr) {
      setSelectedOrderNr(orderNr);
      try {
        sessionStorage.setItem('selected_order_nr', orderNr);
      } catch { }
      if (mod === 'validation' || mod === 'orders') {
        setViewingValidationDetail(true);
      } else {
        setViewingValidationDetail(false);
      }
    } else {
      setViewingValidationDetail(false);
    }
    if (orderId !== undefined) {
      setSelectedOrderId(orderId);
      try {
        sessionStorage.setItem('selected_order_id', String(orderId));
      } catch { }
    }
    if (emailId !== undefined) {
      setSelectedEmailId(emailId);
      try {
        sessionStorage.setItem('selected_email_id', String(emailId));
      } catch { }
    }
    setActiveModule(mod);
    if (mod === 'validation' || mod === 'orders') {
      const targetIdentifier = orderNr || (orderId !== undefined ? String(orderId) : '');
      if (targetIdentifier) {
        navigate(`/${mod}/${encodeURIComponent(targetIdentifier)}`);
      } else {
        navigate(`/${mod}`);
      }
    } else {
      navigate('/' + mod);
    }
  };

  useEffect(() => {
    let isCancelled = false;
    const loadNotifications = () => {
      fetchDashboardNotifications({ limit: 50 })
        .then((res) => {
          if (!isCancelled) {
            setNotifications(res.items || []);
            setNotifRead(false);
          }
        })
        .catch(() => {});
    };
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => {
      isCancelled = true;
      clearInterval(timer);
    };
  }, []);

  const markAllRead = async () => {
    const unread = notifications.filter((n) => n.status !== 'read');
    setNotifications((prev) => prev.map((n) => ({ ...n, status: 'read' })));
    setNotifRead(true);
    setNotifOpen(false);
    try {
      await Promise.all(
        unread.map((n) => updateNotificationStatus(n.id, { status: 'read' }))
      );
    } catch {
      // ignore individual failures
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const unreadCount = notifRead
    ? 0
    : notifications.filter((n) => n.status !== 'read').length;

  // Close profile dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    if (userDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [userDropdownOpen]);

  const userName = user?.name || user?.email?.split('@')[0] || '';
  const userEmail = user?.email || '';
  const userInitials = getInitials(userName || userEmail);

  const rawRole =
    typeof user?.role === 'object' && user?.role !== null && 'name' in (user.role as any)
      ? (user.role as any).name
      : user?.role;
  const userRole = rawRole
    ? (String(rawRole).charAt(0).toUpperCase() + String(rawRole).slice(1))
    : '';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#F5F5F5',
        color: '#242424',
        fontFamily: "'Archivo', system-ui, -apple-system, sans-serif",
        fontSize: '15px',
        lineHeight: 1.5,
        borderTop: '4px solid #E20714',
        boxSizing: 'border-box',
      }}
    >
      {/* Main layout container (Sidebar + Content) */}
      <div style={{ display: 'flex', flexGrow: 1, minWidth: 0, width: '100%', alignItems: 'stretch' }}>
        {/* ============ LEFT SIDEBAR ============ */}
        <aside
          style={{
            flex: sidebarCollapsed ? '0 0 68px' : '0 0 236px',
            width: sidebarCollapsed ? '68px' : '236px',
            background: '#FFFFFF',
            color: '#242424',
            borderRight: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            height: '100vh',
            position: 'sticky',
            top: 0,
            padding: sidebarCollapsed ? '12px 6px 14px 6px' : '14px 16px 14px 16px',
            boxSizing: 'border-box',
            transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), flex-basis 0.25s cubic-bezier(0.4, 0, 0.2, 1), padding 0.25s ease',
            overflowX: 'hidden',
            overflowY: 'auto',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            zIndex: 40,
          }}
        >
          {/* Top section: Logo + Nav Modules */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
            {/* Logo and App Title - Centered properly in both expanded and collapsed states */}
            <div
              style={{
                padding: sidebarCollapsed ? '2px 0 8px 0' : '8px 8px 16px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: sidebarCollapsed ? 'center' : 'flex-start',
                textAlign: sidebarCollapsed ? 'center' : 'left',
                gap: sidebarCollapsed ? '0px' : '10px',
                borderBottom: '1px solid #DADADA',
                transition: 'all 0.22s ease',
                width: '100%',
                boxSizing: 'border-box',
              }}
            >
              <button
                type="button"
                onClick={() => handleNav(hasPermission('overview') ? 'overview' : firstAllowedModule)}
                title="Aalterpaint"
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  width: '100%',
                }}
              >
                <img
                  src="/logo.png"
                  alt="Aalterpaint"
                  style={{
                    width: sidebarCollapsed ? '34px' : '92px',
                    height: sidebarCollapsed ? '34px' : '71px',
                    display: 'block',
                    margin: sidebarCollapsed ? '0 auto' : 0,
                    objectFit: 'contain',
                    transition: 'width 0.22s ease, height 0.22s ease',
                  }}
                />
              </button>
              {!sidebarCollapsed && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    gap: '1px',
                    paddingBottom: '2px',
                    whiteSpace: 'nowrap',
                    animation: 'apFade 0.2s ease',
                    width: '100%',
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Archivo', system-ui, sans-serif",
                      fontWeight: 700,
                      fontSize: '16px',
                      lineHeight: 1.15,
                      color: '#242424',
                      textAlign: 'left',
                    }}
                  >
                    {language === 'NL' ? 'Orderverwerking' : 'Order processing'}
                  </span>
                  <span
                    style={{
                      fontSize: '12px',
                      color: '#4D4D4D',
                      textAlign: 'center',
                    }}
                  >
                    {language === 'NL' ? 'AI-orderassistent' : 'AI order assistant'}
                  </span>
                </div>
              )}
            </div>

            {/* Navigation Sections */}
            <nav aria-label="Modules" style={{ display: 'flex', flexDirection: 'column', gap: '2px', width: '100%' }}>
              {/* Section: Orderstroom */}
              {!sidebarCollapsed && visibleFlowNavItems.length > 0 && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#64748B',
                    padding: '8px 8px 6px 8px',
                    whiteSpace: 'nowrap',
                    animation: 'apFade 0.2s ease',
                  }}
                >
                  {language === 'NL' ? 'Orderstroom' : 'Order flow'}
                </span>
              )}

              {visibleFlowNavItems.map(renderNavButton)}

              {/* Section: Beheer en opvolging */}
              {visibleManageNavItems.length > 0 && (
                <>
                  {sidebarCollapsed ? (
                    <div
                      aria-hidden="true"
                      style={{
                        height: '1px',
                        background: '#EBEBEB',
                        margin: '6px auto',
                        width: '32px',
                      }}
                    />
                  ) : (
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: '#64748B',
                        padding: '16px 8px 6px 8px',
                        whiteSpace: 'nowrap',
                        animation: 'apFade 0.2s ease',
                      }}
                    >
                      {language === 'NL' ? 'Beheer en opvolging' : 'Management and follow-up'}
                    </span>
                  )}

                  {visibleManageNavItems.map(renderNavButton)}
                </>
              )}
            </nav>
          </div>

          {/* Bottom Pinned Footer: Circular Toggle Button */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: sidebarCollapsed ? 'center' : 'flex-end',
              alignItems: 'center',
              padding: sidebarCollapsed ? '8px 0 0 0' : '8px 4px 0 4px',
              boxSizing: 'border-box',
            }}
          >
            <button
              type="button"
              onClick={toggleSidebar}
              className="sidebar-toggle-btn"
              title={
                sidebarCollapsed
                  ? (language === 'NL' ? 'Zijbalk uitklappen' : 'Expand sidebar')
                  : (language === 'NL' ? 'Zijbalk inklappen' : 'Collapse sidebar')
              }
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <svg
                viewBox="0 0 24 24"
                style={{
                  width: '15px',
                  height: '15px',
                  stroke: '#FFFFFF',
                  strokeWidth: 2.5,
                  fill: 'none',
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                }}
              >
                {sidebarCollapsed ? (
                  /* Chevron pointing right when collapsed to indicate click to expand */
                  <path d="M9 18l6-6-6-6" />
                ) : (
                  /* Chevron pointing left when expanded to indicate click to collapse */
                  <path d="M15 18l-6-6 6-6" />
                )}
              </svg>
            </button>
          </div>
        </aside>

        {/* ============ MAIN VIEW AREA ============ */}
        <div style={{ flex: '1 1 0%', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <style>{`
          .orders-flow-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            column-gap: 32px;
          }
          @media (max-width: 640px) {
            .orders-flow-grid {
              grid-template-columns: 1fr !important;
            }
          }
        `}</style>
        {/* Topbar - Sticky Header */}
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            padding: '12px 28px',
            background: '#FFFFFF',
            borderBottom: '1px solid #EBEBEB',
            boxShadow: '0 1px 4px rgba(0, 0, 0, 0.04)',
            boxSizing: 'border-box',
            minHeight: '62px',
          }}
        >
          {/* Breadcrumb */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', color: '#4D4D4D', whiteSpace: 'nowrap', minWidth: 0 }}>
            <button
              type="button"
              onClick={() => handleNav(hasPermission('overview') ? 'overview' : firstAllowedModule)}
              style={{
                border: 0,
                background: 'transparent',
                padding: 0,
                color: '#4D4D4D',
                fontSize: '15px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                lineHeight: 'inherit',
                textDecoration: 'none',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = '#E20714')}
              onMouseLeave={(e) => (e.currentTarget.style.color = '#4D4D4D')}
            >
              Aalterpaint
            </button>
            <span aria-hidden="true" style={{ color: '#9A9A9A' }}>/</span>
            <span style={{ color: '#1A1A1A', fontWeight: 600 }}>
              {activeModule === 'profile'
                ? (language === 'NL' ? 'Mijn profiel' : 'My Profile')
                : activeModule === 'insights'
                ? 'Insights'
                : activeModule === 'orders'
                  ? 'Orders'
                  : activeModule === 'validation'
                    ? (language === 'NL' ? 'Validatie' : 'Validation')
                    : activeModule === 'exceptions'
                      ? (language === 'NL' ? 'Uitzonderingen en BC-sync' : 'Exceptions and BC-sync')
                      : activeModule === 'institutions'
                        ? (language === 'NL' ? 'Instellingen' : 'Settings')
                        : activeModule === 'roles'
                          ? (language === 'NL' ? 'Rollen en toegang' : 'Roles and access')
                          : activeModule === 'audit'
                            ? (language === 'NL' ? 'Audittrail' : 'Audit trail')
                            : activeModule === 'learning'
                              ? 'Learning loop'
                              : (language === 'NL' ? 'Overzicht' : 'Overview')}
            </span>
          </div>

          {/* Right Header Action Controls: Language Toggle, Notifications, Profile (Flush right with accurate spacious gap) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexShrink: 0 }}>
            {/* Language Toggle UI (EN / NL) */}
            <LanguageToggle language={language} onChange={setLanguage} />

            {/* Notifications Icon Button */}
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              aria-label="Notifications"
              className="bg"
              style={{
                position: 'relative',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#FFFFFF',
                border: '1px solid #DADADA',
                borderRadius: '8px',
                color: '#1A1A1A',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <svg className="i" viewBox="0 0 24 24" style={{ width: '18px', height: '18px' }}>
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && (
                <span
                  className="a-pop"
                  style={{
                    position: 'absolute',
                    top: '-4px',
                    right: '-4px',
                    minWidth: '17px',
                    height: '17px',
                    padding: '0 4px',
                    boxSizing: 'border-box',
                    background: '#E20714',
                    color: '#FFFFFF',
                    borderRadius: '3px',
                    fontSize: '11px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {/* User Profile Button & Dropdown matching Reference Image 1 */}
            <div ref={userDropdownRef} style={{ position: 'relative' }}>
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                aria-label="User Profile"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  height: '36px',
                  padding: '2px 10px 2px 3px',
                  borderRadius: '10px',
                  border: '1px solid #E5E7EB',
                  background: userDropdownOpen ? '#F3F4F6' : '#FFFFFF',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
                }}
                onMouseEnter={(e) => {
                  if (!userDropdownOpen) e.currentTarget.style.background = '#F9FAFB';
                }}
                onMouseLeave={(e) => {
                  if (!userDropdownOpen) e.currentTarget.style.background = '#FFFFFF';
                }}
              >
                {/* Squircle Initials Avatar */}
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '7px',
                    background: '#1A1A1A',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    fontWeight: 700,
                    fontFamily: "'Archivo', system-ui, sans-serif",
                    letterSpacing: '0.02em',
                    flexShrink: 0,
                  }}
                >
                  {userInitials}
                </div>

                {/* User Name */}
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 600,
                    color: '#1A1A1A',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {userName}
                </span>

                {/* Chevron icon */}
                {userDropdownOpen ? (
                  <ChevronUp size={14} style={{ color: '#6B6B6B', flexShrink: 0 }} />
                ) : (
                  <ChevronDown size={14} style={{ color: '#6B6B6B', flexShrink: 0 }} />
                )}
              </button>

              {/* Reference Image 1 Profile Dropdown Card */}
              {userDropdownOpen && (
                <div
                  className="a-drop"
                  style={{
                    position: 'absolute',
                    top: '44px',
                    right: 0,
                    width: '240px',
                    background: '#FFFFFF',
                    border: '1px solid #EBEBEB',
                    borderRadius: '18px',
                    boxShadow: '0 12px 36px rgba(0, 0, 0, 0.09)',
                    zIndex: 1100,
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    boxSizing: 'border-box',
                    animation: 'apFade 0.15s ease',
                  }}
                >
                  {/* Signed in as section */}
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 500, color: '#8E8E93' }}>
                      {language === 'NL' ? 'Aangemeld als' : 'Signed in as'}
                    </div>
                    <div
                      style={{
                        fontSize: '13.5px',
                        fontWeight: 700,
                        color: '#1A1A1A',
                        marginTop: '3px',
                        wordBreak: 'break-all',
                      }}
                    >
                      {userEmail}
                    </div>

                    {/* Role Pill dynamically styled to match Roles UI palette */}
                    {(() => {
                      const [badgeBg, badgeColor, badgeBorder] = getRoleBadgeStyle(userRole);
                      return (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            marginTop: '8px',
                            padding: '3px 9px',
                            background: badgeBg,
                            border: `1px solid ${badgeBorder || 'transparent'}`,
                            borderRadius: '6px',
                            color: badgeColor,
                            fontSize: '11px',
                            fontWeight: 700,
                          }}
                        >
                          <Shield size={12} strokeWidth={2.4} style={{ color: badgeColor }} />
                          <span>{userRole}</span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Subtle Divider */}
                  <div style={{ height: '1px', background: '#F1F5F9', margin: '14px 0 8px 0' }} />

                  {/* Menu Item 1: My Profile */}
                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      handleNav('profile');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: '8px',
                      border: 0,
                      background: 'transparent',
                      color: '#1E293B',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <User size={16} style={{ color: '#64748B' }} />
                    <span>{language === 'NL' ? 'Mijn profiel' : 'My Profile'}</span>
                  </button>

                  {/* Menu Item 2: Sign Out */}
                  <button
                    type="button"
                    onClick={handleLogout}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: '8px',
                      border: 0,
                      background: 'transparent',
                      color: '#E20714',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                      marginTop: '2px',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#FEF2F2')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <LogOut size={16} style={{ color: '#E20714' }} />
                    <span>{language === 'NL' ? 'Afmelden' : 'Sign Out'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Notifications Dropdown Dialog */}
          {notifOpen && (
            <div
              className="a-drop"
              role="dialog"
              aria-label="Notifications"
              style={{
                position: 'absolute',
                top: '52px',
                right: '24px',
                width: '380px',
                maxWidth: 'calc(100% - 48px)',
                background: '#FFFFFF',
                border: '1px solid #DADADA',
                borderRadius: 0,
                overflow: 'hidden',
                boxShadow: '0 18px 48px rgba(18,18,18,0.14)',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '14px 16px',
                  borderBottom: '1px solid #DADADA',
                }}
              >
                <span style={{ fontFamily: "'Archivo', system-ui, sans-serif", fontWeight: 700, fontSize: '16px' }}>
                  {language === 'NL' ? 'Meldingen' : 'Notifications'}
                </span>
                <button
                  className="bg"
                  onClick={markAllRead}
                  style={{
                    border: 0,
                    background: 'transparent',
                    padding: '6px 8px',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#242424',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                  }}
                >
                  {language === 'NL' ? 'Alles als gelezen markeren' : 'Mark all read'}
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '420px', overflowY: 'auto' }}>
                {notifications.length === 0 ? (
                  <div style={{ padding: '20px 16px', fontSize: '13px', color: '#6B6B6B', textAlign: 'center' }}>
                    {language === 'NL' ? 'Geen meldingen' : 'No notifications'}
                  </div>
                ) : (
                  notifications.slice(0, 5).map((n) => {
                    const isRead = n.status === 'read';
                    const dotColor = isRead
                      ? '#D1D5DB'
                      : n.status === 'failed'
                      ? '#B91C1C'
                      : '#B91C1C';
                    const titleText =
                      n.title ||
                      (n.order_number
                        ? `${n.order_number}${n.trigger ? ` · ${n.trigger}` : ''}`
                        : `Notification #${n.id}`);
                    const subText =
                      n.message ||
                      n.error_message ||
                      [n.customer_name, n.status].filter(Boolean).join(' · ');
                    const timeStr = n.created_at
                      ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
                      : '';

                    return (
                      <button
                        key={n.id}
                        className="row"
                        onClick={() => {
                          if (!isRead) {
                            setNotifications((prev) =>
                              prev.map((item) => (item.id === n.id ? { ...item, status: 'read' } : item))
                            );
                            updateNotificationStatus(n.id, { status: 'read' }).catch(() => {});
                          }
                          if (n.order_number) {
                            setNotifOpen(false);
                            handleNav('validation', n.order_number, n.order_id);
                          }
                        }}
                        style={{
                          display: 'flex',
                          gap: '12px',
                          alignItems: 'flex-start',
                          padding: '12px 16px',
                          border: 0,
                          borderBottom: '1px solid #EBEBEB',
                          background: isRead ? '#FAFAFA' : '#FFFFFF',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            marginTop: '7px',
                            background: dotColor,
                            borderRadius: '50%',
                            flex: 'none',
                          }}
                        />
                        <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', flexGrow: 1 }}>
                          <span style={{ fontSize: '14px', fontWeight: isRead ? 500 : 600, color: isRead ? '#6B6B6B' : '#1A1A1A' }}>
                            {titleText}
                          </span>
                          <span style={{ fontSize: '13px', color: '#4D4D4D' }}>{subText}</span>
                        </span>
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: '12px',
                            color: '#6B6B6B',
                          }}
                        >
                          {timeStr}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              {hasPermission('notifications') && (
                <div
                  onClick={() => {
                    setNotifOpen(false);
                    handleNav('notifications');
                  }}
                  style={{
                    padding: '10px 16px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#E20714',
                    cursor: 'pointer',
                    borderTop: '1px solid #EBEBEB',
                    textAlign: 'center',
                  }}
                >
                  {language === 'NL'
                    ? 'Alle meldingen bekijken →'
                    : 'View all notifications →'}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Main Body */}
        <main
          style={{
            padding: '24px 28px 48px 28px',
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            minWidth: 0,
            width: '100%',
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
        >
          {activeModule === 'profile' ? (
            <ProfileView key="view-profile" />
          ) : activeModule === 'insights' ? (
            <InsightsView
              key="view-insights"
              language={language}
              onNavigateToOrders={() => handleNav('orders')}
              onOpenOrder={(nr) => handleNav('validation', nr)}
              onNavigateToExceptions={() => handleNav('exceptions')}
              onNavigateToLearning={() => handleNav('learning')}
            />
          ) : activeModule === 'orders' ? (
            viewingValidationDetail ? (
              <ValidationView
                key={`view-order-detail-${selectedOrderNr}-${selectedEmailId ?? selectedOrderId ?? ''}`}
                language={language}
                selectedOrderNr={selectedOrderNr}
                selectedOrderId={selectedOrderId}
                selectedEmailId={selectedEmailId}
                userName={userName}
                totalCountFromSidebar={ordersCount}
                backLabel="Orders"
                onNavigateToOrders={() => {
                  setViewingValidationDetail(false);
                  navigate('/orders');
                }}
                onOrderChanged={(orderNr, orderId, emailId) => {
                  setSelectedOrderNr(orderNr);
                  if (orderId !== undefined) setSelectedOrderId(orderId);
                  if (emailId !== undefined) setSelectedEmailId(emailId);
                  try {
                    sessionStorage.setItem('selected_order_nr', orderNr);
                    if (orderId !== undefined) sessionStorage.setItem('selected_order_id', String(orderId));
                    if (emailId !== undefined) sessionStorage.setItem('selected_email_id', String(emailId));
                  } catch {}
                  const targetId = orderNr || (orderId !== undefined ? String(orderId) : '');
                  if (targetId) {
                    navigate(`/orders/${encodeURIComponent(targetId)}`, { replace: true });
                  }
                }}
                onNavigateToExceptions={() => handleNav('exceptions')}
              />
            ) : (
              <OrdersView
                key="view-orders"
                language={language}
                totalCountFromSidebar={ordersCount}
                onOpenOrder={(nr, orderId, emailId, st) => {
                  const isApprovedOrRejected = st === 'goedgekeurd' || st === 'afgewezen';
                  handleNav(isApprovedOrRejected ? 'orders' : 'validation', nr, orderId, emailId);
                }}
                onNavigateToExceptions={() => handleNav('exceptions')}
              />
            )
          ) : activeModule === 'validation' ? (
            viewingValidationDetail ? (
              <ValidationView
                key={`view-val-detail-${selectedOrderNr}-${selectedEmailId ?? selectedOrderId ?? ''}`}
                language={language}
                selectedOrderNr={selectedOrderNr}
                selectedOrderId={selectedOrderId}
                selectedEmailId={selectedEmailId}
                userName={userName}
                totalCountFromSidebar={validationCount}
                backLabel={language === 'NL' ? 'Validatie' : 'Validation'}
                onNavigateToOrders={() => {
                  setViewingValidationDetail(false);
                  navigate('/validation');
                }}
                onOrderChanged={(orderNr, orderId, emailId) => {
                  setSelectedOrderNr(orderNr);
                  if (orderId !== undefined) setSelectedOrderId(orderId);
                  if (emailId !== undefined) setSelectedEmailId(emailId);
                  try {
                    sessionStorage.setItem('selected_order_nr', orderNr);
                    if (orderId !== undefined) sessionStorage.setItem('selected_order_id', String(orderId));
                    if (emailId !== undefined) sessionStorage.setItem('selected_email_id', String(emailId));
                  } catch {}
                  const targetId = orderNr || (orderId !== undefined ? String(orderId) : '');
                  if (targetId) {
                    navigate(`/validation/${encodeURIComponent(targetId)}`, { replace: true });
                  }
                }}
                onNavigateToExceptions={() => handleNav('exceptions')}
              />
            ) : (
              <OrdersView
                key="view-validation-queue"
                mode="validation"
                language={language}
                totalCountFromSidebar={validationCount}
                onOpenOrder={(nr, orderId, emailId) => {
                  setSelectedOrderNr(nr);
                  if (orderId !== undefined) setSelectedOrderId(orderId);
                  if (emailId !== undefined) setSelectedEmailId(emailId);
                  setViewingValidationDetail(true);
                  handleNav('validation', nr, orderId, emailId);
                }}
                onNavigateToExceptions={() => handleNav('exceptions')}
              />
            )
          ) : activeModule === 'exceptions' ? (
            <ExceptionsView
              key="view-exceptions"
              language={language}
              userName={userName}
              onOpenOrder={(nr) => handleNav('validation', nr)}
              onNavigateToOrders={() => handleNav('orders')}
            />
          ) : activeModule === 'notifications' ? (
            <NotificationsView
              key="view-notifications"
              language={language}
              notifications={notifications}
              onUpdateNotifications={setNotifications}
              onOpenOrder={(nr, id) => handleNav('validation', nr, id)}
            />
          ) : activeModule === 'institutions' ? (
            <SettingsView
              key="view-institutions"
              language={language}
              userName={userName}
            />
          ) : activeModule === 'roles' ? (
            <RolesView
              key="view-roles"
              language={language}
              currentUserId={user?.id}
            />
          ) : activeModule === 'audit' ? (
            <AuditView
              key="view-audit"
              language={language}
            />
          ) : activeModule === 'learning' ? (
            <LearningView
              key="view-learning"
              language={language}
            />
          ) : (
            <div key="view-overview" className="a-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Top Action Header */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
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
                    {language === 'NL' ? 'Overzicht' : 'Overview'}
                  </h1>
                  <p style={{ margin: 0, color: '#4D4D4D' }}>
                    {language === 'NL'
                      ? 'De bestellingen van vandaag, van mailbox tot Business Central. Elke order wordt gecontroleerd door een medewerker.'
                      : "Today's orders, from mailbox to Business Central. Every order is approved by an employee."}
                  </p>
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {hasPermission('insights') && (
                    <button
                      onClick={() => handleNav('insights')}
                      className="bg"
                      style={{
                        minHeight: '44px',
                        padding: '0 16px',
                        border: '1px solid #1A1A1A',
                        background: '#FFFFFF',
                        borderRadius: 0,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        fontSize: '13px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        cursor: 'pointer',
                      }}
                    >
                      {language === 'NL' ? 'ALLE INZICHTEN' : 'ALL INSIGHTS'}
                      <svg className="s" viewBox="0 0 24 24" style={{ color: '#E20714' }}>
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </button>
                  )}
                  {hasPermission('validation') && (
                    <button
                      onClick={() => {
                        setViewingValidationDetail(false);
                        handleNav('validation');
                      }}
                      className="bp"
                      style={{
                        minHeight: '44px',
                        padding: '0 18px',
                        background: '#E20714',
                        color: '#FFFFFF',
                        border: 0,
                        borderRadius: 0,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      {language === 'NL'
                        ? `START VALIDATIE ( ${validationCount} )`
                        : `START VALIDATION ( ${validationCount} )`}
                      <svg className="s" viewBox="0 0 24 24">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* Orders today KPI Flow Card */}
              <section
                aria-label={language === 'NL' ? 'Orders vandaag' : 'Orders today'}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #DADADA',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '6px 10px',
                    padding: '14px 20px',
                    borderBottom: '1px solid #DADADA',
                  }}
                >
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: "'Archivo', system-ui, sans-serif",
                      fontWeight: 700,
                      fontSize: '18px',
                      color: '#1A1A1A',
                    }}
                  >
                    {language === 'NL' ? 'Orders vandaag' : 'Orders today'}
                  </h2>
                  <span style={{ fontSize: '12px', color: '#6B6B6B', marginLeft: 'auto' }}>
                    {language === 'NL'
                      ? 'In de volgorde van de stroom · live data'
                      : 'In the order of the flow · live data'}
                  </span>
                </div>

                {/* Responsive 2-Column Flow Grid */}
                <div
                  className="orders-flow-grid"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    columnGap: '32px',
                    padding: '4px 20px 8px 20px',
                  }}
                >
                  {(() => {
                    const s = todaySummary;
                    const counts = [
                      s?.received ?? 0,
                      s?.incorporated ?? 0,
                      s?.awaiting_inspection ?? 0,
                      s?.approved ?? 0,
                      s?.rejected ?? 0,
                      s?.synchronized ?? 0,
                    ];
                    const maxCount = Math.max(...counts, 1);
                    const pct = (val: number) => (val > 0 ? Math.max(8, Math.round((val / maxCount) * 100)) : 0);

                    const liveFlowTiles = [
                      {
                        nr: '01',
                        label: 'Received',
                        step: 'Mail intake',
                        who: 'System',
                        sub: 'order emails received today',
                        barColor: '#E20714',
                        shown: counts[0],
                        w: pct(counts[0]),
                        d: 60,
                        bd: 250,
                      },
                      {
                        nr: '02',
                        label: 'Incorporated',
                        step: 'OCR and AI',
                        who: 'Automatic',
                        sub: 'processed orders today',
                        barColor: '#E20714',
                        shown: counts[1],
                        w: pct(counts[1]),
                        d: 130,
                        bd: 340,
                      },
                      {
                        nr: '03',
                        label: 'Awaiting inspection',
                        step: 'Validation',
                        who: 'Employee',
                        sub: 'awaiting human review',
                        barColor: '#E20714',
                        shown: counts[2],
                        w: pct(counts[2]),
                        d: 200,
                        bd: 430,
                      },
                      {
                        nr: '04',
                        label: 'Approved',
                        step: 'Validation',
                        who: 'Employee',
                        sub: 'approved today',
                        barColor: '#E20714',
                        shown: counts[3],
                        w: pct(counts[3]),
                        d: 270,
                        bd: 520,
                      },
                      {
                        nr: '05',
                        label: 'Rejected',
                        step: 'Validation',
                        who: 'Employee',
                        sub: 'rejected today',
                        barColor: '#767676',
                        shown: counts[4],
                        w: pct(counts[4]),
                        d: 340,
                        bd: 610,
                      },
                      {
                        nr: '06',
                        label: 'Synchronized with BC',
                        step: 'Business Central',
                        who: 'Automatic',
                        sub: 'synced to Business Central today',
                        barColor: '#E20714',
                        shown: counts[5],
                        w: pct(counts[5]),
                        d: 410,
                        bd: 700,
                      },
                    ];

                    return liveFlowTiles.map((k) => (
                    <button
                      key={k.nr}
                      onClick={() => handleNav('orders')}
                      className="a-stag row"
                      title={`${k.step} · ${k.who} · ${k.sub}`}
                      style={{
                        animationDelay: `${k.d}ms`,
                        display: 'grid',
                        gridTemplateColumns: '22px minmax(0, 1fr) minmax(60px, 0.8fr) 30px',
                        gap: '12px',
                        alignItems: 'center',
                        padding: '9px 0',
                        background: 'transparent',
                        border: 0,
                        borderBottom: '1px solid #EBEBEB',
                        textAlign: 'left',
                        color: '#1A1A1A',
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "'Archivo', system-ui, sans-serif",
                          fontWeight: 700,
                          fontSize: '12px',
                          color: '#E20714',
                        }}
                      >
                        {k.nr}
                      </span>
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {FLOW_STEP_LABELS[k.label]
                          ? (language === 'NL' ? FLOW_STEP_LABELS[k.label].nl : FLOW_STEP_LABELS[k.label].en)
                          : k.label}
                      </span>
                      <span style={{ display: 'block', height: '4px', background: '#F2F2F2' }}>
                        <span
                          className="a-barx"
                          style={{
                            animationDelay: `${k.bd}ms`,
                            display: 'block',
                            height: '4px',
                            width: `${k.w}%`,
                            background: k.barColor,
                          }}
                        />
                      </span>
                      <span
                        style={{
                          fontFamily: "'Archivo', system-ui, sans-serif",
                          fontWeight: 700,
                          fontSize: '16px',
                          lineHeight: 1,
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {k.shown}
                      </span>
                    </button>
                  ));
                  })()}
                </div>
              </section>

              {/* Waiting for you Card */}
              <section
                aria-label={language === 'NL' ? 'Wachten op u' : 'Waiting for you'}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #DADADA',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '6px 10px',
                    padding: '14px 20px',
                    borderBottom: '1px solid #DADADA',
                  }}
                >
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: "'Archivo', system-ui, sans-serif",
                      fontWeight: 700,
                      fontSize: '18px',
                      color: '#1A1A1A',
                    }}
                  >
                    {language === 'NL' ? 'Wachten op u' : 'Waiting for you'}
                  </h2>
                  <span
                    onClick={() => hasPermission('validation') && handleNav('validation')}
                    title={language === 'NL' ? 'Ga naar validatie' : 'Go to validation'}
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      padding: '1px 8px',
                      background: '#E20714',
                      color: '#FFFFFF',
                      borderRadius: '2px',
                      cursor: hasPermission('validation') ? 'pointer' : 'default',
                    }}
                  >
                    {validationCount}
                  </span>
                  <span style={{ fontSize: '12px', color: '#6B6B6B', marginLeft: 'auto' }}>
                    {language === 'NL'
                      ? 'Eerst extra aandacht, dan de langst wachtende'
                      : 'Extra attention first, then the longest waiting'}
                  </span>
                </div>

                {/* Waiting List Rows */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {loadingWaitingOrders && waitingOrders.length === 0 ? (
                    <div style={{ padding: '24px 20px', textAlign: 'center', color: '#6B6B6B', fontSize: '13px' }}>
                      {language === 'NL' ? 'Laden van wachtende orders...' : 'Loading waiting orders...'}
                    </div>
                  ) : waitingOrders.length === 0 ? (
                    <div style={{ padding: '32px 20px', textAlign: 'center', color: '#6B6B6B', fontSize: '13px' }}>
                      {language === 'NL' ? 'Geen orders die wachten op validatie' : 'No orders waiting for validation'}
                    </div>
                  ) : (
                    waitingOrders.map((o, idx) => {
                      const confVal =
                        o.confidence != null
                          ? Math.round(o.confidence <= 1 ? o.confidence * 100 : o.confidence)
                          : null;
                      const waitTxt =
                        language === 'NL'
                          ? (o.wait_text || '').replace('hours', 'uur').replace('min', 'min')
                          : (o.wait_text || '');
                      const reason =
                        language === 'NL'
                          ? (o.reason === 'All lines above threshold, standard inspection required.' || o.reason === 'all lines above threshold'
                              ? 'Alle regels boven drempelwaarde, standaard controle vereist.'
                              : o.reason === 'Inspection required before approval.'
                              ? 'Controle vereist voor goedkeuring.'
                              : o.reason)
                          : o.reason;

                      return (
                        <div
                          key={o.order_id || o.order_number || idx}
                          className="a-stag"
                          style={{
                            animationDelay: `${(idx + 1) * 70}ms`,
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: '10px 16px',
                            padding: '14px 20px',
                            borderBottom: '1px solid #EBEBEB',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: '1 1 220px', minWidth: 0 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontFamily: "'IBM Plex Mono', monospace",
                                  fontSize: '13px',
                                  fontWeight: 500,
                                }}
                              >
                                {o.order_number}
                              </span>
                              <span style={{ fontWeight: 600, color: '#1A1A1A' }}>
                                {o.customer_name || (language === 'NL' ? 'Onbekende klant' : 'Unknown customer')}
                              </span>
                            </span>
                            <span style={{ fontSize: '13px', color: '#4D4D4D' }}>{reason}</span>
                          </div>

                          <ConfidenceBadge value={confVal} threshold={70} />

                          <span
                            style={{
                              fontSize: '13px',
                              color: o.wait_color || '#4D4D4D',
                              fontWeight: 600,
                              minWidth: '64px',
                            }}
                          >
                            {waitTxt}
                          </span>

                          {hasPermission('validation') && (
                            <button
                              onClick={() => handleNav('validation', o.order_number, o.order_id, o.email_id)}
                              className="bd"
                              style={{
                                minHeight: '40px',
                                padding: '0 14px',
                                background: '#FFFFFF',
                                color: '#E20714',
                                border: '1px solid #E20714',
                                borderRadius: 0,
                                fontWeight: 700,
                                fontSize: '13px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.06em',
                                cursor: 'pointer',
                              }}
                            >
                              {language === 'NL' ? 'VALIDEREN' : 'VALIDATE'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Lock Warning Footer */}
                <div
                  style={{
                    padding: '12px 20px',
                    fontSize: '13px',
                    color: '#4D4D4D',
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center',
                  }}
                >
                  <svg className="s" viewBox="0 0 24 24">
                    <rect x="4" y="11" width="16" height="10" rx="1" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                  {language === 'NL'
                    ? 'Er gaat niets automatisch naar Business Central.'
                    : 'Nothing goes automatically to Business Central.'}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
      </div>
    </div>
  );
};
