import React from 'react';
import { MAINTENANCE_INFO } from '../../config/maintenance';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--paper-card)]';

export const MaintenanceScreen: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const { title, subtitle, message, notice, contactEmail } = MAINTENANCE_INFO;

  return (
    // Tablă de culoare fixă; foaia prinsă pe ea urmează variabilele de temă. Pe ecrane scurte se derulează.
    <main className="fixed inset-0 z-[9999999] overflow-y-auto bg-[#101D34] font-[family-name:var(--font-ui)] dark:bg-[#0A1120]">
      <div className="flex min-h-full p-5 sm:p-8">
        {/* m-auto centrează foaia fără să taie partea de sus când ecranul e mai scund decât ea */}
        <div className="o-paper m-auto w-full max-w-lg px-6 pb-6 pt-10 sm:px-9 sm:pb-8">
          <span className="o-tape" aria-hidden="true" />

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-4">
            <img
              src="/logo.png"
              alt="Interact Camena Logo"
              className="block h-10 w-auto max-w-[200px] object-contain"
            />
            <span className="o-stamp o-stamp--gold" style={{ fontSize: '1.2rem' }}>
              Mentenanță
            </span>
          </div>

          <div className="mt-6">
            {title && (
              <h1 className="font-[family-name:var(--font-display)] text-[1.75rem] font-semibold leading-[1.1] text-[color:var(--ink)] sm:text-[2.5rem]">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="mt-3 text-xl font-semibold leading-snug text-[color:var(--ink)]">{subtitle}</p>
            )}
            {message && (
              <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-soft)]">{message}</p>
            )}
          </div>

          {notice && (
            <p className="mt-5 border-t border-[color:var(--line)] pt-5 text-base leading-relaxed text-[color:var(--ink)]">
              {notice}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-1 border-t border-[color:var(--line)] pt-4 text-sm text-[color:var(--ink-soft)] sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span>&copy; {currentYear} Interact Camena Piatra-Neamț</span>
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className={`inline-flex min-h-[40px] items-center break-all rounded-[4px] font-semibold text-[color:var(--rotary-blue)] underline underline-offset-2 hover:text-[color:var(--ink)] ${FOCUS_RING}`}
              >
                {contactEmail}
              </a>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
