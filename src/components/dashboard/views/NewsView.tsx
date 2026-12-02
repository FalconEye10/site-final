import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase';
import { subscribeToTable } from '../../../utils/supabaseService';
import { Megaphone, Trash2, ExternalLink, Plus, Send, ThumbsUp, Heart, ThumbsDown } from 'lucide-react';
import { NewsAdminForm } from './NewsAdminForm';
import { EmptyState } from '../../ui/EmptyState';
import { Skeleton, SkeletonCard } from '../../ui/Skeleton';
import { toast } from '../../ui/Toast';
import { formatRomaniaDateTime } from '../../../utils/romaniaTime';
import { safeHref } from '../../../utils/safeUrl';

interface NewsComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

interface NewsItem {
  id: string;
  title: string;
  content: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  linkUrl?: string | null;
  reactions: Record<string, string[]>;
  comments: NewsComment[];
  createdAt: any;
}

interface NewsViewProps {
  isAdmin: boolean;
  currentUserId: string;
  currentUsername?: string;
}

const REACTION_CONFIG = [
  { key: 'like', label: 'Îmi place', Icon: ThumbsUp },
  { key: 'love', label: 'Apreciez', Icon: Heart },
  { key: 'dislike', label: 'Nu-mi place', Icon: ThumbsDown },
];

export const NewsView: React.FC<NewsViewProps> = ({ isAdmin, currentUserId, currentUsername }) => {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeToTable<NewsItem>('news', (data) => {
      setNews(data || []);
      setLoading(false);
    }, 'createdAt');

    return () => {
      unsubscribe();
    };
  }, []);

  const handleToggleReaction = async (newsId: string, reactionKey: string) => {
    if (!currentUserId) return;
    try {
      const item = news.find(n => n.id === newsId);
      if (!item) return;

      const currentReactions = { ...(item.reactions || {}) };
      const currentList = Array.isArray(currentReactions[reactionKey]) ? currentReactions[reactionKey] : [];
      const alreadyReacted = currentList.includes(currentUserId);

      const updatedList = alreadyReacted
        ? currentList.filter(id => id !== currentUserId)
        : [...currentList, currentUserId];

      currentReactions[reactionKey] = updatedList;

      const { error } = await supabase
        .from('news')
        .update({ reactions: currentReactions })
        .eq('id', newsId);

      if (error) throw error;
    } catch (err) {
      console.error('Error toggling reaction:', err);
    }
  };

  const handleAddComment = async (newsId: string) => {
    const text = commentText[newsId]?.trim();
    if (!text || !currentUserId) return;

    try {
      const item = news.find(n => n.id === newsId);
      if (!item) return;

      const newComment: NewsComment = {
        id: `comment_${Date.now()}`,
        authorId: currentUserId,
        authorName: currentUsername || currentUserId || 'Membru',
        text,
        createdAt: new Date().toISOString(),
      };

      const currentComments = Array.isArray(item.comments) ? item.comments : [];

      const { error } = await supabase
        .from('news')
        .update({ comments: [...currentComments, newComment] })
        .eq('id', newsId);

      if (error) throw error;
      toast.success('Comentariu adăugat.');
      setCommentText(prev => ({ ...prev, [newsId]: '' }));
    } catch (err: any) {
      console.error('Error adding comment:', err);
      toast.error('Eroare la adăugarea comentariului.');
    }
  };

  const handleDeleteNews = async (newsId: string) => {
    if (!isAdmin) return;
    try {
      const { error } = await supabase.from('news').delete().eq('id', newsId);
      if (error) throw error;
      toast.success('Știrea a fost ștearsă.');
    } catch (err: any) {
      console.error('Error deleting news:', err);
      toast.error('Eroare la ștergerea știrii.');
    }
  };

  const getYouTubeEmbedUrl = (url: string) => {
    try {
      const urlObj = new URL(url);
      if (urlObj.hostname.includes('youtube.com')) {
        const videoId = urlObj.searchParams.get('v');
        if (videoId) return `https://www.youtube.com/embed/${videoId}`;
      } else if (urlObj.hostname.includes('youtu.be')) {
        return `https://www.youtube.com/embed${urlObj.pathname}`;
      }
    } catch { /* ignore */ }
    return null;
  };

  if (loading) {
    return (
      <div className="p-4 sm:p-6 space-y-6 max-w-4xl mx-auto font-[family-name:var(--font-ui)]">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <SkeletonCard count={2} />
      </div>
    );
  }

  if (showCreateForm && isAdmin) {
    return (
      <div className="p-4 sm:p-6 space-y-4 max-w-7xl mx-auto font-[family-name:var(--font-ui)]">
        <button
          onClick={() => setShowCreateForm(false)}
          className="px-3.5 py-1.5 btn-civic-secondary text-xs font-[family-name:var(--font-ui)]"
        >
          ← Înapoi la știri
        </button>
        <NewsAdminForm isAdmin={isAdmin} currentUserId={currentUserId} onClose={() => setShowCreateForm(false)} />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-4xl mx-auto font-[family-name:var(--font-ui)]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Anunțuri</h1>
          <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">Comunicatele oficiale ale clubului</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 btn-civic-primary text-xs font-[family-name:var(--font-ui)] font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Știre nouă
          </button>
        )}
      </div>

      {news.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="Niciun anunț publicat"
          description="Comunicatele Board-ului și noutățile despre proiecte apar aici."
          actionLabel={isAdmin ? "Adaugă prima știre" : undefined}
          onAction={isAdmin ? () => setShowCreateForm(true) : undefined}
          actionIcon={Plus}
        />
      ) : (
        <div className="space-y-6">
          {news.map(item => {
            const embedUrl = item.videoUrl ? getYouTubeEmbedUrl(item.videoUrl) : null;

            return (
              <article key={item.id} className="o-paper overflow-hidden font-[family-name:var(--font-ui)]">
                <span className="o-staple" aria-hidden="true" />
                {/* Image */}
                {item.imageUrl && (
                  <div className="w-full h-64 bg-[color:var(--paper)] overflow-hidden border-b border-[color:var(--line)]">
                    <img src={item.imageUrl} alt={item.title} loading="lazy" className="w-full h-full object-cover" />
                  </div>
                )}

                {/* Video embed */}
                {embedUrl && (
                  <div className="w-full aspect-video bg-[#101D34]">
                    <iframe
                      src={embedUrl}
                      title={item.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}

                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h2 className="text-xl sm:text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-1">{item.title}</h2>
                      <span className="text-xs sm:text-sm font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)]">
                        {item.createdAt ? formatRomaniaDateTime(item.createdAt, { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>
                    {isAdmin && (
                      <button
                        onClick={() => handleDeleteNews(item.id)}
                        className="p-2.5 hover:bg-[color:var(--paper)] rounded-[4px] transition-colors text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] cursor-pointer"
                        title="Șterge știrea"
                        aria-label="Șterge știrea"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-sm sm:text-base text-[color:var(--ink)] whitespace-pre-wrap leading-relaxed mb-4 font-[family-name:var(--font-ui)]">{item.content}</p>

                  {item.linkUrl && (
                    <a
                      href={safeHref(item.linkUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] font-bold hover:underline mb-4"
                    >
                      <ExternalLink className="w-4 h-4" /> Citește mai mult
                    </a>
                  )}

                  {/* Reactions */}
                  <div className="pt-3 border-t border-[color:var(--line)] flex items-center gap-2 mb-4 flex-wrap">
                    {REACTION_CONFIG.map(reaction => {
                      const list: string[] = (item.reactions || {})[reaction.key] || [];
                      const hasReacted = list.includes(currentUserId);
                      return (
                        <button
                          key={reaction.key}
                          onClick={() => handleToggleReaction(item.id, reaction.key)}
                          title={reaction.label}
                          aria-label={reaction.label}
                          aria-pressed={hasReacted}
                          className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-[4px] text-xs sm:text-sm font-medium border transition-colors cursor-pointer font-[family-name:var(--font-ui)] tabular-nums ${
                            hasReacted
                              ? 'bg-[color:var(--paper)] border-[color:var(--rotary-blue)] text-[color:var(--rotary-blue)]'
                              : 'bg-[color:var(--paper-card)] border-[color:var(--line)] text-[color:var(--ink-soft)] hover:bg-[color:var(--paper)]'
                          }`}
                        >
                          <reaction.Icon className="w-4 h-4" aria-hidden="true" />
                          {list.length > 0 && <span className="font-bold">{list.length}</span>}
                        </button>
                      );
                    })}
                  </div>

                  {/* Comments */}
                  <div className="space-y-3.5">
                    {(item.comments || []).map(comment => (
                      <div key={comment.id} className="flex gap-3">
                        <div className="w-8 h-8 rounded-[4px] bg-[color:var(--line)] text-[color:var(--ink)] flex items-center justify-center text-xs sm:text-sm font-bold shrink-0 font-[family-name:var(--font-ui)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
                          {comment.authorName?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <div className="bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] px-3.5 py-2.5 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{comment.authorName}</span>
                            <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                              {formatRomaniaDateTime(comment.createdAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)] leading-relaxed">{comment.text}</p>
                        </div>
                      </div>
                    ))}

                    {/* Add comment */}
                    <div className="flex gap-2.5 mt-2.5">
                      <input
                        type="text"
                        value={commentText[item.id] || ''}
                        onChange={e => setCommentText(prev => ({ ...prev, [item.id]: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter') handleAddComment(item.id); }}
                        placeholder="Scrie un comentariu"
                        className="flex-1 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-3.5 py-2 text-xs sm:text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                      />
                      <button
                        onClick={() => handleAddComment(item.id)}
                        disabled={!commentText[item.id]?.trim()}
                        className="px-4 py-2 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>Trimite</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
