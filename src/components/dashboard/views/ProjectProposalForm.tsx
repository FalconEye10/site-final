import React, { useState } from 'react';
import { supabase } from '../../../supabase';
import { uploadFile } from '../../../utils/supabaseService';
import { FileText, Upload, Send, AlertCircle, CheckCircle2 } from 'lucide-react';

interface ProjectProposalFormProps {
  isAdmin: boolean;
  currentUserId: string;
  currentUsername?: string;
  onClose?: () => void;
}

export const ProjectProposalForm: React.FC<ProjectProposalFormProps> = ({ currentUserId, currentUsername, onClose }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [recommendedCommittee, setRecommendedCommittee] = useState('Servicii Comunitare & Proiecte');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [includeUsername, setIncludeUsername] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const MAX_FILE_SIZE = 500 * 1024; // 500KB

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError('Fișierul depășește limita de 500KB. Te rog alege un fișier mai mic.');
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
    if (!title.trim() || !description.trim()) {
      setError('Titlul și descrierea sunt obligatorii.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const proposalId = `proposal_${Date.now()}`;
      let pdfUrl = '';

      if (pdfFile) {
        const safeName = pdfFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `proposals/${proposalId}_${safeName}`;
        const uploadRes = await uploadFile('documents', filePath, pdfFile);
        if (uploadRes.error) {
          console.warn('Eroare la încărcarea PDF-ului propunerii în storage:', uploadRes.error);
        }
        pdfUrl = uploadRes.publicUrl || '';
      }

      const isAnonymous = !includeUsername;

      const { error: insertErr } = await supabase.from('project_proposals').upsert({
        id: proposalId,
        title: title.trim(),
        description: description.trim(),
        budget: budget.trim() || null,
        committee: recommendedCommittee,
        pdfUrl,
        isAnonymous,
        authorId: isAnonymous ? null : currentUserId,
        authorName: isAnonymous ? 'Anonim' : (currentUsername || 'Membru'),
        status: 'pending',
        createdAt: new Date().toISOString()
      });

      if (insertErr) throw insertErr;

      setSubmitted(true);
    } catch (err) {
      console.error('Error submitting proposal:', err);
      setError('A apărut o eroare la trimiterea propunerii. Încearcă din nou.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto font-[family-name:var(--font-ui)]">
        <div className="bg-[color:var(--paper-card)] rounded-[6px] shadow-xs border border-[color:var(--line)] p-8 text-center">
          <CheckCircle2 className="w-6 h-6 text-[color:var(--ok)] mx-auto mb-4" />
          <h2 className="text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-2">Propunerea a fost înregistrată</h2>
          <p className="text-xs text-[color:var(--ink-soft)] mb-6 font-[family-name:var(--font-ui)]">
            Board-ul îți analizează propunerea. Primești o notificare când se schimbă statusul.
          </p>
          <button
            onClick={() => {
              setSubmitted(false);
              setTitle('');
              setDescription('');
              setBudget('');
              setPdfFile(null);
              setIncludeUsername(false);
              if (onClose) onClose();
            }}
            className="px-6 py-2.5 btn-civic-primary text-xs font-[family-name:var(--font-ui)]"
          >
            Trimite altă propunere
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto font-[family-name:var(--font-ui)]">
      <div className="bg-[color:var(--paper-card)] rounded-[4px] shadow-xs border border-[color:var(--line)] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[color:var(--line)] bg-[color:var(--paper)]">
          <div className="flex items-center gap-3.5">
            <FileText className="w-5 h-5 text-[color:var(--ink)]" />
            <div>
              <h2 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Propunere Proiect Nou</h2>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Formular oficial de înaintare inițiative comunitare</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 font-[family-name:var(--font-ui)]">
          {error && (
            <div className="flex items-center gap-2 p-3.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm text-[color:var(--bad)] font-[family-name:var(--font-ui)]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Titlul Proiectului *</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ex: Amenajare spațiu de recreere comunitar"
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Descrierea Proiectului *</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Descrie în detaliu scopul, obiectivele și planul de implementare..."
              rows={4}
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] resize-none font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Comitet Recomandat</label>
            <select
              value={recommendedCommittee}
              onChange={e => setRecommendedCommittee(e.target.value)}
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] cursor-pointer"
            >
              <option value="Servicii Comunitare & Proiecte">Servicii comunitare și proiecte</option>
              <option value="Imagine Publică & PR">Imagine publică și PR</option>
              <option value="Finanțe & Fundraising">Finanțe și fundraising</option>
              <option value="Leadership & Dezvoltare">Leadership și dezvoltare</option>
              <option value="Organizare & Logistică">Organizare și logistică</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Buget Estimat (opțional)</label>
            <input
              type="text"
              value={budget}
              onChange={e => setBudget(e.target.value)}
              placeholder="Ex: 500 Lei sau Fără buget necesar"
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Atașament PDF (opțional, max 500KB)</label>
            <div className="relative">
              <label className="flex items-center gap-3.5 cursor-pointer w-full p-4 border border-dashed border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[color:var(--ink-soft)] rounded-[4px] transition-colors bg-[color:var(--paper)]">
                <Upload className="w-4 h-4 text-[color:var(--ink-soft)]" />
                <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                  {pdfFile ? pdfFile.name : 'Click pentru a încărca document PDF'}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {pdfFile && (
                <button
                  type="button"
                  onClick={() => setPdfFile(null)}
                  className="absolute top-2.5 right-2.5 text-xs text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] transition-colors p-1.5 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="bg-[color:var(--paper)] p-4 rounded-[4px] border border-[color:var(--line)] space-y-2">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeUsername}
                onChange={(e) => setIncludeUsername(e.target.checked)}
                className="mt-1 rounded-[1px] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] text-[color:var(--rotary-blue)] focus:ring-0 cursor-pointer"
              />
              <div className="text-xs sm:text-sm font-[family-name:var(--font-ui)]">
                <span className="font-bold text-[color:var(--ink)] block">Semnează propunerea cu numele meu</span>
                <span className="text-[color:var(--ink-soft)] text-xs block mt-1 leading-relaxed">
                  Dacă bifezi, conducerea va vedea autorul propunerii (<strong>{currentUsername || 'tu'}</strong>) pentru coordonare și implementare.
                </span>
              </div>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !title.trim() || !description.trim()}
            className="flex items-center justify-center gap-2 w-full py-3 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-[1px] animate-spin" />
                Se trimite...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                {includeUsername ? 'Trimite Semnat' : 'Trimite Anonim'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
