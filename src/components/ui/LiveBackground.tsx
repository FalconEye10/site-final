interface LiveBackgroundProps {
  /** Kept for API compatibility; the backdrop is no longer tinted or animated. */
  themeColor: string;
}

/**
 * Static paper/ink backdrop. Formerly animated floating orbs that followed
 * the cursor; the direction (docs/design/DESIGN_DIRECTION.md) rules out
 * atmospheric glow and motion, so this renders a flat surface only.
 */
export const LiveBackground = (props: LiveBackgroundProps) => {
  void props; // accent props are accepted but no longer rendered
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#FAF5E9] dark:bg-[#0D1526]"
    />
  );
};
