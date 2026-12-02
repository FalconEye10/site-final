import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase';
import { MessageSquarePlus, ShieldCheck, Send, EyeOff, Sparkles, Filter } from 'lucide-react';
import { toast } from '../../ui/Toast';
import { EmptyState } from '../../ui/EmptyState';
import { SkeletonList } from '../../ui/Skeleton';
import { formatRomaniaDate } from '../../../utils/romaniaTime';

interface SuggestionItem {
  id: string;
  topic: string;
  message: string;
  isAnonymous: boolean;
  authorId?: string;
  authorName?: string;
  submitterUsername?: string;
  status: 'nou' | 'discutat' | 'implementat';
  createdAt: string;
}

interface SuggestionsViewProps {
  currentUserId: string;
  currentUsername: string;
  isAdmin: boolean;
  members: any[];
}

const TOPIC_TYPES = [
  'Idee de Proiect / Acțiune',
  'Propunere pentru Ședința de Board',
  'Îmbunătățire Atmosferă & Coeziune',
  'Logistică & Organizare',
  'Altele / Feedback Liber'
];

export const SuggestionsView: React.FC<SuggestionsViewProps> = ({
  currentUserId,
  currentUsername,
  isAdmin,
  members
}) => {
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Form states
  const [topic, setTopic] = useState(TOPIC_TYPES[0]);
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'nou' | 'discutat' | 'implementat'>('all');

  const fetchSuggestions = async () => {
    try {
      const { data, error } = await supabase
        .from('suggestions')
        .select('*')
        .order('createdAt', { ascending: false });
      if (error) throw error;
      setSuggestions(data || []);
    } catch (err) {
      console.error('Error fetching suggestions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuggestions();

    const channel = supabase
      .channel('suggestions_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suggestions' }, () => {
        fetchSuggestions();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error('Scrie mesajul tău de sugestie.');
      return;
    }

    setSubmitting(true);
    try {
      const sender = members.find(m => m.id === currentUserId || m.username === currentUsername);
      const submitterName = sender?.name || sender?.nickname || currentUsername;
      const submitterUsername = sender?.username || currentUsername;

      const newSuggestion = {
        id: `SUGG-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        topic,
        message: message.trim(),
        isAnonymous,
        authorId: currentUserId || sender?.id || null,
        authorName: submitterName,
        submitterUsername: submitterUsername,
        status: 'nou',
        createdAt: new Date().toISOString()
      };

      const { error } = await supabase.from('suggestions').insert([newSuggestion]);
      if (error) throw error;

      if (!isAnonymous) {
        toast.success('Propunerea ta a fost trimisă.');
      } else {
        toast.success('Sugestia anonimă a fost trimisă.');
      }

      setMessage('');
    } catch (err: any) {
      toast.error('Eroare la trimiterea sugestiei: ' + (err.message || 'Necunoscută'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: 'nou' | 'discutat' | 'implementat') => {
    if (!isAdmin) return;
    try {
      const { error } = await supabase
        .from('suggestions')
        .update({ status: newStatus })
        .eq('id', id);
      if (error) throw error;
      toast.success(`Status actualizat la "${newStatus}"`);
    } catch (err: any) {
      toast.error('Eroare la actualizarea statusului: ' + err.message);
    }
  };

  const filteredSuggestions = suggestions.filter(s => {
    if (activeFilter === 'all') return true;
    return s.status === activeFilter;
  });

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* Header */}
      <div className="rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-6 md:p-8 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl md:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] tracking-tight">Caseta de sugestii</h1>
          </div>
          <p className="text-xs sm:text-sm font-medium text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mt-1">
            Feedback și propuneri pentru Board și pentru ședințele generale. Poți scrie anonim.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[color:var(--paper)] px-3.5 py-1.5 rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
          <ShieldCheck size={16} className="text-[color:var(--ok)]" />
          <span>Confidențialitate Protejată</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Form Column */}
        <div className="lg:col-span-1 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[color:var(--line)]">
            <Sparkles className="text-[color:var(--rotary-blue)]" size={18} />
            <h2 className="text-lg sm:text-xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)]">Trimite o Propunere</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">
                Subiect / Categorie
              </label>
              <select
                value={topic}
                onChange={e => setTopic(e.target.value)}
                className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] cursor-pointer"
              >
                {TOPIC_TYPES.map((t, idx) => (
                  <option key={idx} value={t} className="">{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">
                Mesajul Tău
              </label>
              <textarea
                rows={5}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Descrie ideea sau întrebarea pe care dorești să o adresezi board-ului..."
                required
                className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] resize-none"
              />
            </div>

            {/* Anonymous Toggle & Reward Notice */}
            <div className="space-y-2.5">
              <div className="p-3.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <EyeOff size={16} className={isAnonymous ? "text-[color:var(--rotary-blue)]" : "text-[color:var(--ink-soft)]"} />
                  <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                    {isAnonymous ? "Trimitere Anonimă" : "Trimitere Publică (cu Nume)"}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={e => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 rounded-[4px] text-[color:var(--rotary-blue)] focus:ring-[color:var(--rotary-blue)] cursor-pointer"
                />
              </div>

              {/* Public Suggestion Notice Banner */}
              <div className={`p-3 rounded-[4px] border text-xs leading-relaxed transition-all font-[family-name:var(--font-ui)] ${
                !isAnonymous
                  ? 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--warn)] font-semibold'
                  : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ink-soft)]'
              }`}>
                {!isAnonymous ? (
                  <span>Propunerea este semnată public cu numele tău și vizibilă echipei.</span>
                ) : (
                  <span>Propunerea este trimisă complet anonim către conducerea clubului.</span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-civic-primary py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs font-[family-name:var(--font-ui)] cursor-pointer"
            >
              <Send size={14} /> {submitting ? 'Se trimite...' : 'Trimite Propunerea'}
            </button>
          </form>
        </div>

        {/* Suggestions List Column */}
        <div className="lg:col-span-2 space-y-4">
          {/* Status Tabs */}
          <div className="rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-2.5 sm:p-3 shadow-xs flex flex-wrap gap-1.5 items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Filter size={14} className="text-[color:var(--ink-soft)] ml-1" />
              {(['all', 'nou', 'discutat', 'implementat'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveFilter(tab)}
                  className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors font-[family-name:var(--font-ui)] cursor-pointer ${
                    activeFilter === tab
                      ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                      : 'bg-[color:var(--paper)] text-[color:var(--ink)] hover:bg-[color:var(--line)]'
                  }`}
                >
                  {tab === 'all' ? 'Toate' : tab}
                </button>
              ))}
            </div>
            <span className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] mr-2 font-[family-name:var(--font-ui)] tabular-nums">
              {filteredSuggestions.length} {filteredSuggestions.length === 1 ? 'sugestie' : 'sugestii'}
            </span>
          </div>

          {loading ? (
            <SkeletonList count={3} />
          ) : filteredSuggestions.length === 0 ? (
            <EmptyState
              icon={MessageSquarePlus}
              title="Nicio sugestie în această categorie"
              description="Ai o idee de îmbunătățire sau o opinie constructivă? Trimite-o anonim sau asumat din panoul alăturat!"
            />
          ) : (
            <div className="space-y-3.5">
              {filteredSuggestions.map(item => {
                const dateStr = formatRomaniaDate(item.createdAt, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                });

                return (
                  <div
                    key={item.id}
                    className="rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-5 sm:p-6 shadow-xs space-y-3 font-[family-name:var(--font-ui)]"
                  >
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                          <span className="text-xs font-bold text-[color:var(--rotary-blue)] bg-[color:var(--paper)] border border-[color:var(--line)] px-3 py-1 rounded-[4px] font-[family-name:var(--font-ui)]">
                            {item.topic}
                          </span>

                          {/* Admin Submitter Status Badge */}
                          {isAdmin ? (
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-[4px] border font-[family-name:var(--font-ui)] ${
                              item.isAnonymous
                                ? 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--warn)]'
                                : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ok)]'
                            }`}>
                              {item.isAnonymous ? 'Trimisă anonim (vizibil doar pentru audit)' : 'Trimisă cu nume'}
                            </span>
                          ) : item.isAnonymous ? (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                              Anonim
                            </span>
                          ) : (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">
                              Public
                            </span>
                          )}
                        </div>

                        <div className="text-xs sm:text-sm font-semibold text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">
                          Postat pe <span className="font-[family-name:var(--font-ui)] tabular-nums">{dateStr}</span> • {
                            isAdmin
                              ? `Autor real: ${item.authorName || 'Necunoscut'} (@${item.submitterUsername || 'user'})`
                              : item.isAnonymous
                              ? 'Membru anonim'
                              : `${item.authorName}`
                          }
                        </div>
                      </div>

                      {/* Status badge */}
                      <span className={`px-3 py-1 rounded-[4px] text-xs font-bold border font-[family-name:var(--font-ui)] ${
                        item.status === 'implementat'
                          ? 'bg-[color:var(--paper)] text-[color:var(--ok)] border-[color:var(--line)]'
                          : item.status === 'discutat'
                          ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border-[color:var(--line)]'
                          : 'bg-[color:var(--paper)] text-[color:var(--warn)] border-[color:var(--line)]'
                      }`}>
                        {item.status === 'implementat' ? 'Implementat' : item.status === 'discutat' ? 'Discutat' : 'În așteptare'}
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-semibold text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)]">
                      {item.message}
                    </p>

                    {/* Admin Status Controls */}
                    {isAdmin && (
                      <div className="pt-3 border-t border-[color:var(--line)] flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] text-xs">Actualizează Stare:</span>
                        <div className="flex items-center gap-2 font-[family-name:var(--font-ui)]">
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'nou')}
                            className={`px-3 py-1 rounded-[4px] border font-bold text-xs font-[family-name:var(--font-ui)] cursor-pointer ${
                              item.status === 'nou' 
                                ? 'bg-[color:var(--paper)] border-[color:var(--warn)] text-[color:var(--warn)]' 
                                : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ink-soft)]'
                            }`}
                          >
                            Nou
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'discutat')}
                            className={`px-3 py-1 rounded-[4px] border font-bold text-xs font-[family-name:var(--font-ui)] cursor-pointer ${
                              item.status === 'discutat' 
                                ? 'bg-[color:var(--paper)] border-[color:var(--rotary-blue)] text-[color:var(--rotary-blue)]' 
                                : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ink-soft)]'
                            }`}
                          >
                            Discutat
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'implementat')}
                            className={`px-3 py-1 rounded-[4px] border font-bold text-xs font-[family-name:var(--font-ui)] cursor-pointer ${
                              item.status === 'implementat' 
                                ? 'bg-[color:var(--paper)] border-[color:var(--ok)] text-[color:var(--ok)]' 
                                : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ink-soft)]'
                            }`}
                          >
                            Implementat
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
