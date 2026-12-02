import React, { useState, useEffect } from 'react';
import { Bell, Check, Loader2, Send } from 'lucide-react';
import {
  checkPushSubscriptionStatus,
  subscribeUserToPush,
  unsubscribeUserFromPush,
  sendLocalTestPushNotification,
} from '../../utils/pushNotifications';
import { toast } from '../ui/Toast';

interface PushNotificationToggleProps {
  memberId: string;
  showTestButton?: boolean;
}

export const PushNotificationToggle: React.FC<PushNotificationToggleProps> = ({
  memberId,
  showTestButton = true,
}) => {
  const [loading, setLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [supported, setSupported] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    async function initStatus() {
      const status = await checkPushSubscriptionStatus();
      setSupported(status.supported);
      setSubscribed(status.subscribed);
    }
    initStatus();
  }, [memberId]);

  const handleToggle = async () => {
    setLoading(true);
    setStatusMessage(null);

    if (subscribed) {
      const res = await unsubscribeUserFromPush(memberId);
      if (res.success) {
        setSubscribed(false);
        setStatusMessage('Notificările au fost dezactivate.');
      } else {
        setStatusMessage(res.message);
      }
    } else {
      const res = await subscribeUserToPush(memberId);
      if (res.success) {
        setSubscribed(true);
        setStatusMessage('Notificările Push au fost activate.');
      } else {
        setStatusMessage(res.message);
      }
    }

    setLoading(false);
  };

  const handleTestNotification = async () => {
    setTestLoading(true);
    setStatusMessage('Se trimite notificarea de test…');
    try {
      const shown = await sendLocalTestPushNotification();
      if (shown) {
        setStatusMessage('Notificarea de test a fost afișată.');
        toast.success('Notificarea de test a fost afișată.');
      } else {
        if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
          setStatusMessage('Permisiunea pentru notificări nu a fost acordată.');
          toast.info('Permite mai întâi notificările în browser.');
        } else {
          setStatusMessage('Notificare de test declanșată pe acest dispozitiv.');
          toast.info('Notificare de test declanșată.');
        }
      }
    } catch {
      setStatusMessage('Eroare la afișarea notificării.');
      toast.error('Eroare la trimiterea notificării de test.');
    } finally {
      setTestLoading(false);
    }
  };

  if (!supported) {
    return (
      <div className="text-xs font-bold text-[color:var(--ink)] p-2">
        Acest browser sau dispozitiv nu suportă notificări push.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
      <div className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-ui)]">
        <button
          onClick={handleToggle}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] font-bold text-xs transition-colors duration-200 cursor-pointer ${
            subscribed
              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] hover:opacity-90'
              : 'btn-civic-primary'
          }`}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : subscribed ? (
            <>
              <Check className="w-3.5 h-3.5" />
              Notificări active
            </>
          ) : (
            <>
              <Bell className="w-3.5 h-3.5" />
              Activează notificările
            </>
          )}
        </button>

        {showTestButton && subscribed && (
          <button
            onClick={handleTestNotification}
            disabled={testLoading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] btn-civic-secondary text-xs font-bold transition-colors cursor-pointer"
          >
            {testLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Send className="w-3 h-3 text-[color:var(--ink-soft)]" />
            )}
            Trimite un test
          </button>
        )}
      </div>

      {statusMessage && (
        <div className="text-[11px] font-medium text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
          {statusMessage}
        </div>
      )}
    </div>
  );
};
