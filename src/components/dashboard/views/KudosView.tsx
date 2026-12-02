import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../../supabase';
import { Send, Sparkles, Search } from 'lucide-react';
import { toast } from '../../ui/Toast';
import { triggerKudosPushNotification } from '../../../utils/pushNotifications';
import { formatRomaniaDate } from '../../../utils/romaniaTime';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';

interface KudosItem {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  category: string;
  message: string;
  createdAt: string;
}

interface KudosViewProps {
  currentUserId: string;
  currentUsername: string;
  members: any[];
}

const KUDOS_CATEGORIES = [
  { id: 'Spirit de Echipă', label: 'Spirit de Echipă', color: 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border-[color:var(--line)]' },
  { id: 'Ajutor Logistic', label: 'Ajutor Logistic', color: 'bg-[color:var(--paper)] text-[color:var(--ok)] border-[color:var(--line)]' },
  { id: 'Creativitate', label: 'Creativitate & Idei', color: 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border-[color:var(--line)]' },
  { id: 'Energie Pozitivă', label: 'Energie Pozitivă', color: 'bg-[color:var(--paper)] text-[color:var(--warn)] border-[color:var(--line)]' },
  { id: 'Leadership', label: 'Leadership & Implicare', color: 'bg-[color:var(--paper)] text-[color:var(--bad)] border-[color:var(--line)]' },
];

export const KudosView: React.FC<KudosViewProps> = ({ currentUserId, currentUsername, members }) => {
  const [kudosList, setKudosList] = useState<KudosItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | 'received' | 'sent'>('all');
  const [searchMember, setSearchMember] = useState('');

  // Modal Send Kudos
  const [showSendModal, setShowSendModal] = useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(KUDOS_CATEGORIES[0].id);
  const [kudosMessage, setKudosMessage] = useState('');
  const [sending, setSending] = useState(false);

  useBodyScrollLock(showSendModal);

  const fetchKudos = async () => {
    try {
      const { data, error } = await supabase
        .from('kudos')
        .select('*')
        .order('createdAt', { ascending: false });
      if (error) throw error;
      setKudosList(data || []);
    } catch (err) {
      console.error('Error fetching kudos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKudos();

    const channel = supabase
      .channel('kudos_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kudos' }, () => {
        fetchKudos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleSendKudos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecipientId || !kudosMessage.trim()) {
      toast.error('Completează destinatarul și mesajul.');
      return;
    }

    const recipient = members.find(m => m.id === selectedRecipientId);
    if (!recipient) return;

    setSending(true);
    try {
      const sender = members.find(m => m.id === currentUserId || m.username === currentUsername);
      const newKudos = {
        id: `KUDOS-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        fromId: currentUserId || sender?.id || 'M-UNKNOWN',
        fromName: sender?.name || currentUsername,
        toId: recipient.id,
        toName: recipient.name,
        category: selectedCategory,
        message: kudosMessage.trim(),
        createdAt: new Date().toISOString()
      };

      const { error } = await supabase.from('kudos').insert([newKudos]);
      if (error) throw error;

      triggerKudosPushNotification(recipient.id, sender?.name || currentUsername, kudosMessage.trim());
      toast.success(`Kudos trimis lui ${recipient.name}.`);
      setShowSendModal(false);
      setSelectedRecipientId('');
      setKudosMessage('');
    } catch (err: any) {
      toast.error('Eroare la trimiterea aprecierii: ' + (err.message || 'Necunoscută'));
    } finally {
      setSending(false);
    }
  };

  const filteredKudos = useMemo(() => {
    return kudosList.filter(k => {
      const toName = (k.toName || '').toLowerCase();
      const fromName = (k.fromName || '').toLowerCase();
      const message = (k.message || '').toLowerCase();
      const search = (searchMember || '').toLowerCase();

      const matchesSearch = 
        toName.includes(search) || 
        fromName.includes(search) ||
        message.includes(search);

      if (!matchesSearch) return false;

      if (activeFilter === 'received') {
        return k.toId === currentUserId || toName === (currentUsername || '').toLowerCase();
      }
      if (activeFilter === 'sent') {
        return k.fromId === currentUserId || fromName === (currentUsername || '').toLowerCase();
      }
      return true;
    });
  }, [kudosList, activeFilter, searchMember, currentUserId, currentUsername]);

  const stats = useMemo(() => {
    const total = kudosList.length;
    const receivedCount = kudosList.filter(k => k.toId === currentUserId || (k.toName || '').toLowerCase() === (currentUsername || '').toLowerCase()).length;
    const sentCount = kudosList.filter(k => k.fromId === currentUserId || (k.fromName || '').toLowerCase() === (currentUsername || '').toLowerCase()).length;
    return { total, receivedCount, sentCount };
  }, [kudosList, currentUserId, currentUsername]);

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] tracking-tight">Kudos</h1>
          <p className="text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mt-1 max-w-xl">
            Mulțumiri și aprecieri între colegii din club.
          </p>
        </div>

        <button
          onClick={() => setShowSendModal(true)}
          className="px-4 py-2.5 min-h-[40px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] text-sm font-bold font-[family-name:var(--font-ui)] flex items-center justify-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
        >
          <Sparkles size={15} /> Trimite un kudos
        </button>
      </div>

      {/* Counts */}
      <dl className="grid grid-cols-3 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] shadow-xs divide-x divide-[color:var(--line)]">
        {[
          { label: 'În club', value: stats.total },
          { label: 'Primite de tine', value: stats.receivedCount },
          { label: 'Trimise de tine', value: stats.sentCount },
        ].map(s => (
          <div key={s.label} className="p-3.5 sm:p-5">
            <dt className="text-xs sm:text-sm font-medium text-[color:var(--ink-soft)]">{s.label}</dt>
            <dd className="text-3xl sm:text-4xl font-semibold text-[color:var(--ink)] mt-1 font-[family-name:var(--font-display)] tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      {/* Toolbar & Filters */}
      <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center font-[family-name:var(--font-ui)]">
        <div className="flex flex-wrap gap-2 w-full md:w-auto font-[family-name:var(--font-ui)]">
          {([
            { id: 'all', label: `Toate (${stats.total})` },
            { id: 'received', label: `Primite de mine (${stats.receivedCount})` },
            { id: 'sent', label: `Trimise de mine (${stats.sentCount})` },
          ] as const).map(f => (
            <button
              key={f.id}
              onClick={() => setActiveFilter(f.id)}
              className={`px-4 py-2 min-h-[40px] rounded-[4px] text-sm font-bold transition-colors cursor-pointer ${
                activeFilter === f.id
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                  : 'bg-[color:var(--paper-card)] border border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--paper)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" size={16} />
          <input
            type="text"
            placeholder="Caută după membru sau mesaj"
            value={searchMember}
            onChange={e => setSearchMember(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2.5 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
          />
        </div>
      </div>

      {/* Feed List: bilete prinse pe panou */}
      {loading ? (
        <div className="p-10 text-center text-[color:var(--ink-soft)] text-sm font-semibold">Se încarcă aprecierile…</div>
      ) : filteredKudos.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-[color:var(--line)] bg-[color:var(--paper-card)] p-10 text-center">
          <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Nicio apreciere găsită</h3>
          <p className="text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">Trimite primul kudos unui coleg.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-8 pt-3">
          {filteredKudos.map((item, idx) => {
            const cat = KUDOS_CATEGORIES.find(c => c.id === item.category) || KUDOS_CATEGORIES[0];
            const dateStr = formatRomaniaDate(item.createdAt, {
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            });
            const tilt = [-1.2, 0.9, -0.6, 1.1][idx % 4];

            return (
              <article
                key={item.id}
                className="o-paper p-5 sm:p-6 pt-8 flex flex-col justify-between"
                style={{ transform: `rotate(${tilt}deg)` }}
              >
                <span className="o-tape" aria-hidden="true" />
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-3 font-[family-name:var(--font-ui)] text-xs text-[color:var(--ink-soft)]">
                    <span className="font-semibold">{cat.label}</span>
                    <span className="tabular-nums">{dateStr}</span>
                  </div>

                  <p className="text-base text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)] mb-5">
                    {item.message}
                  </p>
                </div>

                <div className="pt-3 border-t border-[color:var(--line)] flex items-end justify-between gap-3 font-[family-name:var(--font-ui)]">
                  <span className="text-xs sm:text-sm text-[color:var(--ink-soft)]">
                    Pentru <span className="font-bold text-[color:var(--ink)]">{item.toName}</span>
                  </span>
                  <span className="text-xl leading-none text-[color:var(--rotary-blue)] font-[family-name:var(--font-hand)]">{item.fromName}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Send Kudos */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
          <div 
            className="fixed inset-0 bg-[#101D34]/70"
            onClick={() => setShowSendModal(false)}
          />
          <div className="relative bg-[color:var(--paper-card)] rounded-[6px] max-w-lg w-full p-5 sm:p-6 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] border border-[color:var(--line)] h-[90vh] max-h-[640px] flex flex-col z-10 overflow-hidden font-[family-name:var(--font-ui)] animate-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[color:var(--line)] shrink-0">
              <div className="flex items-center gap-2.5">
                <h3 className="text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Trimite un kudos</h3>
              </div>
              <button
                onClick={() => setShowSendModal(false)}
                className="p-2.5 rounded-[4px] hover:bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] transition-colors cursor-pointer"
                aria-label="Închide"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendKudos} className="space-y-4 font-[family-name:var(--font-ui)] flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 touch-pan-y" style={{ WebkitOverflowScrolling: 'touch' }}>
              <div>
                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                  Destinatar
                </label>
                <select
                  value={selectedRecipientId}
                  onChange={e => setSelectedRecipientId(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
                >
                  <option value="">Alege un coleg</option>
                  {members
                    .filter(m => m.id !== currentUserId)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.nickname ? `(${m.nickname})` : ''} — {m.role === 'admin' ? (m.boardPosition || 'Board') : 'Voluntar'}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                  Categorie
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-[family-name:var(--font-ui)]">
                  {KUDOS_CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`p-2.5 rounded-[4px] border text-left text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        selectedCategory === cat.id
                          ? 'border-[color:var(--ink)] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                          : 'border-[color:var(--line)] bg-[color:var(--paper)] text-[color:var(--ink)] hover:bg-[color:var(--line)]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                  Mesaj
                </label>
                <textarea
                  rows={3}
                  value={kudosMessage}
                  onChange={e => setKudosMessage(e.target.value)}
                  required
                  placeholder="Scrie câteva cuvinte sau mulțumește-i pentru ceva anume"
                  className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] resize-none"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2 font-[family-name:var(--font-ui)]">
                <button
                  type="button"
                  onClick={() => setShowSendModal(false)}
                  className="flex-1 py-2.5 rounded-[4px] border border-[color:var(--line)] text-[color:var(--ink-soft)] font-bold text-xs sm:text-sm hover:bg-[color:var(--paper)] cursor-pointer"
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="flex-1 py-2.5 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <Send size={16} /> {sending ? 'Se trimite…' : 'Trimite kudos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
