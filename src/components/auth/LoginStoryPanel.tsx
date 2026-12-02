import { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

interface StorySlide {
  id: string;
  tabLabel: string;
  headline: string;
  lead: string;
  /** Când e true, `details` e o listă numerotată (testul celor patru întrebări), nu o listă de fapte. */
  ordered?: boolean;
  details: { label: string; value: string }[];
}

// Doar fapte care apar deja în platformă sau în paginile legale.
const STORY_SLIDES: StorySlide[] = [
  {
    id: 'four-way-test',
    tabLabel: 'Principii',
    headline: 'Testul celor patru întrebări',
    lead: 'Dintre lucrurile pe care le gândim, le spunem sau le întreprindem în comunitate:',
    ordered: true,
    details: [
      { label: 'I', value: 'Este oare adevărat?' },
      { label: 'II', value: 'Este loial și corect pentru toți?' },
      { label: 'III', value: 'Va consolida bunăvoința și buna înțelegere?' },
      { label: 'IV', value: 'Va fi în folosul tuturor celor interesați?' },
    ],
  },
  {
    id: 'service-above-self',
    tabLabel: 'Misiune',
    headline: 'Service Above Self',
    lead: 'A servi mai presus de sine. Tinerii voluntari din Piatra-Neamț lucrează pentru binele comun.',
    details: [
      { label: 'Rețea', value: 'District 2241, România și Republica Moldova' },
      { label: 'Sponsor', value: 'Rotary Club Camena Piatra-Neamț' },
    ],
  },
  {
    id: 'transparency',
    tabLabel: 'Transparență',
    headline: 'Evidență clară',
    lead: 'Prezențele, orele de voluntariat și cotizațiile sunt trecute în platformă. Le vezi în contul tău.',
    details: [
      { label: 'Cotizație', value: '20 RON pe lună, din octombrie 2026' },
      { label: 'Chitanță', value: 'PDF semnat digital' },
    ],
  },
];

const CYCLE_INTERVAL = 8500;

// Panoul e o tablă de culoare fixă (cerneală), în ambele moduri. Culorile de pe tablă nu urmează
// variabilele care se inversează în .dark; foaia prinsă pe tablă le urmează.
const BOARD_RULE = 'border-[rgba(250,245,233,0.16)]';

export function LoginStoryPanel() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;

  // Auto-advance only when motion is allowed and the user is not interacting with the panel.
  const isCycling = !reduceMotion && !userPaused && !isHovered && !isFocused;

  useEffect(() => {
    if (!isCycling) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % STORY_SLIDES.length);
    }, CYCLE_INTERVAL);
    return () => clearInterval(timer);
  }, [isCycling]);

  const slide = STORY_SLIDES[currentIndex];

  return (
    <aside
      aria-label="Despre club"
      className="relative flex h-full w-full flex-col gap-8 bg-[#101D34] px-5 py-6 text-[#FAF5E9] dark:bg-[#0A1120] sm:px-8 sm:py-8 lg:px-12 lg:py-10 md:border-r md:border-[color:var(--line)] font-[family-name:var(--font-ui)]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsFocused(false);
      }}
    >
      {/* Antet: emblema Rotary (semnul clubului) și numele */}
      <div className={`flex shrink-0 items-center gap-2 border-b pb-5 ${BOARD_RULE}`}>
        <motion.img
          src="/rotary-gear-gold.png"
          alt="Emblema Rotary International"
          width={1024}
          height={576}
          className="-mx-6 block h-auto w-[150px] shrink-0 object-contain sm:-mx-7 sm:w-[176px]"
          style={{ transformOrigin: '52.3% 50.2%' }}
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={
            reduceMotion
              ? undefined
              : {
                  duration: 75,
                  repeat: Infinity,
                  ease: 'linear',
                }
          }
        />
        <div className="min-w-0">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold leading-tight text-[#FAF5E9]">
            Interact Camena
          </h2>
          <p className="mt-0.5 text-sm text-[#C3CADA]">Piatra-Neamț · Rotary District 2241</p>
        </div>
      </div>

      {/* Foaia prinsă pe tablă */}
      <div className="my-auto w-full max-w-[34rem]">
        <div className="o-paper px-6 pb-6 pt-9 sm:px-8 sm:pb-8" aria-live={isCycling ? 'off' : 'polite'}>
          <span className="o-staple" aria-hidden="true" />
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.id}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.2, ease: 'easeOut' }}
            >
              <h3 className="font-[family-name:var(--font-display)] text-[1.75rem] font-semibold leading-[1.15] text-[color:var(--ink)]">
                {slide.headline}
              </h3>
              <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-soft)]">{slide.lead}</p>

              {slide.ordered ? (
                <ol role="list" className="mt-5 list-none">
                  {slide.details.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-baseline gap-4 border-t border-[color:var(--line)] py-3"
                    >
                      {/* <b>, nu <span>: styles.css impune fontul de interfață pe span-urile din .login-shell */}
                      <b
                        aria-hidden="true"
                        className="w-9 shrink-0 font-[family-name:var(--font-display)] text-xl font-semibold text-[color:var(--rotary-blue)]"
                      >
                        {item.label}
                      </b>
                      <span className="text-base text-[color:var(--ink)]">{item.value}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <dl className="mt-5">
                  {slide.details.map((item) => (
                    <div
                      key={item.label}
                      className="grid grid-cols-1 gap-x-4 gap-y-0.5 border-t border-[color:var(--line)] py-3 sm:grid-cols-[6rem_1fr]"
                    >
                      <dt className="text-sm font-semibold text-[color:var(--ink-soft)]">{item.label}</dt>
                      <dd className="text-base text-[color:var(--ink)]">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Subsol interactiv */}
      <div
        className={`flex shrink-0 flex-col justify-between gap-3 border-t pt-4 lg:flex-row lg:items-center ${BOARD_RULE}`}
      >
        <div role="group" aria-label="Alege secțiunea" className="flex flex-wrap items-center gap-x-1">
          {STORY_SLIDES.map((s, idx) => {
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-pressed={isCurrent}
                className={`min-h-[40px] cursor-pointer rounded-[4px] px-3 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8DB4F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101D34] dark:focus-visible:ring-offset-[#0A1120] motion-reduce:transition-none ${
                  isCurrent
                    ? 'font-semibold text-[#FAF5E9] shadow-[inset_0_-2px_0_#8DB4F0]'
                    : 'font-medium text-[#C3CADA] hover:text-[#FAF5E9]'
                }`}
                title={s.headline}
              >
                {s.tabLabel}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {!reduceMotion && (
            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              aria-pressed={userPaused}
              className="min-h-[40px] cursor-pointer rounded-[4px] border border-[rgba(250,245,233,0.45)] px-3.5 text-sm font-semibold text-[#FAF5E9] transition-colors duration-150 hover:bg-[rgba(250,245,233,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8DB4F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101D34] dark:focus-visible:ring-offset-[#0A1120] motion-reduce:transition-none"
            >
              {userPaused ? 'Redă' : 'Pauză'}
            </button>
          )}
          <span className="whitespace-nowrap text-sm text-[#C3CADA]">Mandat 2026–2027</span>
        </div>
      </div>
    </aside>
  );
}
