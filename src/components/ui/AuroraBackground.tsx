interface AuroraBackgroundProps {
  /** 2-3 hex colors for the current section's accent. Kept for API
   *  compatibility; the backdrop no longer tints by section. */
  colors: string[];
}

/**
 * Calm, static backdrop for the admin shell: flat paper (light) or ink
 * (dark) from --adm-bg, plus an almost invisible paper grain. No glow,
 * no grid, no vignette, no motion (docs/design/DESIGN_DIRECTION.md).
 */
export const AuroraBackground = (props: AuroraBackgroundProps) => {
  void props; // accent props are accepted but no longer rendered
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none"
      style={{ background: 'var(--adm-bg, #FAF5E9)' }}
    >
      {/* Fine paper grain (CSS only, ~3% opacity) */}
      <div className="adm-aurora-grain absolute inset-0" />
    </div>
  );
};
