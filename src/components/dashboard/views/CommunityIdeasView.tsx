import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase';
import { subscribeToTable } from '../../../utils/supabaseService';
import { Trash2, Globe } from 'lucide-react';
import { EmptyState } from '../../ui/EmptyState';
import { toast } from '../../ui/Toast';
import { SkeletonCard, Skeleton } from '../../ui/Skeleton';
import { formatRomaniaDate } from '../../../utils/romaniaTime';

interface ProjectPitch {
  id: string;
  title: string;
  submitterName: string;
  description: string;
  submitterEmail: string;
  pdfUrl?: string;
  pdfurl?: string;
  pdf_storage_path?: string;
  createdAt: any;
}

interface CommunityIdeasViewProps {
  isAdmin: boolean;
  currentUserId: string;
}

const isSafePdfUrl = (url: unknown): boolean => {
  if (typeof url !== 'string') return false;
  const u = url.trim().toLowerCase();
  return u.startsWith('data:application/pdf') || u.startsWith('https://') || u.startsWith('http://');
};

export const CommunityIdeasView: React.FC<CommunityIdeasViewProps> = ({ isAdmin }) => {
  const [pitches, setPitches] = useState<ProjectPitch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeToTable<ProjectPitch>('project_pitches', (data) => {
      setPitches(data || []);
      setLoading(false);

      if (isAdmin && data && data.length > 0) {
        const readPitchIds = JSON.parse(localStorage.getItem('readPitchIds') || '[]');
        const newPitchIds = data.map((p: any) => p.id);
        const updatedReadIds = Array.from(new Set([...readPitchIds, ...newPitchIds]));
        localStorage.setItem('readPitchIds', JSON.stringify(updatedReadIds));
        window.dispatchEvent(new Event('pitchesReadUpdated'));
      }
    }, 'createdAt');

    return () => {
      unsubscribe();
    };
  }, [isAdmin]);

  const handleDeletePitch = async (pitch: ProjectPitch) => {
    if (!isAdmin) return;

    try {
      const { error } = await supabase.from('project_pitches').delete().eq('id', pitch.id);
      if (error) throw error;
      toast.success('Pitch-ul a fost șters.');
    } catch (error: any) {
      console.error("Error deleting pitch: ", error);
      toast.error('A apărut o eroare la ștergerea pitch-ului.');
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-8 max-w-7xl mx-auto">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <SkeletonCard count={3} />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Pitch-uri din comunitate</h1>
          <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">Propuneri trimise de parteneri și de oameni din afara clubului</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 font-[family-name:var(--font-ui)]">
        {pitches.length === 0 ? (
          <div className="col-span-full">
            <EmptyState
              icon={Globe}
              title="Niciun pitch primit"
              description="Propunerile și fișierele PDF trimise din exterior apar aici."
            />
          </div>
        ) : (
          pitches.map(pitch => (
            <div key={pitch.id} className="o-paper p-5 sm:p-6 flex flex-col group font-[family-name:var(--font-ui)]">
              {isAdmin && (
                <button
                  onClick={() => handleDeletePitch(pitch)}
                  className="absolute top-3 right-3 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity p-2.5 cursor-pointer"
                  title="Șterge pitch-ul"
                  aria-label="Șterge pitch-ul"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <div className="flex-1">
                                <h3 className="text-base sm:text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-2 pr-6 leading-tight">{pitch.title}</h3>
                {pitch.submitterName && (
                  <p className="text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Propus de {pitch.submitterName}</p>
                )}
                {pitch.submitterEmail && (
                  <p className="text-xs text-[color:var(--ink-soft)] mb-3 font-[family-name:var(--font-ui)] tabular-nums">Contact: {pitch.submitterEmail}</p>
                )}
                {pitch.description && (
                  <p className="text-[color:var(--ink-soft)] text-xs sm:text-sm mb-4 line-clamp-3 font-[family-name:var(--font-ui)] leading-relaxed">{pitch.description}</p>
                )}
              </div>
              
              <div className="mt-4 pt-3 border-t border-[color:var(--line)] flex flex-col gap-2.5">
                <div className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                  {pitch.createdAt ? formatRomaniaDate(pitch.createdAt) : ''}
                </div>
                {(() => {
                  const resolvedPdfUrl = pitch.pdfUrl || pitch.pdfurl || pitch.pdf_storage_path || '';
                  return isSafePdfUrl(resolvedPdfUrl) ? (
                    <a
                      href={resolvedPdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] text-center block"
                    >
                      Deschide PDF-ul
                    </a>
                  ) : (
                    <div className="w-full py-2.5 bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm font-semibold text-center font-[family-name:var(--font-ui)]">
                      Atașament invalid sau lipsă
                    </div>
                  );
                })()}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
