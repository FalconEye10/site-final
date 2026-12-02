import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase';
import { Trash2, CheckCircle2, Plus, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from '../../ui/Toast';
import { triggerPollPushNotification } from '../../../utils/pushNotifications';
import { formatRomaniaDate } from '../../../utils/romaniaTime';

interface Poll {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number | number[]>;
  createdAt: any;
  isActive?: boolean;
  isMultipleChoice?: boolean;
}

interface IdeasViewProps {
  isAdmin: boolean;
  currentUserId: string;
  currentUsername: string;
}

export const IdeasView: React.FC<IdeasViewProps> = ({ isAdmin, currentUserId }) => {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);

  // Admin tabs
  const [activeActivityModule, setActiveActivityModule] = useState<'sondaje' | 'istoric'>('sondaje');

  // Admin states for new poll
  const [showNewPoll, setShowNewPoll] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollOptionsStr, setNewPollOptionsStr] = useState('');
  const [newPollIsMultipleChoice, setNewPollIsMultipleChoice] = useState(false);
  const [expandedPolls, setExpandedPolls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const fetchPolls = async () => {
      try {
        const { data, error } = await supabase
          .from('polls')
          .select('*')
          .order('createdAt', { ascending: false });
        if (error) throw error;
        setPolls(data || []);
      } catch (err) {
        console.error("Error fetching polls:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPolls();

    const channel = supabase
      .channel('polls_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'polls' }, () => {
        fetchPolls();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleVotePoll = async (pollId: string, optionIndex: number) => {
    if (!currentUserId) return;
    try {
      const poll = polls.find(p => p.id === pollId);
      if (!poll) return;

      const currentVotes = { ...(poll.votes || {}) };
      const currentVote = currentVotes[currentUserId];

      if (poll.isMultipleChoice) {
        let newVotesArray: number[] = [];
        if (Array.isArray(currentVote)) {
          newVotesArray = [...currentVote];
        } else if (typeof currentVote === 'number') {
          newVotesArray = [currentVote];
        }

        if (newVotesArray.includes(optionIndex)) {
          newVotesArray = newVotesArray.filter(v => v !== optionIndex);
        } else {
          newVotesArray.push(optionIndex);
        }

        if (newVotesArray.length === 0) {
          delete currentVotes[currentUserId];
        } else {
          currentVotes[currentUserId] = newVotesArray;
        }
      } else {
        // Single choice
        if (currentVote === optionIndex) {
          delete currentVotes[currentUserId];
        } else {
          currentVotes[currentUserId] = optionIndex;
        }
      }

      const { error } = await supabase
        .from('polls')
        .update({ votes: currentVotes })
        .eq('id', pollId);

      if (error) throw error;
      toast.success('Votul tău a fost înregistrat!');
    } catch (error: any) {
      console.error("Error voting: ", error);
      toast.error('A apărut o eroare la înregistrarea votului.');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const validOptions = newPollOptionsStr.split(',').map(o => o.trim()).filter(o => o !== '');
    if (!newPollQuestion.trim() || validOptions.length < 2) {
      toast.error('Te rog introdu o întrebare și cel puțin 2 opțiuni valide separate prin virgulă.');
      return;
    }

    try {
      const pollId = `poll_${Date.now()}`;
      const { error } = await supabase.from('polls').upsert({
        id: pollId,
        question: newPollQuestion,
        options: validOptions,
        votes: {},
        isActive: true,
        isMultipleChoice: newPollIsMultipleChoice,
        createdAt: new Date().toISOString()
      });

      if (error) throw error;

      triggerPollPushNotification(newPollQuestion.trim());
      toast.success('Sondajul a fost creat.');
      setNewPollQuestion('');
      setNewPollOptionsStr('');
      setNewPollIsMultipleChoice(false);
      setShowNewPoll(false);
    } catch (error: any) {
      console.error("Error creating poll: ", error);
      toast.error('Eroare la crearea sondajului.');
    }
  };

  const handleTogglePollStatus = async (pollId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('polls')
        .update({ isActive: !currentStatus })
        .eq('id', pollId);
      if (error) throw error;
      toast.success(currentStatus ? 'Sondajul a fost închis.' : 'Sondajul a fost reactivat.');
    } catch (error: any) {
      console.error("Error toggling poll status: ", error);
      toast.error('Eroare la modificarea statusului sondajului.');
    }
  };

  const handleDeletePoll = async (pollId: string) => {
    try {
      const { error } = await supabase.from('polls').delete().eq('id', pollId);
      if (error) throw error;
      toast.success('Sondajul a fost șters.');
    } catch (error: any) {
      console.error("Error deleting poll: ", error);
      toast.error('Eroare la ștergerea sondajului.');
    }
  };

  const calculatePollResults = (poll: Poll) => {
    const totalVoters = Object.keys(poll.votes || {}).length;
    let totalVotesCast = 0;

    // Count how many times each option was selected
    const counts = (poll.options || []).map(() => 0);

    Object.values(poll.votes || {}).forEach(v => {
      if (Array.isArray(v)) {
        v.forEach(idx => {
          if (counts[idx] !== undefined) {
            counts[idx]++;
            totalVotesCast++;
          }
        });
      } else if (typeof v === 'number' && counts[v] !== undefined) {
        counts[v]++;
        totalVotesCast++;
      }
    });

    const results = poll.options.map((_, idx) => {
      const count = counts[idx];
      // For multiple choice, percentage usually means % of voters who selected this option
      const percentage = totalVoters === 0 ? 0 : Math.round((count / totalVoters) * 100);
      return { count, percentage };
    });
    return { totalVoters, totalVotesCast, results };
  };

  const displayedPolls = (() => {
    const nonAdminView = polls.filter(p => p.isActive !== false);
    if (!isAdmin) return nonAdminView;

    if (activeActivityModule === 'istoric') {
      return polls.filter(p => p.isActive === false);
    }
    return nonAdminView;
  })();

  if (loading) {
    return <div className="p-8 text-center text-[color:var(--ink-soft)]">Se încarcă datele…</div>;
  }

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Sondaje</h1>
          <p className="text-xs md:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">Deciziile clubului, supuse votului membrilor</p>
        </div>
        {isAdmin && (
          <div className="flex bg-[color:var(--paper)] p-1 rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
            <button
              onClick={() => setActiveActivityModule('sondaje')}
              className={`px-4 py-2 rounded-[4px] text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeActivityModule === 'sondaje'
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              Sondaje active
            </button>
            <button
              onClick={() => setActiveActivityModule('istoric')}
              className={`px-4 py-2 rounded-[4px] text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeActivityModule === 'istoric'
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              Istoric
            </button>
          </div>
        )}
      </div>

      <div className="bg-[color:var(--paper-card)] rounded-[4px] shadow-xs border border-[color:var(--line)] overflow-hidden font-[family-name:var(--font-ui)]">
        <div className="p-5 sm:p-6 border-b border-[color:var(--line)] bg-[color:var(--paper)] flex justify-between items-center">
          <div className="flex items-center gap-3.5">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
                {activeActivityModule === 'sondaje' ? 'Sondaje active' : 'Sondaje încheiate'}
              </h2>
              
            </div>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowNewPoll(!showNewPoll)}
              className="flex items-center gap-2 px-4 py-2 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
            >
              {showNewPoll ? 'Anulează' : 'Sondaj nou'}
              {!showNewPoll && <Plus className="w-4 h-4" />}
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {isAdmin && showNewPoll && (
            <form onSubmit={handleCreatePoll} className="space-y-4 p-5 sm:p-6 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] mb-6 font-[family-name:var(--font-ui)]">
              <div>
                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Întrebarea sondajului</label>
                <input
                  type="text"
                  value={newPollQuestion}
                  onChange={(e) => setNewPollQuestion(e.target.value)}
                  placeholder="Ex: Ce tematică să alegem pentru gala de Crăciun?"
                  className="w-full px-4 py-2.5 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Opțiuni (separate prin virgulă)</label>
                <textarea
                  value={newPollOptionsStr}
                  onChange={(e) => setNewPollOptionsStr(e.target.value)}
                  placeholder="Ex: Opțiunea A, Opțiunea B, Opțiunea C"
                  className="w-full px-4 py-2.5 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] h-24 resize-none font-[family-name:var(--font-ui)]"
                />
              </div>
              <div className="flex items-center gap-2.5 mt-2">
                <input
                  type="checkbox"
                  id="multipleChoice"
                  checked={newPollIsMultipleChoice}
                  onChange={(e) => setNewPollIsMultipleChoice(e.target.checked)}
                  className="rounded-[1px] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] text-[color:var(--rotary-blue)] focus:ring-0 cursor-pointer"
                />
                <label htmlFor="multipleChoice" className="text-xs sm:text-sm font-medium text-[color:var(--ink)] cursor-pointer">Permite selecție multiplă</label>
              </div>
              <button
                type="submit"
                className="w-full py-3 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
              >
                Lansează Sondajul Oficial
              </button>
            </form>
          )}

          {displayedPolls.length === 0 ? (
            <p className="text-center text-[color:var(--ink-soft)] py-8 text-sm font-[family-name:var(--font-ui)]">Nu există sondaje active în această secțiune.</p>
          ) : (
            <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2">
              {displayedPolls.map(poll => {
                const userVote = poll.votes?.[currentUserId];
                const hasVoted = userVote !== undefined;
                const isExpanded = expandedPolls[poll.id] || false;
                const { totalVoters, totalVotesCast, results } = calculatePollResults(poll);
                const showResults = isAdmin || hasVoted;

                return (
                  <div key={poll.id} className="p-5 sm:p-6 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] shadow-xs relative group font-[family-name:var(--font-ui)]">
                    {isAdmin && (
                      <div className="absolute top-4 right-4 flex gap-2 font-[family-name:var(--font-ui)]">
                        <button
                          onClick={() => handleTogglePollStatus(poll.id, poll.isActive !== false)}
                          className={`px-3 py-1 text-xs font-bold rounded-[4px] border transition-colors cursor-pointer ${
                            poll.isActive !== false
                              ? 'border-[color:var(--line)] bg-[color:var(--paper)] text-[color:var(--warn)]'
                              : 'border-[color:var(--line)] bg-[color:var(--paper)] text-[color:var(--ok)]'
                          }`}
                        >
                          {poll.isActive !== false ? 'Închide' : 'Deschide'}
                        </button>
                        <button
                          onClick={() => handleDeletePoll(poll.id)}
                          className="text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] transition-colors p-1.5 cursor-pointer"
                          title="Șterge sondaj"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                    <h3 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-2 pr-32 leading-snug">
                      {poll.question}
                      {poll.isMultipleChoice && (
                        <span className="ml-2 text-xs font-bold font-[family-name:var(--font-ui)] px-2.5 py-0.5 bg-[color:var(--paper)] text-[color:var(--ink)] rounded-[4px] border border-[color:var(--line)]">
                          Alegere Multiplă
                        </span>
                      )}
                    </h3>

                    <div className="space-y-2.5 mt-4">
                      {(poll.options || []).map((option, idx) => {
                        const result = results[idx];
                        let isSelected = false;
                        if (Array.isArray(userVote)) {
                          isSelected = userVote.includes(idx);
                        } else if (typeof userVote === 'number') {
                          isSelected = userVote === idx;
                        }

                        return (
                          <div key={idx} className="relative">
                            {!showResults ? (
                              <button
                                onClick={() => handleVotePoll(poll.id, idx)}
                                className="w-full text-left p-4 rounded-[4px] border border-[color:var(--line)] hover:border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper)] transition-all flex justify-between items-center group/btn cursor-pointer font-[family-name:var(--font-ui)]"
                              >
                                <span className="text-sm font-semibold text-[color:var(--ink)]">{option}</span>
                                <div className="w-4 h-4 rounded-[1px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] group-hover/btn:border-[color:var(--ink)]"></div>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleVotePoll(poll.id, idx)}
                                className="w-full text-left p-4 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] transition-all relative overflow-hidden group/btn block cursor-pointer font-[family-name:var(--font-ui)]"
                              >
                                <div
                                  className={`absolute inset-0 opacity-20 transition-colors ${isSelected ? 'bg-[color:var(--rotary-blue)]' : 'bg-[color:var(--line)]'}`}
                                  style={{ width: `${result.percentage}%` }}
                                />
                                <div className="relative flex justify-between items-center z-10">
                                  <div className="flex items-center gap-2.5">
                                    {isSelected && <CheckCircle2 className="w-4 h-4 text-[color:var(--rotary-blue)] shrink-0" />}
                                    <span className={`text-sm ${isSelected ? 'font-bold text-[color:var(--ink)]' : 'font-medium text-[color:var(--ink)]'}`}>
                                      {option} {isSelected && <span className="text-xs text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] ml-1.5 font-bold">(Votul tău)</span>}
                                    </span>
                                  </div>
                                  <span className="text-sm font-bold font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink)]">
                                    {result.percentage}% ({result.count})
                                  </span>
                                </div>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs sm:text-sm text-[color:var(--ink-soft)] border-t border-[color:var(--line)] pt-3">
                      <div className="flex flex-col gap-0.5 font-[family-name:var(--font-ui)] tabular-nums">
                        <span>Alegători unici: {totalVoters}</span>
                        {poll.isMultipleChoice && <span>Voturi totale exprimate: {totalVotesCast}</span>}
                      </div>
                      <div className="flex items-center gap-4">
                        {isAdmin && (
                          <button
                            onClick={() => setExpandedPolls(prev => ({ ...prev, [poll.id]: !prev[poll.id] }))}
                            className="flex items-center gap-1 text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] font-semibold hover:underline cursor-pointer"
                          >
                            {isExpanded ? 'Ascunde Detalii' : 'Vezi Detalii'}
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {poll.createdAt && (
                          <span className="font-[family-name:var(--font-ui)] tabular-nums">{formatRomaniaDate(poll.createdAt.toDate ? poll.createdAt.toDate() : poll.createdAt)}</span>
                        )}
                      </div>
                    </div>

                    {isAdmin && isExpanded && (
                      <div className="mt-4 bg-[color:var(--paper)] p-4 rounded-[4px] border border-[color:var(--line)] text-xs sm:text-sm font-[family-name:var(--font-ui)]">
                        <h4 className="font-bold text-[color:var(--ink)] mb-2 font-[family-name:var(--font-ui)]">Detalii Voturi Exprimate</h4>
                        {Object.entries(poll.votes || {}).length === 0 ? (
                          <p className="text-[color:var(--ink-soft)] italic">Nu există voturi exprimate.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {Object.entries(poll.votes || {}).map(([voterId, voteVal]) => {
                              let selectedStr = '';
                              if (Array.isArray(voteVal)) {
                                selectedStr = voteVal.map(idx => (poll.options || [])[idx]).join(', ');
                              } else if (typeof voteVal === 'number') {
                                selectedStr = (poll.options || [])[voteVal];
                              }
                              return (
                                <li key={voterId} className="flex justify-between border-b border-[color:var(--line)] pb-1.5 last:border-0 font-[family-name:var(--font-ui)] tabular-nums">
                                  <span className="text-[color:var(--ink-soft)] truncate max-w-[50%]" title={voterId}>{voterId}</span>
                                  <span className="font-medium text-[color:var(--ink)] text-right">{selectedStr}</span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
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
