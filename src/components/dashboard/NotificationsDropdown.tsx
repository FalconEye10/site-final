import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, CheckCheck, Heart, Megaphone, CheckCircle2, XCircle, PieChart, ChevronRight, Calendar, Trash2 } from 'lucide-react';
import { supabase } from '../../supabase';
import { PushNotificationToggle } from './PushNotificationToggle';
import { sendSystemNotification, sendLocalTestPushNotification } from '../../utils/pushNotifications';
import { formatRomaniaDateTime } from '../../utils/romaniaTime';
import { toast } from '../ui/Toast';

export interface NotificationItem {
  id: string;
  type: 'excuse_approved' | 'excuse_rejected' | 'news' | 'poll' | 'event' | 'kudos';
  title: string;
  description: string;
  timestamp: string;
  targetSection: string;
  isRead?: boolean;
}

interface NotificationsDropdownProps {
  currentUserId?: string;
  currentUsername?: string;
  isAdmin?: boolean;
  onNavigateToSection: (sectionId: string) => void;
}

export const NotificationsDropdown: React.FC<NotificationsDropdownProps> = ({
  currentUserId,
  currentUsername,
  isAdmin,
  onNavigateToSection,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const storageKey = useMemo(() => {
    return currentUserId ? `camena_read_notifications_${currentUserId}` : 'camena_read_notifications_global';
  }, [currentUserId]);

  const deletedStorageKey = useMemo(() => {
    return currentUserId ? `camena_deleted_notifications_${currentUserId}` : 'camena_deleted_notifications_global';
  }, [currentUserId]);

  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const key = currentUserId ? `camena_read_notifications_${currentUserId}` : 'camena_read_notifications_global';
      const saved = localStorage.getItem(key) || localStorage.getItem('read_notifications_v2') || localStorage.getItem('camena_read_notifications');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      const key = currentUserId ? `camena_deleted_notifications_${currentUserId}` : 'camena_deleted_notifications_global';
      const saved = localStorage.getItem(key) || localStorage.getItem('camena_deleted_notifications');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Re-sync when currentUserId changes or when user logs in
  useEffect(() => {
    try {
      const key = currentUserId ? `camena_read_notifications_${currentUserId}` : 'camena_read_notifications_global';
      const saved = localStorage.getItem(key) || localStorage.getItem('read_notifications_v2') || localStorage.getItem('camena_read_notifications');
      if (saved) {
        setReadIds(JSON.parse(saved));
      }
    } catch {
      // ignore
    }

    try {
      const delKey = currentUserId ? `camena_deleted_notifications_${currentUserId}` : 'camena_deleted_notifications_global';
      const savedDel = localStorage.getItem(delKey) || localStorage.getItem('camena_deleted_notifications');
      if (savedDel) {
        setDeletedIds(JSON.parse(savedDel));
      }
    } catch {
      // ignore
    }
  }, [currentUserId]);

  const [rawKudos, setRawKudos] = useState<any[]>([]);
  const [rawAbsences, setRawAbsences] = useState<any[]>([]);
  const [rawNews, setRawNews] = useState<any[]>([]);
  const [rawPolls, setRawPolls] = useState<any[]>([]);
  const [rawPitches, setRawPitches] = useState<any[]>([]);
  const [rawEvents, setRawEvents] = useState<any[]>([]);
  const [currentMemberData, setCurrentMemberData] = useState<any>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const saveReadNotifications = (ids: string[]) => {
    setReadIds(ids);
    try {
      const jsonStr = JSON.stringify(ids);
      localStorage.setItem(storageKey, jsonStr);
      localStorage.setItem('camena_read_notifications', jsonStr);
      localStorage.setItem('read_notifications_v2', jsonStr);
    } catch (e) {
      console.warn('Eroare la salvarea notificărilor citite în localStorage:', e);
    }
  };

  const saveDeletedNotifications = (ids: string[]) => {
    setDeletedIds(ids);
    try {
      const jsonStr = JSON.stringify(ids);
      localStorage.setItem(deletedStorageKey, jsonStr);
      localStorage.setItem('camena_deleted_notifications', jsonStr);
    } catch (e) {
      console.warn('Eroare la salvarea notificărilor șterse în localStorage:', e);
    }
  };

  const handleSendTestPush = async () => {
    if (isSendingTest) return;
    setIsSendingTest(true);
    try {
      const shown = await sendLocalTestPushNotification();
      if (shown) {
        toast.success('Notificarea push de test a fost afișată local pe acest dispozitiv!');
      } else {
        if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
          toast.info('Te rugăm să permiți notificările în browser/dispozitiv mai întâi.');
        } else {
          toast.info('Notificarea push de test a fost declanșată local.');
        }
      }
    } catch {
      toast.error('Eroare la afișarea notificării de test.');
    } finally {
      setIsSendingTest(false);
    }
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Fetch real-time data sources
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [kudosRes, absRes, newsRes, pollsRes, pitchRes, eventRes] = await Promise.all([
          supabase.from('kudos').select('*').order('createdAt', { ascending: false }).limit(10),
          supabase.from('absence_requests').select('*').order('timestamp', { ascending: false }).limit(10),
          supabase.from('news').select('*').order('createdAt', { ascending: false }).limit(5),
          supabase.from('polls').select('*').order('createdAt', { ascending: false }).limit(5),
          supabase.from('project_pitches').select('*').order('createdAt', { ascending: false }).limit(5),
          supabase.from('events').select('*').order('date', { ascending: false }).limit(5),
        ]);

        if (kudosRes.data) setRawKudos(kudosRes.data);
        if (absRes.data) setRawAbsences(absRes.data);
        if (newsRes.data) setRawNews(newsRes.data);
        if (pollsRes.data) setRawPolls(pollsRes.data);
        if (pitchRes.data) setRawPitches(pitchRes.data);
        if (eventRes.data) setRawEvents(eventRes.data);

        if (currentUserId && currentUsername) {
          const { data: memberData } = await supabase
            .from('members')
            .select('*')
            .or(`id.eq.${currentUserId},username.eq.${currentUsername}`)
            .maybeSingle();
          if (memberData) setCurrentMemberData(memberData);
        } else if (currentUserId) {
          const { data: memberData } = await supabase
            .from('members')
            .select('*')
            .eq('id', currentUserId)
            .maybeSingle();
          if (memberData) setCurrentMemberData(memberData);
        } else if (currentUsername) {
          const { data: memberData } = await supabase
            .from('members')
            .select('*')
            .eq('username', currentUsername)
            .maybeSingle();
          if (memberData) setCurrentMemberData(memberData);
        }
      } catch (err) {
        console.error('Error loading notifications:', err);
      }
    };

    fetchData();

    // Subscribe to channels for live updates
    const channel = supabase
      .channel('notifications_realtime_channel_v3')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'kudos' }, (payload: any) => {
        fetchData();
        if (payload?.new && (payload.new.toId === currentUserId || payload.new.toName?.toLowerCase() === currentUsername?.toLowerCase())) {
          sendSystemNotification({
            title: `Kudos primit de la ${payload.new.fromName || 'un coleg'}`,
            body: `"${payload.new.message || payload.new.badgeType || 'Apreciere deosebită'}"`,
            url: '/#kudos',
          });
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'absence_requests' }, (payload: any) => {
        fetchData();
        if (payload?.new && isAdmin) {
          sendSystemNotification({
            title: 'Cerere nouă de învoire',
            body: `${payload.new.memberName || 'Un voluntar'} a solicitat învoire: "${payload.new.reason || ''}"`,
            url: '/#prezenta',
          });
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'absence_requests' }, (payload: any) => {
        fetchData();
        if (payload?.new && (payload.new.memberId === currentUserId || payload.new.memberName?.toLowerCase() === currentUsername?.toLowerCase())) {
          if (payload.new.status === 'approved') {
            sendSystemNotification({
              title: 'Cerere de motivare aprobată',
              body: 'Absența ta a fost motivată oficial de către Board.',
              url: '/#prezenta',
            });
          } else if (payload.new.status === 'rejected') {
            sendSystemNotification({
              title: 'Cerere de motivare respinsă',
              body: `Motiv: ${payload.new.reason || 'Verifică detaliile în secțiunea Prezență.'}`,
              url: '/#prezenta',
            });
          }
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'news' }, (payload: any) => {
        fetchData();
        if (payload?.new) {
          sendSystemNotification({
            title: `Știre nouă: ${payload.new.title}`,
            body: payload.new.content ? (payload.new.content.slice(0, 80) + '...') : 'Află noutățile clubului.',
            url: '/#stiri',
          });
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'polls' }, (payload: any) => {
        fetchData();
        if (payload?.new) {
          sendSystemNotification({
            title: `Sondaj nou: ${payload.new.question}`,
            body: 'Exprimă-ți opinia pe platforma clubului.',
            url: '/#idei',
          });
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'project_pitches' }, (payload: any) => {
        fetchData();
        if (payload?.new) {
          sendSystemNotification({
            title: `Propunere nouă de proiect`,
            body: `"${payload.new.title}" de la ${payload.new.submitterName || 'un coleg'}.`,
            url: '/#comunitate',
          });
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, () => {
        fetchData();
        // S-a eliminat sendSystemNotification() de aici deoarece notificarea oficială 
        // este deja expediată prin triggerEventPushNotification() la crearea evenimentului.
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events' }, () => {
        fetchData();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'members' }, (payload: any) => {
        if (payload?.new && (payload.new.id === currentUserId || payload.new.username === currentUsername)) {
          setCurrentMemberData(payload.new);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, currentUsername, isAdmin]);

  // Transform raw data into structured notifications
  const notifications: NotificationItem[] = useMemo(() => {
    const list: NotificationItem[] = [];


    // 2. Absence Requests of user
    rawAbsences.forEach(req => {
      if (currentUserId && (req.memberId === currentUserId || req.memberName?.toLowerCase() === currentUsername?.toLowerCase())) {
        if (req.status === 'approved') {
          list.push({
            id: `abs_app_${req.id}`,
            type: 'excuse_approved',
            title: 'Cerere de motivare aprobată',
            description: `Board-ul a aprobat motivarea ta pentru ședință.`,
            timestamp: req.timestamp || req.createdAt,
            targetSection: 'prezenta',
          });
        } else if (req.status === 'rejected') {
          list.push({
            id: `abs_rej_${req.id}`,
            type: 'excuse_rejected',
            title: 'Cerere de motivare respinsă',
            description: `Motivul: ${req.reason || 'Verifică detaliile în secțiunea Prezență.'}`,
            timestamp: req.timestamp || req.createdAt,
            targetSection: 'prezenta',
          });
        }
      }
    });

    // 3. News announcements
    rawNews.forEach(n => {
      list.push({
        id: `news_${n.id}`,
        type: 'news',
        title: `Știre nouă: ${n.title}`,
        description: n.content ? (n.content.slice(0, 75) + '...') : 'Află noutățile clubului.',
        timestamp: n.createdAt,
        targetSection: 'stiri',
      });
    });

    // 4. Project Pitches
    rawPitches.forEach(p => {
      list.push({
        id: `pitch_${p.id}`,
        type: 'poll',
        title: `Propunere Proiect: ${p.title}`,
        description: `Propusă de ${p.submitterName || 'un coleg'}. Intră să votezi și să comentezi.`,
        timestamp: p.createdAt,
        targetSection: 'sugestii',
      });
    });

    // 5. Active Polls
    rawPolls.forEach(p => {
      list.push({
        id: `poll_${p.id}`,
        type: 'poll',
        title: `Sondaj nou: ${p.question}`,
        description: 'Exprimă-ți votul democratic pentru deciziile clubului.',
        timestamp: p.createdAt,
        targetSection: 'idei',
      });
    });

    // 6. Upcoming Events
    rawEvents.forEach(e => {
      list.push({
        id: `event_${e.id}`,
        type: 'event',
        title: `Eveniment: ${e.title}`,
        description: `${e.date || ''} la ${e.time || '18:00'} - ${e.location || 'Sediul Clubului'}`,
        timestamp: e.createdAt || e.date,
        targetSection: 'calendar',
      });
    });

    // 7. Kudos received
    rawKudos.forEach(k => {
      const toId = k.toId || k.recipientId;
      const toName = (k.toName || k.recipientName || '').toLowerCase();
      const fromName = k.fromName || k.senderName || 'un coleg';
      const isTarget = currentUserId && (toId === currentUserId || toName === (currentUsername || '').toLowerCase());
      if (isTarget) {
        list.push({
          id: `kudos_${k.id}`,
          type: 'kudos',
          title: `Kudos primit de la ${fromName}!`,
          description: `"${k.message || k.badgeType || 'Apreciere deosebită'}"`,
          timestamp: k.createdAt,
          targetSection: 'kudos',
        });
      }
    });

    // Sort descending by timestamp
    return list.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [rawKudos, rawAbsences, rawNews, rawPolls, rawPitches, rawEvents, currentMemberData, currentUserId, currentUsername]);

  // Filter out deleted notifications
  const visibleNotifications = useMemo(() => {
    return notifications.filter(n => !deletedIds.includes(n.id));
  }, [notifications, deletedIds]);

  const unreadCount = visibleNotifications.filter(n => !readIds.includes(n.id)).length;

  const markAllAsRead = () => {
    const allIds = Array.from(new Set([...readIds, ...visibleNotifications.map(n => n.id)]));
    saveReadNotifications(allIds);
    toast.success('Toate notificările au fost marcate ca citite.');
  };

  const handleMarkSingleAsRead = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    e.preventDefault();
    if (!readIds.includes(id)) {
      const updated = Array.from(new Set([...readIds, id]));
      saveReadNotifications(updated);
      toast.success('Notificare marcată ca citită.');
    }
  };

  const handleDeleteNotification = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    e.preventDefault();
    const updated = Array.from(new Set([...deletedIds, id]));
    saveDeletedNotifications(updated);
    if (!readIds.includes(id)) {
      saveReadNotifications(Array.from(new Set([...readIds, id])));
    }
    toast.info('Notificare ștearsă.');
  };

  const handleDeleteAll = () => {
    if (visibleNotifications.length === 0) return;
    const allIds = Array.from(new Set([...deletedIds, ...visibleNotifications.map(n => n.id)]));
    saveDeletedNotifications(allIds);
    saveReadNotifications(Array.from(new Set([...readIds, ...visibleNotifications.map(n => n.id)])));
    toast.success('Toate notificările au fost șterse.');
  };

  const handleNotificationClick = (item: NotificationItem) => {
    if (!readIds.includes(item.id)) {
      const updated = Array.from(new Set([...readIds, item.id]));
      saveReadNotifications(updated);
    }
    setIsOpen(false);
    onNavigateToSection(item.targetSection);
  };

  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'kudos':
        return <Heart size={16} className="text-[color:var(--bad)] fill-[color:var(--bad)]" />;
      case 'excuse_approved':
        return <CheckCircle2 size={16} className="text-[color:var(--ok)]" />;
      case 'excuse_rejected':
        return <XCircle size={16} className="text-[color:var(--bad)]" />;
      case 'news':
        return <Megaphone size={16} className="text-[color:var(--rotary-blue)]" />;
      case 'poll':
        return <PieChart size={16} className="text-[color:var(--rotary-blue)]" />;
      case 'event':
        return <Calendar size={16} className="text-[color:var(--rotary-blue)]" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(v => !v)}
        className="relative p-2.5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--ink)] hover:text-[color:var(--ink)] transition-colors shrink-0 cursor-pointer shadow-xs"
        title="Notificări"
        aria-label="Deschide panoul de notificări"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-[4px] bg-[color:var(--bad)] text-[color:var(--paper-card)] text-[9px] font-bold flex items-center justify-center font-[family-name:var(--font-ui)] tabular-nums shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Dropdown Panel & Click-Outside Dismiss Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop that intercepts clicks/taps on mobile and desktop,
                dismissing the dropdown FIRST without activating whatever was clicked underneath */}
            <div
              className="fixed inset-0 z-[140] bg-[#101D34]/25 sm:bg-transparent"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setIsOpen(false);
              }}
              onTouchStart={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-16 sm:top-[calc(100%+0.5rem)] max-w-sm sm:w-96 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] overflow-hidden z-[150] flex flex-col font-[family-name:var(--font-ui)] text-[color:var(--ink)]"
            >
            {/* Header */}
            <div className="p-3 sm:p-3.5 border-b border-[color:var(--line)] flex items-center justify-between bg-[color:var(--paper)]">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-[4px] bg-[color:var(--rotary-blue)] shadow-xs" />
                <h3 className="text-xs sm:text-sm font-bold tracking-tight text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Centru Notificări</h3>
                {unreadCount > 0 && (
                  <span className="text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs font-[family-name:var(--font-ui)] tabular-nums">
                    {unreadCount} noi
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-[11px] font-bold text-[color:var(--ink-soft)] hover:text-[color:var(--rotary-blue)] flex items-center gap-1 transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                    title="Marchează toate ca citite"
                  >
                    <CheckCheck size={13} />
                    <span>Citite</span>
                  </button>
                )}
                {visibleNotifications.length > 0 && (
                  <button
                    onClick={handleDeleteAll}
                    className="text-[11px] font-bold text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] flex items-center gap-1 transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                    title="Golește toate notificările"
                  >
                    <Trash2 size={13} />
                    <span>Golește</span>
                  </button>
                )}
              </div>
            </div>

            {/* Push Notifications Opt-in Toggle Banner */}
            <div className="p-2.5 bg-[color:var(--paper)] border-b border-[color:var(--line)]">
              <PushNotificationToggle memberId={currentUserId || currentUsername || 'member'} />
              {isAdmin && (
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleSendTestPush}
                    disabled={isSendingTest}
                    title="Afișează o notificare de test strict pe acest dispozitiv (nu trimite celorlalți membri)"
                    className="text-[11px] font-bold text-[color:var(--rotary-blue)] hover:text-[color:var(--rotary-blue)] flex items-center gap-1.5 cursor-pointer bg-[color:var(--paper)] px-2.5 py-1 rounded-[4px] border border-[color:var(--line)] transition-colors"
                  >
                    <Bell size={12} />
                    {isSendingTest ? 'Se afișează...' : 'Testează Notificarea pe Acest Dispozitiv'}
                  </button>
                </div>
              )}
            </div>

            {/* Notification Items List */}
            <div className="max-h-80 overflow-y-auto divide-y divide-[color:var(--line)] font-[family-name:var(--font-ui)]">
              {visibleNotifications.length === 0 ? (
                <div className="p-8 text-center text-[color:var(--ink-soft)] text-xs sm:text-sm font-semibold flex flex-col items-center justify-center gap-2">
                  <Bell size={24} className="opacity-30" />
                  <span>Nu ai notificări momentan.</span>
                </div>
              ) : (
                visibleNotifications.map(item => {
                  const isUnread = !readIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleNotificationClick(item)}
                      className={`group relative p-3 sm:p-3.5 transition-colors cursor-pointer flex items-start gap-3 hover:bg-[color:var(--paper)] ${
                        isUnread ? 'bg-[color:var(--paper)]' : ''
                      }`}
                    >
                      <div className="w-6 h-6 flex items-center justify-center shrink-0 mt-0.5">
                        {getIcon(item.type)}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className={`text-xs sm:text-sm font-bold truncate font-[family-name:var(--font-ui)] ${isUnread ? 'text-[color:var(--rotary-blue)]' : 'text-[color:var(--ink)]'}`}>
                            {item.title}
                          </h4>
                          <div className="flex items-center gap-1 shrink-0">
                            {isUnread && (
                              <button
                                onClick={(e) => handleMarkSingleAsRead(e, item.id)}
                                className="p-1 rounded-[4px] text-[color:var(--rotary-blue)] hover:bg-[color:var(--paper)] transition-colors cursor-pointer"
                                title="Marchează ca citită"
                                aria-label="Marchează ca citită"
                              >
                                <CheckCheck size={13} />
                              </button>
                            )}
                            <button
                              onClick={(e) => handleDeleteNotification(e, item.id)}
                              className="p-1 rounded-[4px] text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] transition-colors cursor-pointer"
                              title="Șterge notificarea"
                              aria-label="Șterge notificarea"
                            >
                              <Trash2 size={13} />
                            </button>
                            {isUnread && (
                              <span className="w-2 h-2 rounded-[4px] bg-[color:var(--rotary-blue)] shrink-0 ml-0.5" />
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] line-clamp-2 mt-0.5">
                          {item.description}
                        </p>

                        <div className="flex items-center justify-between mt-1.5 pt-1 text-xs text-[color:var(--ink-soft)]">
                          <span className="font-[family-name:var(--font-ui)] tabular-nums">
                            {item.timestamp ? formatRomaniaDateTime(item.timestamp, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                          </span>
                          <span className="font-bold text-[color:var(--rotary-blue)] flex items-center gap-0.5 font-[family-name:var(--font-ui)]">
                            Vezi <ChevronRight size={12} />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
    </div>
  );
};
