import React, { useRef, useState, useEffect, useCallback, useId } from 'react';
import { motion } from 'framer-motion';
import { X, CheckCircle, AlertTriangle, Eraser, Check } from 'lucide-react';
import { TreasuryPayment, processTreasuryPayment } from '../../utils/supabaseService';
import { getTargetMonthForPayment, getTargetAmountForPayment, generateSmartTransactionId } from '../../utils/finance';
import { toast } from '../ui/Toast';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface PaymentModalProps {
  memberId: string;
  memberName: string;
  totalPaid: number;
  joinDateStr?: string;
  currentUserObj?: any;
  onClose: () => void;
  /** Receives the authoritative post-write values from the transaction, not a client-guessed estimate. */
  onSuccess: (newTotalPaid: number, newStatus: string) => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessibility helper for modal dialogs: moves focus into the dialog on open,
 * restores it on close, closes on Escape (unless blocked) and traps Tab.
 */
function useDialogA11y(
  containerRef: React.RefObject<HTMLElement | null>,
  onEscape: () => void,
  escapeBlocked: boolean,
) {
  const onEscapeRef = useRef(onEscape);
  const blockedRef = useRef(escapeBlocked);

  useEffect(() => {
    onEscapeRef.current = onEscape;
    blockedRef.current = escapeBlocked;
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    containerRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const inside = !!activeEl && container.contains(activeEl);

      if (e.key === 'Escape') {
        if (e.defaultPrevented || blockedRef.current) return;
        if (!inside && activeEl !== document.body) return;
        e.preventDefault();
        onEscapeRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0,
      );
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!inside) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (activeEl === first || activeEl === container)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [containerRef]);
}

const SignatureCanvas = ({ title, onSign }: { title: string; onSign: (b64: string | null) => void }) => {
  const uid = useId();
  const labelId = `${uid}-label`;
  const noteId = `${uid}-note`;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const hasDrawnRef = useRef(false);
  const [hasSignature, setHasSignature] = useState(false);

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    initCanvas();
  }, [initCanvas]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const exportSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawnRef.current) {
      onSign(null);
      return;
    }

    try {
      // Export as crisp 400x140 PNG image
      const offCanvas = document.createElement('canvas');
      offCanvas.width = 400;
      offCanvas.height = 140;
      const offCtx = offCanvas.getContext('2d');
      if (!offCtx) return;

      offCtx.fillStyle = '#ffffff';
      offCtx.fillRect(0, 0, 400, 140);
      offCtx.drawImage(canvas, 0, 0, 400, 140);

      const base64 = offCanvas.toDataURL('image/png');
      onSign(base64);
    } catch (err) {
      console.error('Error exporting signature:', err);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      console.debug('Pointer capture not supported:', err);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoords(e);
    isDrawingRef.current = true;
    hasDrawnRef.current = true;
    setHasSignature(true);

    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Desenează un punct imediat la click/tap
    ctx.beginPath();
    ctx.arc(x, y, 1.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    try {
      if (canvasRef.current && canvasRef.current.hasPointerCapture(e.pointerId)) {
        canvasRef.current.releasePointerCapture(e.pointerId);
      }
    } catch (err) {
      console.debug('Pointer capture release error:', err);
    }
    exportSignature();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();

    isDrawingRef.current = false;
    hasDrawnRef.current = false;
    setHasSignature(false);
    onSign(null);
  };

  return (
    <div className="flex flex-col items-center w-full font-[family-name:var(--font-ui)]">
      <div className="flex justify-between items-center w-full mb-1">
        <div className="flex items-center gap-1.5">
          <span id={labelId} className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{title}</span>
          {hasSignature && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[color:var(--ok)] font-[family-name:var(--font-ui)]">
              <Check size={12} className="stroke-[3]" aria-hidden="true" /> Semnat
            </span>
          )}
        </div>
        {hasSignature && (
          <button
            type="button"
            aria-label={`Șterge ${title}`}
            onClick={handleClear}
            className="text-xs flex items-center gap-1 text-[color:var(--bad)] hover:text-[color:var(--bad)] transition-colors cursor-pointer font-[family-name:var(--font-ui)] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bad)]"
          >
            <Eraser size={12} aria-hidden="true" /> Șterge
          </button>
        )}
      </div>
      <p id={noteId} className="sr-only">
        Zonă de semnătură. Semnarea necesită un mouse, un stylus sau un ecran tactil.
      </p>
      <canvas
        ref={canvasRef}
        role="img"
        aria-labelledby={labelId}
        aria-describedby={noteId}
        width={400}
        height={140}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        
        style={{ touchAction: 'none' }}
        className="border-2 border-dashed border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] bg-[color:var(--paper-card)] w-full max-w-[400px] h-[140px] touch-none cursor-crosshair select-none hover:border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] transition-colors shadow-inner"
      />
    </div>
  );
};

export const PaymentModal: React.FC<PaymentModalProps> = ({
  memberId,
  memberName,
  totalPaid,
  joinDateStr,
  currentUserObj,
  onClose,
  onSuccess
}) => {
  const [memberSig, setMemberSig] = useState<string | null>(null);
  const [treasurerSig, setTreasurerSig] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useBodyScrollLock(true);

  const uid = useId();
  const titleId = `${uid}-title`;
  const helperId = `${uid}-helper`;
  const dialogRef = useRef<HTMLDivElement>(null);

  const targetMonth = getTargetMonthForPayment(joinDateStr, totalPaid);
  const targetAmount = getTargetAmountForPayment(joinDateStr, totalPaid);
  const transactionId = generateSmartTransactionId(memberName, new Date());

  const submittingRef = useRef(false);
  const handleSubmit = async () => {
    if (submittingRef.current) return; // dublu-click: blochează înainte de re-render
    if (!memberSig || !treasurerSig) {
      toast.error('Ambele semnături sunt obligatorii pentru finalizarea tranzacției.');
      return;
    }

    const treasurerName =
      currentUserObj?.name ||
      currentUserObj?.nickname ||
      (currentUserObj?.username ? `@${currentUserObj.username}` : 'Trezorerie');
    const treasurerId = currentUserObj?.id;
    const treasurerUsername = currentUserObj?.username;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const paymentDoc: TreasuryPayment = {
        id: transactionId,
        memberId,
        memberName,
        amount: targetAmount,
        month: targetMonth,
        date: new Date().toISOString(),
        memberSignature: memberSig,
        treasurerSignature: treasurerSig,
        recordedBy: treasurerName,
        treasurerId: treasurerId,
        treasurerUsername: treasurerUsername
      };

      const result = await processTreasuryPayment(memberId, paymentDoc);
      toast.success(`Cotizația pentru ${targetMonth} (${targetAmount} RON) a fost înregistrată.`);
      onSuccess(result.newTotalPaid, result.newStatus);
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Eroare la procesarea plății');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  useDialogA11y(dialogRef, onClose, isSubmitting);

  const missingSignatureMessage = isSubmitting
    ? ''
    : !memberSig && !treasurerSig
      ? 'Lipsesc semnăturile membrului și ale trezorierului.'
      : !memberSig
        ? 'Lipsește semnătura membrului.'
        : !treasurerSig
          ? 'Lipsește semnătura trezorierului.'
          : '';

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-2.5 sm:p-4 font-[family-name:var(--font-ui)] overscroll-contain">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-[#101D34]/70"
        aria-hidden="true"
        onClick={onClose}
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-lg bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 sm:p-7 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] h-[90dvh] max-h-[640px] flex flex-col font-[family-name:var(--font-ui)] z-10 overflow-hidden focus:outline-none"
      >
        <div className="flex justify-between items-start mb-3 pb-2 border-b border-[color:var(--line)] shrink-0">
          <div>
            <h2 id={titleId} className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
              Încasare Cotizație
            </h2>
            <p className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
              Tranzacție securizată • ID: <span translate="no" className="break-all">{transactionId}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Închide"
            onClick={onClose}
            className="p-1 hover:bg-[color:var(--paper)] rounded-[4px] transition-colors text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          className="overflow-y-auto overscroll-contain flex-1 min-h-0 pr-1 -mr-1 scrollbar-thin touch-pan-y space-y-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] p-3.5 flex flex-col items-center font-[family-name:var(--font-ui)]">
            <span className="text-[10px] font-bold text-[color:var(--ink-soft)] mb-1 font-[family-name:var(--font-ui)]">
              Cotizație Acoperită
            </span>
            <span className="text-base sm:text-lg font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
              {targetMonth}
            </span>
            <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] px-4 py-1 shadow-xs flex items-center gap-2">
              <span className="text-xl sm:text-2xl font-semibold text-[color:var(--ok)] font-[family-name:var(--font-display)] tabular-nums">
                {targetAmount}&nbsp;RON
              </span>
            </div>
            <div className="mt-2 flex items-start gap-2 text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
              <AlertTriangle size={13} className="text-[color:var(--warn)] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Conform regulamentului, plățile se fac strict per lună ({targetAmount}&nbsp;RON). Sumele în avans sau parțiale nu sunt
                permise.
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <SignatureCanvas title={`Semnătură Membru: ${memberName}`} onSign={setMemberSig} />
            <SignatureCanvas title="Semnătură Trezorier" onSign={setTreasurerSig} />
          </div>
        </div>

        <div className="pt-3 pb-1 sticky bottom-0 bg-[color:var(--paper-card)] border-t border-[color:var(--line)] shrink-0 z-10">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!memberSig || !treasurerSig || isSubmitting}
            aria-describedby={helperId}
            className="w-full py-3 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 font-[family-name:var(--font-ui)] cursor-pointer shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2"
          >
            {isSubmitting ? (
              <span>Se procesează tranzacția…</span>
            ) : (
              <>
                <CheckCircle size={16} aria-hidden="true" /> Confirmă încasarea ({targetAmount}&nbsp;RON)
              </>
            )}
          </button>
          <p
            id={helperId}
            aria-live="polite"
            className={missingSignatureMessage ? 'mt-2 text-center text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]' : 'sr-only'}
          >
            {missingSignatureMessage}
          </p>
        </div>
      </motion.div>
    </div>
  );
};
