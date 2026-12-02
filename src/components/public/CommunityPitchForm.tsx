import React, { useState, useRef, useId } from 'react';
import { supabase } from '../../supabase';
import { uploadFile } from '../../utils/supabaseService';
import { Upload, AlertCircle, Loader2 } from 'lucide-react';

// Chenarul câmpurilor: 55% cerneală peste hârtie. Rămâne ≥ 3:1 față de foaie în modul luminos și în cel întunecat.
const FIELD_VARS = {
  '--field-border': 'color-mix(in srgb, var(--ink) 68%, var(--paper-card))',
} as React.CSSProperties;

// `!outline-none`: landing.css pune un contur pe `#main button:focus-visible`; inelul de mai jos e singurul indicator.
const FOCUS_RING =
  'focus-visible:!outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--paper-card)]';

const FIELD_LABEL = 'mb-1.5 block text-sm font-semibold text-[color:var(--ink)]';

const FIELD_INPUT = `block w-full min-h-[48px] rounded-[4px] border border-[color:var(--field-border)] bg-[color:var(--paper)] px-3.5 py-3 text-base text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] transition-colors motion-reduce:transition-none focus:border-[color:var(--rotary-blue)] ${FOCUS_RING}`;

// Fontul de titlu merge inline: regula `.pitch-form-container *` din styles.css are aceeași specificitate
// ca o clasă utilitară și ar suprascrie-o.
const DISPLAY_FONT = { fontFamily: 'var(--font-display)' } as React.CSSProperties;

const SHEET =
  'pitch-form-container o-paper !border-[color:color-mix(in_srgb,var(--ink)_32%,transparent)] !shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent),0_18px_36px_-14px_rgba(16,29,52,0.5)] mx-auto w-full max-w-3xl px-6 pb-8 pt-12 font-[family-name:var(--font-ui)] text-[color:var(--ink)] sm:px-10 sm:pb-10';

export const CommunityPitchForm: React.FC = () => {
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const nameId = `${uid}-name`;
  const contactId = `${uid}-contact`;
  const titleId = `${uid}-title`;
  const descriptionId = `${uid}-description`;
  const fileId = `${uid}-file`;
  const fileHintId = `${uid}-file-hint`;

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  const COOLDOWN_MS = 5 * 60 * 1000; // 5 minute între trimiteri (anti-spam)
  const COOLDOWN_KEY = 'pitch_last_submit';

  // Validare email sau telefon românesc
  const isValidContact = (val: string): boolean => {
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const phoneRe = /^(\+?4?0|0)7\d{8}$/;
    const cleaned = val.replace(/[\s-]/g, '');
    return emailRe.test(val.trim()) || phoneRe.test(cleaned);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError('Fișierul depășește limita de 5 MB.');
      setPdfFile(null);
      return;
    }

    if (file.type !== 'application/pdf') {
      setError('Te rog încarcă doar fișiere PDF.');
      setPdfFile(null);
      return;
    }

    setError('');
    setPdfFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !name.trim() || !description.trim() || !contact.trim()) {
      setError('Toate câmpurile (Titlu, Nume, Descriere, Contact) sunt obligatorii.');
      return;
    }
    if (!isValidContact(contact)) {
      setError('Te rog introdu o adresă de email validă sau un număr de telefon românesc (07xx...).');
      return;
    }
    if (!pdfFile) {
      setError('Te rog atașează propunerea în format PDF.');
      return;
    }

    // Anti-spam: verifică cooldown
    // Dacă storage-ul nu este disponibil, tratăm cazul ca fiind fără cooldown.
    let lastSubmit = 0;
    try {
      lastSubmit = Number(localStorage.getItem(COOLDOWN_KEY) || '0');
    } catch {
      lastSubmit = 0;
    }
    const elapsed = Date.now() - lastSubmit;
    if (elapsed < COOLDOWN_MS) {
      const remainMin = Math.ceil((COOLDOWN_MS - elapsed) / 60000);
      setError(`Te rog așteaptă încă ${remainMin} minut${remainMin === 1 ? '' : 'e'} înainte de a trimite o nouă propunere.`);
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const pitchId = `pitch_${Date.now()}`;
      let pdfUrl = '';

      if (pdfFile) {
        const safeName = pdfFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `pitches/${pitchId}_${safeName}`;
        const uploadRes = await uploadFile('documents', filePath, pdfFile);
        if (uploadRes.error || !uploadRes.publicUrl) {
          throw new Error(uploadRes.error || 'Nu am putut încărca fișierul PDF în stocare.');
        }
        pdfUrl = uploadRes.publicUrl;
      }

      const createdIso = new Date().toISOString();
      const basePayload = {
        id: pitchId,
        title: title.trim(),
        submitterName: name.trim(),
        description: description.trim(),
        submitterEmail: contact.trim(),
        pdfurl: pdfUrl,
        pdf_storage_path: pdfUrl,
        createdAt: createdIso
      };

      let { error: insertErr } = await supabase.from('project_pitches').insert({
        ...basePayload,
        pdfUrl,
      });

      if (insertErr && (insertErr.code === 'PGRST204' || String(insertErr.message || '').includes('pdfUrl'))) {
        const retryRes = await supabase.from('project_pitches').insert(basePayload);
        insertErr = retryRes.error;
      }

      if (insertErr) throw insertErr;

      // Setăm timestamp cooldown anti-spam
      try {
        localStorage.setItem(COOLDOWN_KEY, Date.now().toString());
      } catch {
        // storage indisponibil, ignorăm
      }
      setSubmitted(true);
    } catch (err) {
      console.error('Error submitting community pitch:', err);
      setError('A apărut o eroare la trimiterea propunerii. Încearcă din nou.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div role="status" className={`${SHEET} text-center`} style={FIELD_VARS}>
        <span className="o-staple" aria-hidden="true" />
        <span className="o-stamp o-stamp--ok" style={{ fontSize: '1.25rem' }}>
          Primit
        </span>
        <h2 style={DISPLAY_FONT} className="mt-6 text-[1.75rem] font-semibold leading-[1.15] text-[color:var(--ink)]">
          Propunerea a fost trimisă
        </h2>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[color:var(--ink-soft)]">
          Echipa Interact Camena citește propunerea ta și te contactează.
        </p>
        <button
          type="button"
          onClick={() => {
            setSubmitted(false);
            setTitle('');
            setName('');
            setDescription('');
            setContact('');
            setPdfFile(null);
          }}
          className={`mt-8 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[4px] border border-[color:var(--field-border)] bg-transparent px-5 text-sm font-semibold text-[color:var(--ink)] transition-colors hover:bg-[color:var(--paper)] motion-reduce:transition-none ${FOCUS_RING}`}
        >
          Trimite altă idee
        </button>
      </div>
    );
  }

  return (
    <div className={SHEET} style={FIELD_VARS}>
      <span className="o-staple" aria-hidden="true" />

      <header>
        <h2 style={DISPLAY_FONT} className="text-[1.75rem] font-semibold leading-[1.1] text-[color:var(--ink)] sm:text-[2.5rem]">
          Propune o idee comunității
        </h2>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-[color:var(--ink-soft)]">
          Suntem deschiși la parteneriate și la proiecte noi pentru oraș. Descrie ideea și atașează propunerea în PDF.
        </p>
        <p className="mt-2 text-sm text-[color:var(--ink-soft)]">Toate câmpurile sunt obligatorii.</p>
      </header>

      <form onSubmit={handleSubmit} className="mt-8">
        {/* Ideea: partea principală a formularului */}
        <div className="space-y-4">
          {/* Titlu idee */}
          <div>
            <label htmlFor={titleId} className={FIELD_LABEL}>Titlul ideii</label>
            <input
              id={titleId}
              name="title"
              autoComplete="off"
              maxLength={200}
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ex: Campanie de împădurire"
              className={FIELD_INPUT}
            />
          </div>

          {/* Descriere */}
          <div>
            <label htmlFor={descriptionId} className={FIELD_LABEL}>Descrierea ideii</label>
            <textarea
              id={descriptionId}
              name="description"
              autoComplete="off"
              maxLength={5000}
              required
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ce vrei să faci, de ce și cu ce te putem ajuta?"
              rows={4}
              className={`${FIELD_INPUT} resize-y`}
            />
          </div>

          {/* PDF Upload */}
          <div>
            <label htmlFor={fileId} className={FIELD_LABEL}>Propunerea în PDF</label>
            <label className="flex min-h-[96px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-[4px] border border-dashed border-[color:var(--field-border)] bg-[color:var(--paper)] px-4 py-5 text-center transition-colors hover:border-[color:var(--rotary-blue)] motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--rotary-blue)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[color:var(--paper-card)]">
              <Upload className="h-5 w-5 text-[color:var(--ink-soft)]" aria-hidden="true" />
              <span className="max-w-full break-words text-base font-medium text-[color:var(--ink)]">
                {pdfFile ? pdfFile.name : 'Alege fișierul PDF'}
              </span>
              <input
                id={fileId}
                name="pdf"
                aria-describedby={fileHintId}
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
                className="sr-only"
                required
              />
            </label>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p id={fileHintId} className="text-sm text-[color:var(--ink-soft)]">Doar PDF, maximum 5&nbsp;MB.</p>
              {pdfFile && (
                <button
                  type="button"
                  aria-label="Șterge fișierul PDF"
                  onClick={() => {
                    setPdfFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className={`min-h-[40px] shrink-0 cursor-pointer rounded-[4px] border border-[color:var(--field-border)] px-3.5 text-sm font-semibold text-[color:var(--ink)] transition-colors hover:bg-[color:var(--paper)] motion-reduce:transition-none ${FOCUS_RING}`}
                >
                  Șterge
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Datele de contact: separate de idee prin spațiu și o linie fină */}
        <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[color:var(--line)] pt-6 md:grid-cols-2">
          {/* Nume / Organizatie */}
          <div>
            <label htmlFor={nameId} className={FIELD_LABEL}>Nume sau organizație</label>
            <input
              id={nameId}
              name="name"
              autoComplete="name"
              maxLength={120}
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ex: Ion Popescu sau numele școlii"
              className={FIELD_INPUT}
            />
          </div>

          {/* Contact (Email/Tel) */}
          <div>
            <label htmlFor={contactId} className={FIELD_LABEL}>Email sau telefon</label>
            <input
              id={contactId}
              name="contact"
              maxLength={200}
              spellCheck={false}
              type="text"
              required
              value={contact}
              onChange={e => setContact(e.target.value)}
              placeholder="Ex: nume@email.ro sau 07xx…"
              className={FIELD_INPUT}
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-6 flex items-start gap-2 text-sm font-semibold text-[color:var(--bad)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting || !title.trim() || !name.trim() || !description.trim() || !contact.trim() || !pdfFile}
          className={`mt-6 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[color:var(--rotary-blue)] px-5 text-base font-semibold text-[color:var(--paper)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--rotary-blue)_85%,var(--ink))] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
        >
          {isSubmitting ? (
            <>
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              Se trimite…
            </>
          ) : (
            'Trimite propunerea'
          )}
        </button>
      </form>
    </div>
  );
};
