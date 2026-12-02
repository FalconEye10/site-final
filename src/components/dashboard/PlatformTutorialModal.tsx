import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  KeyRound, ShieldAlert, User, Camera, Sliders,
  BellRing, Smartphone, Laptop, Moon, Sun,
  CheckCircle2, Target, CreditCard,
  Receipt, Award, Lightbulb,
  Heart, Megaphone, PieChart,
  ChevronRight, ChevronLeft, X, Sparkles, Compass, ShieldCheck,
  Check, AlertTriangle, Download
} from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface PlatformTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  isMandatoryFirstTime?: boolean;
  currentUser?: any;
}

/* ============================================================== */
/*  Interactive & Animated Step Mockups                           */
/* ============================================================== */

// 1. Password Security Mockup
const MockPasswordSecurity = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
      <div className="flex items-center gap-2 text-[color:var(--bad)] text-xs font-bold font-[family-name:var(--font-ui)] mb-1">
        <ShieldAlert size={15} /> Parolă Temporară Activă
      </div>
      <div className="text-xs text-[color:var(--bad)]">
        Parola inițială este comună. Schimbă parola imediat pentru a proteja confidențialitatea acțiunilor și voturilor tale.
      </div>
    </div>

    <div className="p-3.5 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] space-y-2.5">
      <div>
        <label className="text-[11px] font-bold text-[color:var(--ink-soft)] block mb-1 font-[family-name:var(--font-ui)]">
          Parolă Nouă Personală
        </label>
        <div className="h-9 px-3 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] flex items-center justify-between font-[family-name:var(--font-ui)] tabular-nums text-xs text-[color:var(--ink)]">
          <span>••••••••••••</span>
          <span className="text-[10px] font-bold text-[color:var(--ok)] bg-[color:var(--paper)] px-1.5 py-0.5 rounded-[4px] border border-[color:var(--line)]">
            Puternică
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 pt-1">
        <div className="h-1.5 bg-[color:var(--ok)] rounded-[1px]" />
        <div className="h-1.5 bg-[color:var(--ok)] rounded-[1px]" />
        <div className="h-1.5 bg-[color:var(--ok)] rounded-[1px]" />
      </div>

      <div className="flex items-center gap-2 text-[11px] text-[color:var(--ok)] font-semibold pt-1">
        <Check size={14} /> Criptare sigură în baza de date Supabase
      </div>
    </div>
  </div>
);

// 2. Avatar Profile Mockup
const MockAvatarUploader = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-4 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-4">
      <div className="relative">
        <div className="w-16 h-16 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold text-xl flex items-center justify-center border-2 border-[color:var(--rotary-blue)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)]">
          <span>AV</span>
        </div>
        <div className="absolute -bottom-1.5 -right-1.5 p-1 bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] rounded-[4px] shadow-xs">
          <Camera size={12} />
        </div>
      </div>
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Identitate Membru</span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
            Activ
          </span>
        </div>
        <p className="text-xs text-[color:var(--ink-soft)] mt-0.5 font-[family-name:var(--font-ui)]">
          Poza te face recunoscut la prezențe, acțiuni și pe proiecte.
        </p>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2 text-xs font-[family-name:var(--font-ui)] font-bold text-[color:var(--ink-soft)]">
      <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-2">
        <span>Apare în Profil</span>
      </div>
      <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-2">
        <span>Apare la Pontaj</span>
      </div>
    </div>
  </div>
);

// 3. Experience Mode Mockup
const MockExperienceSwitch = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] flex items-center justify-between">
      <div className="flex items-center gap-2 font-[family-name:var(--font-ui)] font-bold text-xs">
        <span className="px-3 py-1.5 bg-[color:var(--paper-card)] text-[color:var(--ink)] rounded-[4px] shadow-xs border border-[color:var(--line)] flex items-center gap-1.5">
Simplu (Easy)
        </span>
        <span className="px-3 py-1.5 text-[color:var(--ink-soft)] flex items-center gap-1.5">
Avansat
        </span>
      </div>
      <span className="text-[10px] font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">
        Comutator Header
      </span>
    </div>

    <div className="grid grid-cols-3 gap-2">
      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-center">
        <div className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Activitate</div>
        <div className="text-[10px] text-[color:var(--ink-soft)] mt-0.5">Prezență, Evenimente</div>
      </div>
      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-center">
        <div className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Comunitate</div>
        <div className="text-[10px] text-[color:var(--ink-soft)] mt-0.5">Știri, Sondaje, Kudos</div>
      </div>
      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-center">
        <div className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Finanțe</div>
        <div className="text-[10px] text-[color:var(--ink-soft)] mt-0.5">Cotizație, Chitanțe</div>
      </div>
    </div>
  </div>
);

// 4. Push Notifications Guide Mockup
const MockPushNotificationsGuide = () => {
  const [platform, setPlatform] = useState<'ios' | 'android' | 'pc'>('ios');

  return (
    <div className="space-y-3 font-[family-name:var(--font-ui)]">
      <div className="flex rounded-[4px] bg-[color:var(--paper)] p-1 border border-[color:var(--line)] font-[family-name:var(--font-ui)] text-xs font-bold">
        <button
          type="button"
          onClick={() => setPlatform('ios')}
          className={`flex-1 py-1.5 rounded-[4px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            platform === 'ios' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)]'
          }`}
        >
          <Smartphone size={13} /> iPhone (iOS)
        </button>
        <button
          type="button"
          onClick={() => setPlatform('android')}
          className={`flex-1 py-1.5 rounded-[4px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            platform === 'android' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)]'
          }`}
        >
          <Smartphone size={13} /> Android
        </button>
        <button
          type="button"
          onClick={() => setPlatform('pc')}
          className={`flex-1 py-1.5 rounded-[4px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            platform === 'pc' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)]'
          }`}
        >
          <Laptop size={13} /> PC / Mac
        </button>
      </div>

      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-xs text-[color:var(--ink)] leading-relaxed">
        {platform === 'ios' && (
          <div className="space-y-1.5">
            <div className="font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] flex items-center gap-1.5">
Safari pe iOS (Obligatoriu PWA):
            </div>
            <p>1. Deschide platforma în Safari.</p>
            <p>2. Apasă butonul de jos <strong>Share (Partajare ⎋)</strong>.</p>
            <p>3. Selectează <strong>„Adaugă la ecranul principal” (Add to Home Screen)</strong>.</p>
            <p>4. Deschide aplicația de pe ecran și apasă <strong>„Permite Notificările”</strong>.</p>
          </div>
        )}
        {platform === 'android' && (
          <div className="space-y-1.5">
            <div className="font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] flex items-center gap-1.5">
Google Chrome pe Android:
            </div>
            <p>1. Deschide platforma în Chrome.</p>
            <p>2. Apasă pe pop-up-ul <strong>„Instalează aplicația”</strong> sau din meniul cu 3 puncte (⋮).</p>
            <p>3. La promptul de sistem, apasă <strong>„Permite Notificările”</strong>.</p>
          </div>
        )}
        {platform === 'pc' && (
          <div className="space-y-1.5">
            <div className="font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] flex items-center gap-1.5">
Windows / macOS Desktop:
            </div>
            <p>1. Apasă pe clopoțelul de notificări din colțul de sus.</p>
            <p>2. În dialogul browserului (stânga sus), apasă <strong>„Permite / Allow”</strong>.</p>
            <p>3. Primești alerte native instant chiar dacă tab-ul este minimizat.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// 5. Theme Toggle Mockup
const MockThemeToggle = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="grid grid-cols-2 gap-3">
      <div className="p-3.5 rounded-[4px] bg-[color:var(--ink)] border border-[color:var(--ink)] text-[color:var(--paper)] flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <Moon size={16} />
          <span className="text-[10px] font-bold font-[family-name:var(--font-ui)] px-1.5 py-0.5 rounded-[4px] text-[color:var(--paper)] border border-[color:var(--paper)]">
            Recomandat
          </span>
        </div>
        <div className="text-xs font-bold font-[family-name:var(--font-ui)]">Dark Obsidian</div>
        <div className="text-[11px] opacity-80 mt-0.5">Contrast ridicat noaptea</div>
      </div>

      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] text-[color:var(--ink)] flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <Sun size={16} className="text-[color:var(--warn)]" />
          <span className="text-[10px] font-bold font-[family-name:var(--font-ui)] bg-[color:var(--paper)] px-1.5 py-0.5 rounded-[4px] text-[color:var(--ink-soft)] border border-[color:var(--line)]">
            Opțiune
          </span>
        </div>
        <div className="text-xs font-bold font-[family-name:var(--font-ui)]">Light Solar</div>
        <div className="text-[10px] text-[color:var(--ink-soft)] mt-0.5">Lizibilitate la soare</div>
      </div>
    </div>

    <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-xs text-[color:var(--ink-soft)] flex items-center gap-2">
      <Sparkles size={14} className="text-[color:var(--warn)] shrink-0" />
      <span>Schimbă oricând tema cu un singur click pe butonul Soare / Lună din header.</span>
    </div>
  </div>
);

// 6. Attendance & Excuses Mockup
const MockExcuseWorkflow = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="grid grid-cols-3 gap-2 text-center font-[family-name:var(--font-ui)] tabular-nums text-xs font-bold">
      <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)]">
        <div className="text-[10px] font-[family-name:var(--font-ui)] font-bold">Prezență</div>
        <div className="text-sm font-bold mt-0.5">+1 pct</div>
      </div>
      <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)]">
        <div className="text-[10px] font-[family-name:var(--font-ui)] font-bold">Nemotivată</div>
        <div className="text-sm font-bold mt-0.5">-2 pct</div>
      </div>
      <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
        <div className="text-[10px] font-[family-name:var(--font-ui)] font-bold">Motivată</div>
        <div className="text-sm font-bold mt-0.5">0 pct</div>
      </div>
    </div>

    <div className="p-3.5 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Cerere de Învoire / Motivare</span>
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
          În Așteptare
        </span>
      </div>
      <p className="text-xs text-[color:var(--ink-soft)]">
        Selectează ședința din tab-ul <strong>Prezență</strong>, scrie motivul și trimite înainte de începere!
      </p>
    </div>
  </div>
);

// 7. Committees Selection Mockup
const MockCommitteesSelect = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
      <div className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] mb-2">
        Alege 1-2 Preferințe din Profil:
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs font-[family-name:var(--font-ui)] font-semibold">
        <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] flex items-center justify-between">
          <span>PR & Social Media</span>
          <Check size={13} />
        </div>
        <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:var(--line)]">
          <span>Logistică / Salahori</span>
        </div>
        <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:var(--line)]">
          <span>Sponsori & Fonduri</span>
        </div>
        <div className="p-2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)] flex items-center justify-between">
          <span>Servicii Comunitare</span>
          <Check size={13} />
        </div>
      </div>
    </div>

    <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-xs text-[color:var(--warn)] flex items-center gap-2">
      <AlertTriangle size={15} className="shrink-0 text-[color:var(--warn)]" />
      <span><strong>Notă:</strong> Preferințele sunt orientative. Repartizarea finală se face în funcție de nevoile din teren.</span>
    </div>
  </div>
);

// 8. Digital Receipts Mockup
const MockDigitalReceipt = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-4 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Receipt size={16} className="text-[color:var(--rotary-blue)]" />
          <span className="text-xs font-bold font-[family-name:var(--font-ui)] text-[color:var(--rotary-blue)]">
            Chitanță Electronică #048
          </span>
        </div>
        <span className="text-xs font-bold font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ok)]">20.00 RON</span>
      </div>

      <div className="text-xs text-[color:var(--ink-soft)] leading-snug">
        Cotizație lunară achitată trezorierului · Înregistrată oficial în registru.
      </div>

      <div className="mt-3 pt-2.5 border-t border-[color:var(--line)] flex items-center justify-between text-xs">
        <span className="font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">Semnătură digitală valabilă</span>
        <span className="px-2.5 py-1 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold font-[family-name:var(--font-ui)] text-[10px] flex items-center gap-1">
          <Download size={11} /> PDF
        </span>
      </div>
    </div>

    <div className="text-xs text-[color:var(--ink-soft)] font-semibold text-center">
      Balanța ta și toate chitanțele PDF sunt disponibile oricând în <strong>Profilul Meu</strong>.
    </div>
  </div>
);

// 9. Volunteer Passport Mockup
const MockVolunteerPassport = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] flex items-center justify-between text-xs">
      <div>
        <div className="font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Pașaport Voluntar: Senior</div>
        <div className="text-[color:var(--ink-soft)] text-[11px]">Deblocat: „Voluntar de Fier” (100% prezență)</div>
      </div>
    </div>
  </div>
);

// 10. Initiatives & Polls Mockup
const MockInitiativesPolls = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">
          Proiect: Târg Caritabil de Crăciun
        </span>
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
          În Analiză
        </span>
      </div>
      <p className="text-xs text-[color:var(--ink-soft)]">
        Buget estimat: <strong>800 RON</strong> · Trimis cu numele tău pentru bonus de implicare!
      </p>
    </div>

    <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
      <div className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] mb-1.5">
        Sondaj Live: Unde ținem următorul Teambuilding?
      </div>
      <div className="space-y-1 text-xs">
        <div className="p-1.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] font-semibold flex items-center justify-between">
          <span>Cabana Munte (72% voturi)</span>
          <Check size={12} />
        </div>
      </div>
    </div>
  </div>
);

// 11. Community, News, Polls & Kudos Mockup
const MockCommunityKudos = () => (
  <div className="space-y-3 font-[family-name:var(--font-ui)]">
    <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold text-[color:var(--bad)] font-[family-name:var(--font-ui)]">
          Kudos primit: „Spirit de Echipă”
        </div>
        <div className="text-[11px] text-[color:var(--ink-soft)] truncate">
          „Mulțumim pentru sprijinul logistic excepțional la acțiunea de weekend!”
        </div>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2 text-xs font-[family-name:var(--font-ui)] font-bold text-[color:var(--ink)]">
      <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-2">
        <Megaphone size={14} className="text-[color:var(--rotary-blue)]" />
        <span>Știri cu Comentarii</span>
      </div>
      <div className="p-2.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center gap-2">
        <PieChart size={14} className="text-[color:var(--rotary-blue)]" />
        <span>Sondaje & Vot</span>
      </div>
    </div>
  </div>
);

/* ============================================================== */
/*  The 11 Comprehensive Steps Definition                         */
/* ============================================================== */

interface TutorialStepItem {
  id: string;
  section: string;
  title: string;
  subtitle: string;
  icon: any;
  accentLight: string;
  accentDark: string;
  iconColor: string;
  description: string;
  bullets: string[];
  tip?: string | null;
  mockup: React.FC;
  sidebarHighlight: string;
}

const MASTER_TUTORIAL_STEPS: TutorialStepItem[] = [
  {
    id: 'security_password',
    section: 'Critic — Pasul 1',
    title: 'Schimbă Parola URGENT',
    subtitle: 'Securizează-ți contul și protejează-ți datele personale',
    icon: KeyRound,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--bad)]',
    description: 'Parola cu care te-ai autentificat inițial este una temporară generată de club. Pentru securitatea voturilor, a ideilor tale și a chitanțelor financiare, setează o parolă proprie.',
    bullets: [
      'Mergi în Profilul Tău → Schimbare Parolă',
      'Alege o parolă sigură (minim 8 caractere)',
      'Parola ta este criptată ireversibil în baza de date Supabase',
      'Nu partaja parola cu nimeni altcineva',
    ],
    tip: 'După finalizarea acestui tutorial, primul lucru pe care trebuie să îl faci este să îți actualizezi parola din Profil!',
    mockup: MockPasswordSecurity,
    sidebarHighlight: 'Profilul Meu → Securitate',
  },
  {
    id: 'profile_avatar',
    section: 'Identitate',
    title: 'Poza de Profil & Avatar',
    subtitle: 'Fii ușor de recunoscut în club și la activități',
    icon: User,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'O poză reală de profil face experiența în comunitate mult mai prietenoasă și eficientă. Vei fi identificat rapid la pontaj și la coordonarea pe proiecte.',
    bullets: [
      'Încarcă o fotografie clară din secțiunea Profil',
      'Coordonatorii te identifică rapid la pontaj la evenimente',
      'Apare la comentarii pe Știri și în feed-ul de Kudos',
      'Te face ușor de recunoscut în echipă',
    ],
    tip: 'Poți actualiza oricând poza și biografia personală direct din Profil.',
    mockup: MockAvatarUploader,
    sidebarHighlight: 'Profilul Meu → Editează Avatar',
  },
  {
    id: 'easy_vs_advanced',
    section: 'Navigare',
    title: 'Modul Simplu (Easy Mode) vs Avansat',
    subtitle: 'O interfață compactă și aerisită pentru oricine',
    icon: Sliders,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--ok)]',
    description: 'În colțul din dreapta sus găsești comutatorul Simplu / Avansat. Poți alege modul de lucru care ți se potrivește cel mai bine.',
    bullets: [
      'Easy Mode: Grupează compact toate modulele în 3 Hub-uri principale (Activitate, Comunitate, Finanțe)',
      'Advanced Mode: Deschide meniul lateral extins cu fiecare pagină individuală',
      'Ai aceleași funcționalități complete în ambele moduri, dar într-un format mult mai compact',
    ],
    tip: 'Preferința ta este salvată automat pe dispozitiv.',
    mockup: MockExperienceSwitch,
    sidebarHighlight: 'Header Dreapta-Sus (Comutator)',
  },
  {
    id: 'push_notifications',
    section: 'Alerte & Conectivitate',
    title: 'Notificări Push (iOS, Android & PC)',
    subtitle: 'Află primul de ședințe, voturi, chitanțe și anunțuri',
    icon: BellRing,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'Pentru a nu rata ședințele importante și confirmările de participare, activează notificările push pe telefonul sau calculatorul tău.',
    bullets: [
      'iPhone/iOS: Partajare (Share) → „Adaugă la ecranul principal” → Deschide aplicația și acceptă notificările',
      'Android: Apasă „Instalează aplicația” sau permite notificările din Google Chrome',
      'PC/Mac: Apasă „Permite” la promptul browserului pentru alerte pe desktop',
    ],
    tip: 'Alertele includ: ședințe noi, termen cotizație, aprobare învoiri și aprecieri Kudos primite.',
    mockup: MockPushNotificationsGuide,
    sidebarHighlight: 'Clopoțel Notificări (Header)',
  },
  {
    id: 'dark_mode',
    section: 'Personalizare',
    title: 'Dark Mode & Confort Vizual',
    subtitle: 'Temă de noapte Obsidian cu contrast ridicat',
    icon: Moon,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--ink)]',
    description: 'Platforma este construită pentru confort vizual total. Poți comuta oricând între Dark Mode (Sleek Obsidian) și Light Mode.',
    bullets: [
      'Dark Mode: Design întunecat de înaltă precizie, optim pentru utilizare de seară',
      'Light Mode: Contrast alb curat, perfect pentru citit la lumina zilei',
      'Schimbare instantă cu un singur click pe butonul Soare/Lună din header',
    ],
    tip: 'Setarea se păstrează automat pe toate dispozitivele de pe care te autentifici.',
    mockup: MockThemeToggle,
    sidebarHighlight: 'Header, dreapta sus (Soare / Lună)',
  },
  {
    id: 'attendance_and_excuses',
    section: 'Obligații & Regulament',
    title: 'Prezențe, Rată & Învoiri',
    subtitle: 'Prezență · Învoire motivată · Absență nemotivată',
    icon: CheckCircle2,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'Prezența la ședințe și proiecte este motorul implicării tale în club. Fiecare activitate contează direct în orele tale de voluntariat.',
    bullets: [
      'Prezență Confirmată: ore validate în catalog',
      'Evidență exactă a implicării tale pe teren',
      'Absență Motivată: învoire înregistrată oficial',
      'Cum te învoiești: Mergi în Prezență, selectezi ședința, scrii motivul și trimiți cererea către Board înainte de începere',
    ],
    tip: 'Trimite cererea de motivare cât mai din timp pentru ca Board-ul să o poată analiza și aproba.',
    mockup: MockExcuseWorkflow,
    sidebarHighlight: 'Prezență & Învoiri',
  },
  {
    id: 'committees_assignment',
    section: 'Organizare',
    title: 'Comitete & Preferințe de Lucru',
    subtitle: 'Departamente operative și repartizare pe proiecte',
    icon: Target,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'Proiectele clubului funcționează prin departamente: PR & Media, Logistică/Salahori, Finanțe/Sponsori, Servicii Sociale, IT. Din Profil îți alegi domeniile preferate.',
    bullets: [
      'Alege 1-2 comitete favorite direct din Profilul Tău',
      'Preferințele sunt orientative și nu sunt garantate',
      'Coordonatorii de proiect repartizează echipele în funcție de nevoile din teren',
      'Orele de voluntariat se acumulează automat pe baza implicării',
    ],
    tip: 'Actualizează-ți abilitățile și comitetele preferate pentru ca liderii de proiect să știe unde excelezi!',
    mockup: MockCommitteesSelect,
    sidebarHighlight: 'Profil → Comitete & Abilități',
  },
  {
    id: 'finance_and_receipts',
    section: 'Finanțe Transparente',
    title: 'Cotizație & Chitanțe Digitale',
    subtitle: '20 RON/lună (din Oct. 2026) · Chitanță PDF semnată digital',
    icon: CreditCard,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'Fiecare membru activ datorează cotizația lunară (20 RON/lună începând cu octombrie 2026; 15 RON pentru lunile anterioare). Totul este 100% transparent și înregistrat electronic de trezorier.',
    bullets: [
      'Cotizație lunară: 20 RON / lună din Oct. 2026 (15 RON anterior, calculat din luna înscrierii)',
      'Chitanțe Electronice PDF: Primești chitanță automată cu serie și semnătură digitală autorizată',
      'Descărcare oricând: Toate chitanțele tale sunt păstrate în secțiunea Profil / Finanțe',
      'Plata se predă trezorierului clubului, care emite chitanța în platformă',
    ],
    tip: 'Poți achita mai multe luni în avans. Balanța ta se actualizează în timp real.',
    mockup: MockDigitalReceipt,
    sidebarHighlight: 'Profilul Meu → Finanțe & Chitanțe',
  },
  {
    id: 'passport_and_milestones',
    section: 'Merite & Progres',
    title: 'Pașaport Voluntar & Insigne',
    subtitle: 'Avansează în rang și deblochează milestone-uri',
    icon: Award,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--warn)]',
    description: 'Pașaportul măsoară parcursul și dedicarea ta în club, recunoscând efortul constant pe teren.',
    bullets: [
      'Ore Cumulate: Reflectă activitatea ta pe teren în cadrul Interact Camena',
      'Pașaportul de Voluntar: Avansează în rang (Recrut → Activ → Senior → Ambasador)',
      'Milestone-uri Speciale: Insigne pentru prezență 100%, ore de impact și cotizație la zi',
      'Recunoaștere: Statutul tău este vizibil în profilul personal',
    ],
    tip: 'Verifică insignele și rangul tău din pagina de Profil!',
    mockup: MockVolunteerPassport,
    sidebarHighlight: 'Profilul Meu',
  },
  {
    id: 'initiatives_and_polls',
    section: 'Implicare Directă',
    title: 'Idei Proiecte, Sugestii & Sondaje',
    subtitle: 'Vocea ta contează direct în deciziile clubului',
    icon: Lightbulb,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--rotary-blue)]',
    description: 'Platforma îți oferă instrumente complete pentru a propune proiecte noi și a participa la deciziile democratice ale clubului.',
    bullets: [
      'Propuneri de Proiecte: Propune acțiuni caritabile cu buget estimat și plan operațional',
      'Casetă de Sugestii: Trimite feedback către Board (opțiune anonimă sau publică cu numele tău)',
      'Sondaje Live: Votează direct în chestionarele oficiale ale clubului',
    ],
    tip: 'Propunerile publice aprobate contribuie direct la dezvoltarea proiectelor comunitare!',
    mockup: MockInitiativesPolls,
    sidebarHighlight: 'Idei Proiecte & Sugestii',
  },
  {
    id: 'community_and_kudos',
    section: 'Comunitate & Relații',
    title: 'Știri, Sondaje & Aprecieri (Kudos)',
    subtitle: 'Comunicare deschisă și recunoașterea meritelor colegilor',
    icon: Heart,
    accentLight: 'bg-[color:var(--paper)]',
    accentDark: '',
    iconColor: 'text-[color:var(--bad)]',
    description: 'Interact Camena este o familie unită. Rămâi conectat cu toți colegii prin spațiile dedicate de discuție și recunoaștere.',
    bullets: [
      'Știri Oficiale: Anunțurile Board-ului cu secțiune de reacții și comentarii',
      'Sondaje & Inițiative: Exprimă-ți votul democratic și propune proiecte pentru club',
      'Kudos & Aprecieri: Trimite insigne de mulțumire colegilor (Spirit de Echipă, Energie Pozitivă, Leadership)',
    ],
    tip: 'Un simplu Kudos poate schimba ziua unui coleg și întărește spiritul clubului!',
    mockup: MockCommunityKudos,
    sidebarHighlight: 'Comunitate (Știri, Sondaje, Kudos)',
  },
];

/* ============================================================== */
/*  Main Master Tutorial Component                                 */
/* ============================================================== */

export const PlatformTutorialModal: React.FC<PlatformTutorialModalProps> = ({
  isOpen,
  onClose,
  isMandatoryFirstTime = false,
  currentUser,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0);
      setDirection(1);
      setMaxVisitedStep(0);
    }
  }, [isOpen]);

  const goNext = useCallback(() => {
    if (currentStep < MASTER_TUTORIAL_STEPS.length - 1) {
      setDirection(1);
      setCurrentStep(p => {
        const next = p + 1;
        setMaxVisitedStep(m => Math.max(m, next));
        return next;
      });
    }
  }, [currentStep]);

  const goPrev = useCallback(() => {
    if (currentStep > 0) {
      setDirection(-1);
      setCurrentStep(p => p - 1);
    }
  }, [currentStep]);

  const handleFinish = () => {
    localStorage.setItem('tutorial_completed_v3', 'true');
    onClose();
  };

  const handleSkipIfAllowed = useCallback(() => {
    if (isMandatoryFirstTime) return; // Disallow skip on mandatory first time
    localStorage.setItem('tutorial_completed_v3', 'true');
    onClose();
  }, [isMandatoryFirstTime, onClose]);

  // Keyboard accessibility
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape' && !isMandatoryFirstTime) {
        handleSkipIfAllowed();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMandatoryFirstTime, handleSkipIfAllowed, goNext, goPrev]);

  const goToStep = (idx: number) => {
    if (isMandatoryFirstTime && idx > maxVisitedStep) return; // Cannot jump ahead on first mandatory onboarding
    setDirection(idx > currentStep ? 1 : -1);
    setCurrentStep(idx);
    setMaxVisitedStep(m => Math.max(m, idx));
  };

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const step = MASTER_TUTORIAL_STEPS[currentStep];
  const StepIcon = step.icon;
  const MockupComponent = step.mockup;
  const isLast = currentStep === MASTER_TUTORIAL_STEPS.length - 1;
  const progress = ((currentStep + 1) / MASTER_TUTORIAL_STEPS.length) * 100;

  const slideVariants = {
    enter: (d: number) => ({ x: d > 0 ? 60 : -60, opacity: 0, scale: 0.96 }),
    center: { x: 0, opacity: 1, scale: 1 },
    exit: (d: number) => ({ x: d > 0 ? -60 : 60, opacity: 0, scale: 0.96 }),
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center p-2 sm:p-4 font-[family-name:var(--font-ui)]">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-[#101D34]/80"
        onClick={() => {
          if (!isMandatoryFirstTime) handleSkipIfAllowed();
        }}
      />

      {/* Main Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 25 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 25 }}
        transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
        className="relative w-full max-w-4xl h-[92dvh] sm:h-[88vh] max-h-[760px] bg-[color:var(--paper-card)] rounded-[4px] border border-[color:var(--line)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] overflow-hidden flex flex-col font-[family-name:var(--font-ui)] z-10"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Gradient Progress bar */}
        <div className="h-1.5 bg-[color:var(--paper)] relative shrink-0">
          <motion.div
            className="h-full bg-[color:var(--rotary-blue)]"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          />
        </div>

        {/* Top Header */}
        <div className="px-5 sm:px-8 py-3.5 flex items-center justify-between shrink-0 border-b border-[color:var(--line)] bg-[color:var(--paper-card)] z-10 font-[family-name:var(--font-ui)]">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-[4px] bg-[color:var(--rotary-blue)] flex items-center justify-center shadow-xs shrink-0`}>
              <Compass size={18} className="text-[color:var(--paper-card)]" />
            </div>
            <div>
              <div className="flex items-center gap-2 font-[family-name:var(--font-ui)] flex-wrap">
                <span className="text-xs font-bold text-[color:var(--ink-soft)]">
                  Ghid Oficial Membri
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]">
                  {step.section}
                </span>
              </div>
              <div className="text-[11px] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                {currentUser?.name || currentUser?.nickname ? `Pentru: ${currentUser?.nickname || currentUser?.name} · ` : ''}Pasul {currentStep + 1} din {MASTER_TUTORIAL_STEPS.length} · {Math.round(progress)}% finalizat
              </div>
            </div>
          </div>

          {!isMandatoryFirstTime && (
            <button
              onClick={handleSkipIfAllowed}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-bold text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper)] transition-colors border border-transparent hover:border-[color:var(--line)] shrink-0 font-[family-name:var(--font-ui)] cursor-pointer"
            >
              Închide <X size={14} />
            </button>
          )}

          {isMandatoryFirstTime && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-[11px] font-bold text-[color:var(--warn)] font-[family-name:var(--font-ui)]">
              <ShieldCheck size={14} className="text-[color:var(--warn)]" />
              <span>Onboarding Inițial Obligatoriu</span>
            </div>
          )}
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-4 sm:py-5 overscroll-contain touch-pan-y font-[family-name:var(--font-ui)]" style={{ WebkitOverflowScrolling: 'touch' }}>
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step.id}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
            >
              {/* Title Section */}
              <div className="flex items-start gap-4 mb-5 font-[family-name:var(--font-ui)]">
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-[4px] bg-[color:var(--rotary-blue)] flex items-center justify-center shadow-xs shrink-0`}>
                  <StepIcon size={26} className="text-[color:var(--paper-card)]" />
                </div>
                <div className="min-w-0 pt-0.5">
                  <h2 className="text-xl sm:text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] tracking-tight leading-tight">
                    {step.title}
                  </h2>
                  <p className="text-xs sm:text-sm font-medium text-[color:var(--ink-soft)] mt-0.5 font-[family-name:var(--font-ui)]">
                    {step.subtitle}
                  </p>
                </div>
              </div>

              {/* Two-column Layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-7 font-[family-name:var(--font-ui)]">
                {/* Left details */}
                <div className="space-y-3 flex flex-col justify-start">
                  <p className="text-xs sm:text-sm text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)]">
                    {step.description}
                  </p>

                  {step.bullets && (
                    <ul className="space-y-1.5 pt-1">
                      {step.bullets.map((bullet, i) => (
                        <li
                          key={i}
                          className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] leading-snug flex items-start gap-2"
                        >
                          <span className="text-[color:var(--ink-soft)] shrink-0 mt-0.5">›</span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {step.tip && (
                    <div className={`p-3 rounded-[4px] ${step.accentLight} ${step.accentDark} border border-[color:var(--line)] font-[family-name:var(--font-ui)] mt-2`}>
                      <div className="flex items-start gap-2">
                        <Sparkles size={15} className={`${step.iconColor} shrink-0 mt-0.5`} />
                        <span className="text-xs font-medium text-[color:var(--ink)] leading-snug">
                          {step.tip}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1 font-[family-name:var(--font-ui)]">
                    <div className="w-2 h-2 rounded-[1px] bg-[color:var(--ok)]" />
                    <span className="text-xs font-bold text-[color:var(--ink-soft)]">
                      Unde găsești în platformă:{' '}
                      <span className="text-[color:var(--ink)] font-bold">{step.sidebarHighlight}</span>
                    </span>
                  </div>
                </div>

                {/* Right Interactive Mockup */}
                <div className="rounded-[4px] bg-[color:var(--paper)] dark:bg-white/[0.02] border border-[color:var(--line)] p-4 sm:p-5 overflow-hidden font-[family-name:var(--font-ui)] flex flex-col justify-center">
                  <div className="flex items-center justify-between gap-1.5 mb-3 border-b border-[color:var(--line)] pb-2">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-[1px] bg-[color:var(--bad)]" />
                      <div className="w-2 h-2 rounded-[1px] bg-[color:var(--warn)]" />
                      <div className="w-2 h-2 rounded-[1px] bg-[color:var(--ok)]" />
                    </div>
                    <span className="text-[10px] font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                      Exemplu Vizual
                    </span>
                  </div>
                  <MockupComponent />
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Modal Footer Controls */}
        <div className="px-5 sm:px-8 py-3 bg-[color:var(--paper)] border-t border-[color:var(--line)] flex items-center justify-between gap-3 shrink-0 h-16 z-10 font-[family-name:var(--font-ui)]">
          {/* Step Pill Indicators */}
          <div className="flex items-center gap-1 overflow-x-auto py-1 max-w-[45%] sm:max-w-none shrink-0">
            {MASTER_TUTORIAL_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToStep(idx)}
                disabled={isMandatoryFirstTime && idx > maxVisitedStep}
                className={`rounded-[1px] transition-all duration-150 ${
                  idx === currentStep
                    ? `w-5 sm:w-6 h-2 bg-[color:var(--rotary-blue)] shadow-xs`
                    : idx <= maxVisitedStep
                    ? 'w-2 h-2 bg-[color:var(--ink-soft)] cursor-pointer'
                    : 'w-2 h-2 bg-[color:var(--line)] opacity-50 cursor-not-allowed'
                }`}
                title={MASTER_TUTORIAL_STEPS[idx].title}
              />
            ))}
          </div>

          {/* Navigation Action Buttons */}
          <div className="flex items-center gap-2 shrink-0 font-[family-name:var(--font-ui)]">
            <button
              type="button"
              onClick={goPrev}
              disabled={currentStep === 0}
              className={`px-3 py-2 rounded-[4px] border border-[color:var(--line)] text-[color:var(--ink-soft)] text-xs font-bold hover:bg-[color:var(--paper)] transition-all flex items-center justify-center gap-1 min-w-[70px] sm:min-w-[85px] ${
                currentStep === 0 ? 'invisible pointer-events-none opacity-0' : 'opacity-100 cursor-pointer'
              }`}
            >
              <ChevronLeft size={14} /> <span>Înapoi</span>
            </button>

            {isLast ? (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleFinish}
                className="px-5 py-2 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all min-w-[140px] sm:min-w-[170px] cursor-pointer font-[family-name:var(--font-ui)]"
              >
                <Sparkles size={15} /> <span>Finalizează & Intră </span>
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={goNext}
                className="px-5 py-2 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all min-w-[130px] sm:min-w-[160px] cursor-pointer font-[family-name:var(--font-ui)]"
              >
                <span>Următorul</span> <ChevronRight size={15} />
              </motion.button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
