import React, { useState } from 'react';
import { supabase } from '../../../supabase';
import { triggerNewsPushNotification } from '../../../utils/pushNotifications';
import { Megaphone, Send, Image as ImageIcon, Link as LinkIcon, AlertCircle, CheckCircle2 } from 'lucide-react';

interface NewsAdminFormProps {
  isAdmin: boolean;
  currentUserId: string;
  onClose?: () => void;
}

export const NewsAdminForm: React.FC<NewsAdminFormProps> = ({ isAdmin, onClose }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!isAdmin) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Titlul și descrierea sunt obligatorii.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const newsId = `news_${Date.now()}`;
      const { error: insertErr } = await supabase.from('news').upsert({
        id: newsId,
        title: title.trim(),
        content: content.trim(),
        imageUrl: imageUrl.trim() || null,
        videoUrl: videoUrl.trim() || null,
        linkUrl: linkUrl.trim() || null,
        reactions: { like: [], love: [], dislike: [] },
        comments: [],
        createdAt: new Date().toISOString(),
      });

      if (insertErr) throw insertErr;

      triggerNewsPushNotification(title.trim(), content.trim());
      setSubmitted(true);
    } catch (err) {
      console.error('Error creating news:', err);
      setError('A apărut o eroare la publicarea știrii.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto font-[family-name:var(--font-ui)]">
        <div className="bg-[color:var(--paper-card)] rounded-[6px] shadow-xs border border-[color:var(--line)] p-8 text-center">
          <CheckCircle2 className="w-6 h-6 text-[color:var(--ok)] mx-auto mb-4" />
          <h2 className="text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-2">Știrea a fost publicată</h2>
          <p className="text-xs text-[color:var(--ink-soft)] mb-6 font-[family-name:var(--font-ui)]">Membrii o văd acum în Anunțuri.</p>
          <button
            onClick={() => {
              setSubmitted(false);
              setTitle('');
              setContent('');
              setImageUrl('');
              setVideoUrl('');
              setLinkUrl('');
              if (onClose) onClose();
            }}
            className="px-6 py-2.5 btn-civic-primary text-xs font-[family-name:var(--font-ui)]"
          >
            Publică altă știre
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
            <Megaphone className="w-5 h-5 text-[color:var(--ink)]" />
            <div>
              <h2 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Publicare Știre Nouă</h2>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Conținut oficial vizibil tuturor membrilor activi</p>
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
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Titlu Anunț *</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ex: Anunț important privind următoarea ședință a clubului"
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Conținut *</label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Scrie textul detaliat al știrii sau comunicatului..."
              rows={5}
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] resize-none font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)] flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-[color:var(--ink-soft)]" /> URL Imagine (opțional)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={e => setImageUrl(e.target.value)}
              placeholder="https://exemplu.com/imagine.jpg"
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)] flex items-center gap-1.5">
              URL video (opțional)
            </label>
            <input
              type="url"
              value={videoUrl}
              onChange={e => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)] flex items-center gap-1.5">
              <LinkIcon className="w-4 h-4 text-[color:var(--ink-soft)]" /> Link Extern (opțional)
            </label>
            <input
              type="url"
              value={linkUrl}
              onChange={e => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !title.trim() || !content.trim()}
            className="flex items-center justify-center gap-2 w-full py-3 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-[1px] animate-spin" />
                Se publică...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Publică Știrea
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
