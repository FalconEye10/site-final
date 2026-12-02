import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, History, CheckCircle2, Search, 
  X, ArrowRight, Calendar, Filter
} from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { APP_VERSION, VERSION_HISTORY } from '../../version';
import { normalizeDiacritics } from '../../utils/text';

interface UpdateLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: any;
  initialTab?: 'current' | 'all';
}

export const UpdateLogModal: React.FC<UpdateLogModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  initialTab = 'current'
}) => {
  useBodyScrollLock(isOpen);
  const [activeTab, setActiveTab] = useState<'current' | 'all'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'all' | 'major' | 'minor' | 'patch'>('all');

  // Reset tab when reopened with initialTab
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSearchQuery('');
      setSelectedTypeFilter('all');
    }
  }, [isOpen, initialTab]);

  const latestRelease = VERSION_HISTORY[0] || {
    version: APP_VERSION,
    type: 'patch' as const,
    description: 'Actualizări de performanță, stabilitate și securitate.',
    timestamp: '2026-09-14'
  };

  const getBadgeForType = (type: 'major' | 'minor' | 'patch') => {
    switch (type) {
      case 'major':
        return {
          label: 'Lansare majoră',
          bg: 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border-[color:var(--line)]',
          dot: 'bg-[color:var(--rotary-blue)]'
        };
      case 'minor':
        return {
          label: 'Funcționalitate nouă',
          bg: 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border-[color:var(--line)]',
          dot: 'bg-[color:var(--rotary-blue)]'
        };
      case 'patch':
      default:
        return {
          label: 'Corecții și securitate',
          bg: 'bg-[color:var(--paper)] text-[color:var(--ok)] border-[color:var(--line)]',
          dot: 'bg-[color:var(--ok)]'
        };
    }
  };

  const filteredHistory = useMemo(() => {
    const q = normalizeDiacritics(searchQuery);
    return VERSION_HISTORY.filter(item => {
      // Type filter
      if (selectedTypeFilter !== 'all' && item.type !== selectedTypeFilter) {
        return false;
      }
      // Search query
      if (!q) return true;
      const matchVersion = normalizeDiacritics(item.version).includes(q);
      const matchDesc = normalizeDiacritics(item.description).includes(q);
      const matchDate = normalizeDiacritics(item.timestamp).includes(q);
      return matchVersion || matchDesc || matchDate;
    });
  }, [searchQuery, selectedTypeFilter]);

  if (!isOpen) return null;

  const memberName = currentUser?.name || currentUser?.nickname || 'Voluntar';
  const latestBadge = getBadgeForType(latestRelease.type);

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-5 bg-[#101D34]/75 font-[family-name:var(--font-ui)]">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 18 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] overflow-hidden font-[family-name:var(--font-ui)] my-auto"
      >
        {/* Header */}
        <div className="relative p-5 sm:p-6 bg-[color:var(--paper)] text-[color:var(--ink)] shrink-0 border-b border-[color:var(--line)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] tracking-tight">
                  Ce s-a schimbat
                </h2>
                <span className="text-xs font-semibold font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)]">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-sm text-[color:var(--ink-soft)] mt-0.5 font-[family-name:var(--font-ui)]">
                Bună, <span className="font-semibold text-[color:var(--ink)]">{memberName}</span>. Iată noutățile de pe platformă.
              </p>
            </div>

            <button
              onClick={onClose}
              className="p-2.5 text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper-card)] rounded-[4px] transition-colors cursor-pointer"
              title="Închide fereastra"
              aria-label="Închide"
            >
              <X size={18} />
            </button>
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[color:var(--line)] overflow-x-auto scrollbar-none">
            <button
              onClick={() => setActiveTab('current')}
              className={`px-3 py-2 min-h-[40px] rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
                activeTab === 'current'
                  ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)]'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper-card)] border border-transparent'
              }`}
            >
              <Sparkles size={13} />
              <span>Ce este nou (v{latestRelease.version})</span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-2 min-h-[40px] rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
                activeTab === 'all'
                  ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)]'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper-card)] border border-transparent'
              }`}
            >
              <History size={13} />
              <span>Toate versiunile ({VERSION_HISTORY.length})</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div 
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 text-[color:var(--ink)] text-sm leading-relaxed touch-pan-y scrollbar-thin"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <AnimatePresence mode="wait">
            {activeTab === 'current' && (
              <motion.div
                key="current"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-4"
              >
                {/* Release Card */}
                <div className="p-4 sm:p-5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base sm:text-lg font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ink)]">
                        Versiunea {latestRelease.version}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold font-[family-name:var(--font-ui)] px-2 py-0.5 rounded-[4px] border ${latestBadge.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${latestBadge.dot}`} />
                        {latestBadge.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                      <Calendar size={13} />
                      <span>{latestRelease.timestamp}</span>
                    </div>
                  </div>

                  <p className="text-sm font-medium text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)]">
                    {latestRelease.description}
                  </p>
                </div>

                {/* Direct link to all versions */}
                <div className="pt-2">
                  <button
                    onClick={() => setActiveTab('all')}
                    className="w-full py-2.5 px-4 rounded-[4px] border border-[color:var(--line)] hover:border-[color:var(--line)] bg-[color:var(--paper-card)] text-xs font-bold text-[color:var(--ink)] hover:text-[color:var(--ok)] flex items-center justify-between transition-all group cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <History size={14} className="text-[color:var(--ink-soft)] group-hover:text-[color:var(--ok)] transition-colors" />
                      <span>Istoricul versiunilor anterioare</span>
                    </span>
                    <span className="flex items-center gap-1 font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ok)]">
                      Toate versiunile <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>
                </div>
              </motion.div>
            )}

            {activeTab === 'all' && (
              <motion.div
                key="all"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-3"
              >
                {/* Search & Filter Header */}
                <div className="space-y-2.5 pb-2">
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Caută după versiune (ex: 9.1) sau cuvânt"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] hover:text-[color:var(--ink-soft)]"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-[color:var(--ink-soft)] mr-1 flex items-center gap-1">
                      <Filter size={11} /> Filtru:
                    </span>
                    {[
                      { key: 'all', label: `Toate (${VERSION_HISTORY.length})` },
                      { key: 'major', label: 'Majore' },
                      { key: 'minor', label: 'Funcționalități' },
                      { key: 'patch', label: 'Corecții' }
                    ].map(f => (
                      <button
                        key={f.key}
                        onClick={() => setSelectedTypeFilter(f.key as any)}
                        className={`text-[11px] font-bold font-[family-name:var(--font-ui)] px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer ${
                          selectedTypeFilter === f.key
                            ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                            : 'bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:bg-[color:var(--line)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Changelog List */}
                <div className="space-y-3 pt-1">
                  {filteredHistory.length === 0 ? (
                    <div className="text-center py-8 text-[color:var(--ink-soft)] text-xs">
                      Nicio versiune pentru filtrul ales.
                    </div>
                  ) : (
                    filteredHistory.map((item) => {
                      const badge = getBadgeForType(item.type);
                      const isCurrent = item.version === APP_VERSION;
                      return (
                        <div
                          key={item.version}
                          className={`p-3.5 sm:p-4 rounded-[4px] border transition-colors ${
                            isCurrent
                              ? 'bg-[color:var(--paper)] border-[color:var(--line)] shadow-xs'
                              : 'bg-[color:var(--paper)] border-[color:var(--line)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold font-[family-name:var(--font-ui)] tabular-nums text-xs sm:text-sm text-[color:var(--ink)]">
                                v{item.version}
                              </span>
                              {isCurrent && (
                                <span className="text-[10px] font-bold font-[family-name:var(--font-ui)] px-1.5 py-0.5 rounded-[4px] bg-[color:var(--ok)] text-[color:var(--paper-card)]">
                                  Versiunea curentă
                                </span>
                              )}
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold font-[family-name:var(--font-ui)] px-1.5 py-0.5 rounded-[4px] border ${badge.bg}`}>
                                <span className={`w-1 h-1 rounded-full ${badge.dot}`} />
                                {badge.label}
                              </span>
                            </div>
                            <span className="text-[11px] font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)]">
                              {item.timestamp}
                            </span>
                          </div>

                          <p className="text-xs text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)]">
                            {item.description}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Action Bar */}
        <div className="p-3.5 sm:p-4 bg-[color:var(--paper)] border-t border-[color:var(--line)] flex items-center justify-between gap-3 shrink-0">
          <div>
            {activeTab === 'all' ? (
              <button
                onClick={() => setActiveTab('current')}
                className="text-xs font-bold text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] transition-colors cursor-pointer flex items-center gap-1 font-[family-name:var(--font-ui)]"
              >
                ← Înapoi la Noutăți
              </button>
            ) : (
              <button
                onClick={() => setActiveTab('all')}
                className="text-xs font-bold text-[color:var(--ok)] hover:underline transition-colors cursor-pointer flex items-center gap-1 font-[family-name:var(--font-ui)]"
              >
                <History size={13} /> Istoric complet
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] text-xs sm:text-sm font-bold font-[family-name:var(--font-ui)] transition-colors shadow-xs hover:shadow cursor-pointer flex items-center gap-1.5"
          >
            <CheckCircle2 size={15} />
            <span>Am înțeles & Continuă</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
