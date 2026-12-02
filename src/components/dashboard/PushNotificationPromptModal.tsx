import React, { useState, useEffect } from 'react';
import { Bell, CheckCircle2, ShieldCheck, X, Loader2 } from 'lucide-react';
import { checkPushSubscriptionStatus, subscribeUserToPush } from '../../utils/pushNotifications';

interface PushNotificationPromptModalProps {
  memberId: string;
}

export const PushNotificationPromptModal: React.FC<PushNotificationPromptModalProps> = ({ memberId }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    async function checkStatus() {
      // Verificăm dacă utilizatorul a respins bannerul în ultimele 5 zile
      const dismissedTimestamp = localStorage.getItem('interact_push_prompt_dismissed');
      if (dismissedTimestamp) {
        const diffDays = (Date.now() - parseInt(dismissedTimestamp, 10)) / (1000 * 60 * 60 * 24);
        if (diffDays < 5) {
          return;
        }
      }

      const status = await checkPushSubscriptionStatus();
      // Dacă browserul suportă și utilizatorul nu este încă abonat sau permisiunea este default
      if (status.supported && !status.subscribed && status.permission !== 'denied') {
        // Afișăm după 2 secunde de la încărcare pentru o experiență lină
        const timer = setTimeout(() => setIsVisible(true), 2000);
        return () => clearTimeout(timer);
      }
    }

    checkStatus();
  }, [memberId]);

  const handleEnable = async () => {
    setLoading(true);
    const res = await subscribeUserToPush(memberId);
    setLoading(false);

    if (res.success) {
      setSuccess(true);
      setTimeout(() => {
        setIsVisible(false);
      }, 2200);
    } else {
      // Dacă utilizatorul a refuzat sau a închis popup-ul browserului
      setIsVisible(false);
      localStorage.setItem('interact_push_prompt_dismissed', Date.now().toString());
    }
  };

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem('interact_push_prompt_dismissed', Date.now().toString());
  };

  if (!isVisible) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-4 sm:p-6 bg-[#101D34]/60 animate-in fade-in duration-150 font-[family-name:var(--font-ui)]"
      onClick={handleDismiss}
    >
      <div 
        className="relative w-full max-w-lg bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-6 sm:p-7 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] text-[color:var(--ink)] overflow-hidden animate-in zoom-in-95 duration-150 font-[family-name:var(--font-ui)]"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Close button */}
        <button
          onClick={handleDismiss}
          className="absolute top-3 right-3 p-2.5 text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] rounded-[4px] hover:bg-[color:var(--paper)] transition-colors cursor-pointer"
          title="Închide"
        >
          <X size={16} />
        </button>

        {success ? (
          <div className="py-6 text-center space-y-2.5 animate-in zoom-in-95 duration-150 font-[family-name:var(--font-ui)]">
            <CheckCircle2 size={32} className="mx-auto text-[color:var(--ok)]" />
            <h3 className="text-xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)]">Notificările sunt active</h3>
            <p className="text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
              Primești alerte pe dispozitiv pentru evenimente, voturi și motivări.
            </p>
          </div>
        ) : (
          <div className="space-y-4 font-[family-name:var(--font-ui)]">
            <h3 className="pr-8 text-xl font-semibold text-[color:var(--ink)] leading-tight font-[family-name:var(--font-display)]">
              Fii la curent cu activitatea clubului
            </h3>

            <p className="text-sm text-[color:var(--ink-soft)] leading-relaxed font-[family-name:var(--font-ui)]">
              Activează alertele pe telefon sau PC ca să nu pierzi o întâlnire sau o decizie:
            </p>

            <ul className="space-y-2 text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[color:var(--rotary-blue)] shrink-0" />
                <span>Ședințe și proiecte noi</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[color:var(--rotary-blue)] shrink-0" />
                <span>Răspunsuri la motivări</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[color:var(--rotary-blue)] shrink-0" />
                <span>Voturi și sondaje oficiale</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[color:var(--rotary-blue)] shrink-0" />
                <span>Aprecieri primite</span>
              </li>
            </ul>

            {/* Action Buttons */}
            <div className="pt-1.5 flex flex-col sm:flex-row gap-2.5 font-[family-name:var(--font-ui)]">
              <button
                onClick={handleEnable}
                disabled={loading}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] font-bold text-sm py-2.5 px-4 min-h-[40px] rounded-[4px] shadow-xs transition-colors cursor-pointer"
              >
                {loading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <Bell size={16} />
                    Activează notificările
                  </>
                )}
              </button>

              <button
                onClick={handleDismiss}
                disabled={loading}
                className="inline-flex items-center justify-center text-sm font-semibold text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] py-2 px-3 min-h-[40px] rounded-[4px] hover:bg-[color:var(--paper)] transition-colors cursor-pointer"
              >
                Mai târziu
              </button>
            </div>

            <div className="flex items-center justify-center gap-1 text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
              <ShieldCheck size={12} />
              <span>Poți opri permisiunea oricând din setările browserului.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
