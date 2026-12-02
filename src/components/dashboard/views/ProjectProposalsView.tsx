import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase';
import { FileText, ExternalLink, Users, HandMetal, Sparkles, Trash2, Check, X, Plus } from 'lucide-react';
import { ProjectProposalForm } from './ProjectProposalForm';
import { toast } from '../../ui/Toast';
import { EmptyState } from '../../ui/EmptyState';
import { SkeletonCard, Skeleton } from '../../ui/Skeleton';
import { formatRomaniaDate } from '../../../utils/romaniaTime';
import { safeHref } from '../../../utils/safeUrl';

interface VolunteerInterest {
  id: string;
  name: string;
  date: string;
}

interface ProjectProposal {
  id: string;
  title: string;
  description: string;
  budget?: string | null;
  committee?: string | null;
  pdfUrl?: string;
  isAnonymous?: boolean;
  authorId: string | null;
  authorName: string;
  status: 'pending' | 'approved' | 'rejected';
  interestedVolunteers?: VolunteerInterest[];
  createdAt: any;
}

interface ProjectProposalsViewProps {
  isAdmin: boolean;
  currentUserId: string;
  currentUsername?: string;
}

export const ProjectProposalsView: React.FC<ProjectProposalsViewProps> = ({ isAdmin, currentUserId, currentUsername }) => {
  const [proposals, setProposals] = useState<ProjectProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'toate' | 'semnate' | 'anonime'>('toate');
  const [memberViewTab, setMemberViewTab] = useState<'proiecte' | 'formular'>('proiecte');

  const fetchProposals = async () => {
    try {
      const { data, error } = await supabase
        .from('project_proposals')
        .select('*')
        .order('createdAt', { ascending: false });
      if (error) throw error;
      setProposals(data || []);
    } catch (err) {
      console.error("Error fetching proposals:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProposals();

    const channel = supabase
      .channel('project_proposals_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_proposals' }, () => {
        fetchProposals();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleToggleInterest = async (proposal: ProjectProposal) => {
    if (!currentUserId) return;
    const currentList: VolunteerInterest[] = proposal.interestedVolunteers || [];
    const isAlreadyInterested = currentList.some(v => v.id === currentUserId);

    let updatedList: VolunteerInterest[];
    if (isAlreadyInterested) {
      updatedList = currentList.filter(v => v.id !== currentUserId);
      toast.info('Ai anulat disponibilitatea pentru acest proiect.');
    } else {
      updatedList = [
        ...currentList,
        {
          id: currentUserId,
          name: currentUsername || 'Voluntar',
          date: new Date().toISOString()
        }
      ];
      toast.success('Disponibilitatea ta a ajuns la coordonatori.');
    }

    // Optimistic UI update
    setProposals(prev => prev.map(p => p.id === proposal.id ? { ...p, interestedVolunteers: updatedList } : p));

    try {
      const { error } = await supabase
        .from('project_proposals')
        .update({ interestedVolunteers: updatedList })
        .eq('id', proposal.id);
      if (error) throw error;
    } catch (err) {
      console.error('Error updating volunteer interest:', err);
      toast.error('A apărut o eroare la salvare.');
      fetchProposals();
    }
  };

  const handleUpdateStatus = async (proposalId: string, newStatus: 'pending' | 'approved' | 'rejected') => {
    if (!isAdmin) return;
    try {
      const { error } = await supabase
        .from('project_proposals')
        .update({ status: newStatus })
        .eq('id', proposalId);
      if (error) throw error;
      toast.success(`Statusul propunerii a fost actualizat: ${newStatus === 'approved' ? 'Aprobat' : newStatus === 'rejected' ? 'Respins' : 'În analiză'}`);
      setProposals(prev => prev.map(p => p.id === proposalId ? { ...p, status: newStatus } : p));
    } catch (err: any) {
      console.error('Error updating proposal status:', err);
      toast.error('Eroare la actualizarea statusului propunerii.');
    }
  };

  const handleDeleteProposal = async (proposalId: string) => {
    if (!isAdmin) return;
    try {
      const { error } = await supabase
        .from('project_proposals')
        .delete()
        .eq('id', proposalId);
      if (error) throw error;
      toast.success('Propunerea a fost ștearsă.');
      setProposals(prev => prev.filter(p => p.id !== proposalId));
    } catch (err: any) {
      console.error('Error deleting proposal:', err);
      toast.error('Eroare la ștergerea propunerii.');
    }
  };

  const signedProposals = proposals.filter(p => !p.isAnonymous);
  const anonymousProposals = proposals.filter(p => p.isAnonymous);

  const visibleProposals = activeCategory === 'toate'
    ? proposals
    : activeCategory === 'semnate'
      ? signedProposals
      : anonymousProposals;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <span className="o-stamp o-stamp--ok text-[0.7rem]">Aprobat</span>;
      case 'rejected':
        return <span className="o-stamp o-stamp--bad text-[0.7rem]">Respins</span>;
      default:
        return <span className="o-stamp o-stamp--gold text-[0.7rem]">În analiză</span>;
    }
  };

  if (loading) {
    return (
      <div className="p-3 md:p-6 space-y-6 max-w-7xl mx-auto font-[family-name:var(--font-ui)]">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <SkeletonCard count={3} />
      </div>
    );
  }

  return (
    <div className="p-3 md:p-6 space-y-6 max-w-7xl mx-auto font-[family-name:var(--font-ui)]">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] tracking-tight">
            Proiecte
          </h1>
          <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mt-1">
            Propune un proiect sau spune-ți interesul pentru cele existente.
          </p>
        </div>

        {/* Action button / Toggle for Members */}
        <div className="flex items-center gap-2">
          {!isAdmin && (
            <div className="flex bg-[color:var(--paper)] p-1 rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
              <button
                onClick={() => setMemberViewTab('proiecte')}
                className={`px-4 py-2 rounded-[4px] text-xs sm:text-sm font-bold transition-colors font-[family-name:var(--font-ui)] cursor-pointer ${
                  memberViewTab === 'proiecte'
                    ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs'
                    : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Proiecte ({proposals.length})
              </button>
              <button
                onClick={() => setMemberViewTab('formular')}
                className={`px-4 py-2 rounded-[4px] text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer ${
                  memberViewTab === 'formular'
                    ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs'
                    : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                <Sparkles size={14} />
                <span>Propune un proiect</span>
              </button>
            </div>
          )}

          {isAdmin && (
            <div className="flex bg-[color:var(--paper)] p-0.5 rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
              <button
                onClick={() => setActiveCategory('toate')}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors font-[family-name:var(--font-ui)] cursor-pointer ${
                  activeCategory === 'toate' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Toate ({proposals.length})
              </button>
              <button
                onClick={() => setActiveCategory('semnate')}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors font-[family-name:var(--font-ui)] cursor-pointer ${
                  activeCategory === 'semnate' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Semnate ({signedProposals.length})
              </button>
              <button
                onClick={() => setActiveCategory('anonime')}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors font-[family-name:var(--font-ui)] cursor-pointer ${
                  activeCategory === 'anonime' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Anonime ({anonymousProposals.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Member Form Tab */}
      {!isAdmin && memberViewTab === 'formular' ? (
        <div className="max-w-2xl mx-auto pt-2">
          <ProjectProposalForm
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            currentUsername={currentUsername}
            onClose={() => {
              setMemberViewTab('proiecte');
              fetchProposals();
            }}
          />
        </div>
      ) : (
        /* Proposals Grid */
        visibleProposals.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Nicio propunere aici"
            description="Propune primul proiect pentru comunitate."
            actionLabel={!isAdmin ? "Propune un proiect" : undefined}
            onAction={!isAdmin ? () => setMemberViewTab('formular') : undefined}
            actionIcon={Plus}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleProposals.map(proposal => {
              const isInterested = (proposal.interestedVolunteers || []).some(v => v.id === currentUserId);
              const volunteersCount = (proposal.interestedVolunteers || []).length;

              return (
                <div
                  key={proposal.id}
                  className="o-paper p-5 sm:p-6 flex flex-col"
                >
                  {/* Status stamp + admin delete */}
                  <div className="flex items-start justify-between mb-3 gap-2">
                    <div className="min-w-0">
                      {proposal.committee && (
                        <p className="text-xs font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                          {proposal.committee}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {getStatusBadge(proposal.status)}
                      {isAdmin && (
                        <button
                          onClick={() => handleDeleteProposal(proposal.id)}
                          className="p-2.5 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] rounded-[4px] transition-colors cursor-pointer"
                          title="Șterge propunerea"
                          aria-label="Șterge propunerea"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-lg sm:text-xl font-semibold text-[color:var(--ink)] mb-1 leading-snug font-[family-name:var(--font-display)]">
                    {proposal.title}
                  </h3>

                  <p className={`text-xs sm:text-sm mb-2.5 font-semibold ${proposal.isAnonymous ? 'text-[color:var(--ink-soft)]' : 'text-[color:var(--rotary-blue)]'}`}>
                    {proposal.isAnonymous ? 'Propunere anonimă' : `Propus de ${proposal.authorName}`}
                  </p>

                  <p className="text-sm text-[color:var(--ink-soft)] mb-3.5 line-clamp-3 flex-1 font-[family-name:var(--font-ui)] leading-relaxed">
                    {proposal.description}
                  </p>

                  {proposal.budget && (
                    <p className="text-sm text-[color:var(--ink)] mb-3 font-[family-name:var(--font-ui)] tabular-nums">
                      Buget estimat: <strong>{proposal.budget}</strong>
                    </p>
                  )}

                  {/* Volunteer interest */}
                  <div className="py-3 border-t border-[color:var(--line)] mb-3 flex items-center justify-between gap-2 font-[family-name:var(--font-ui)]">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[color:var(--ink-soft)] font-semibold font-[family-name:var(--font-ui)]">
                      <Users size={16} className="shrink-0" />
                      <span>{volunteersCount} {volunteersCount === 1 ? 'voluntar interesat' : 'voluntari interesați'}</span>
                    </div>

                    <button
                      onClick={() => handleToggleInterest(proposal)}
                      aria-pressed={isInterested}
                      className={`px-3 py-2 min-h-[40px] rounded-[4px] text-xs font-bold transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer ${
                        isInterested
                          ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                          : 'bg-[color:var(--paper-card)] hover:bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--rotary-blue)]'
                      }`}
                    >
                      <HandMetal size={14} />
                      <span>{isInterested ? 'Ești disponibil' : 'Mă implic'}</span>
                    </button>
                  </div>

                  {/* Admin Status Controls */}
                  {isAdmin && proposal.status === 'pending' && (
                    <div className="flex items-center gap-2 mb-3 pt-2 border-t border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                      <button
                        onClick={() => handleUpdateStatus(proposal.id, 'approved')}
                        className="flex-1 py-1.5 bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--ok)] border border-[color:var(--line)] rounded-[4px] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Check size={14} /> Aprobă
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(proposal.id, 'rejected')}
                        className="flex-1 py-1.5 bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--bad)] border border-[color:var(--line)] rounded-[4px] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <X size={14} /> Respinge
                      </button>
                    </div>
                  )}

                  {/* Footer */}
                  <div className="mt-auto pt-3 border-t border-[color:var(--line)] flex items-center justify-between text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                    <span className="font-[family-name:var(--font-ui)] tabular-nums">
                      {proposal.createdAt ? formatRomaniaDate(proposal.createdAt, { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                    </span>
                    {proposal.pdfUrl && (
                      <a
                        href={safeHref(proposal.pdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[color:var(--rotary-blue)] hover:underline font-[family-name:var(--font-ui)]"
                      >
                        Plan PDF <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
