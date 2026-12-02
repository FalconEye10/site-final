import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastProps {
  id: string;
  message: string;
  type?: ToastType;
}

// Global Event Emitter for Toasts (Lightweight alternative to Context for this setup)
type Listener = (toast: Omit<ToastProps, 'id'>) => void;
let listeners: Listener[] = [];

export const toast = {
  success: (message: string) => listeners.forEach(l => l({ message, type: 'success' })),
  error: (message: string) => listeners.forEach(l => l({ message, type: 'error' })),
  info: (message: string) => listeners.forEach(l => l({ message, type: 'info' })),
};

const AUTO_DISMISS_MS = 4000;

interface ToastItemProps {
  toast: ToastProps;
  reduceMotion: boolean;
  onDismiss: (id: string) => void;
}

function ToastItem({ toast: t, reduceMotion, onDismiss }: ToastItemProps) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(AUTO_DISMISS_MS);
  const startedAtRef = useRef(0);

  // Auto-dismiss timer: pauses on hover/focus, resumes with the remaining time.
  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = setTimeout(() => onDismiss(t.id), remainingRef.current);
    return () => {
      clearTimeout(timer);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAtRef.current)
      );
    };
  }, [paused, t.id, onDismiss]);

  return (
    <motion.div
      layout={!reduceMotion}
      role={t.type === 'error' ? 'alert' : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={
        reduceMotion
          ? { opacity: 0, transition: { duration: 0.1 } }
          : { opacity: 0, transition: { duration: 0.15 } }
      }
      transition={{ duration: reduceMotion ? 0.1 : 0.2, ease: 'easeOut' }}
      className="bg-[#FFFDF7] dark:bg-[#141E33] border border-[#101D34]/[0.14] dark:border-[#EDE7D8]/[0.16] shadow-[0_1px_0_rgba(16,29,52,0.14),0_6px_14px_-8px_rgba(16,29,52,0.28)] rounded-[4px] p-3.5 flex items-center gap-3 w-80 max-w-[calc(100vw-2rem)] pointer-events-auto text-[#101D34] dark:text-[#EDE7D8] font-anthropic"
    >
      {t.type === 'success' && <CheckCircle2 aria-hidden="true" className="text-[#1F6B4A] dark:text-[#6FCB9F] shrink-0" size={18} />}
      {t.type === 'error' && <AlertCircle aria-hidden="true" className="text-[#A3202E] dark:text-[#F08A94] shrink-0" size={18} />}
      {t.type === 'info' && <Info aria-hidden="true" className="text-[#17458F] dark:text-[#8DB4F0] shrink-0" size={18} />}

      <p className="text-sm font-medium text-[#101D34] dark:text-[#EDE7D8] flex-1 min-w-0 break-words font-anthropic leading-snug">{t.message}</p>

      <button
        type="button"
        onClick={() => onDismiss(t.id)}
        aria-label="Închide notificarea"
        className="p-1 rounded-[4px] hover:bg-[#101D34]/[0.06] dark:hover:bg-[#EDE7D8]/[0.08] text-[#44506A] hover:text-[#101D34] dark:text-[#B6BDCB] dark:hover:text-[#EDE7D8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17458F] dark:focus-visible:ring-[#8DB4F0]"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastProps[]>([]);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const handleToast = (newToast: Omit<ToastProps, 'id'>) => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts(prev => [...prev, { ...newToast, id }]);
    };

    listeners.push(handleToast);
    return () => {
      listeners = listeners.filter(l => l !== handleToast);
    };
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <div
      role="region"
      aria-label="Notificări"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-[400] flex flex-col gap-2.5 pointer-events-none font-anthropic"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} reduceMotion={reduceMotion} onDismiss={removeToast} />
        ))}
      </AnimatePresence>
    </div>
  );
}
