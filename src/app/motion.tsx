import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/** Motion tokens shared by every animated component (see ecc:motion-foundations). */
export const motionTokens = {
  duration: { instant: 0.08, fast: 0.18, normal: 0.35, slow: 0.6, crawl: 1.0 },
  easing: { smooth: [0.22, 1, 0.36, 1] as [number, number, number, number], sharp: [0.4, 0, 0.2, 1] as [number, number, number, number] },
  distance: { xs: 4, sm: 8, md: 16, lg: 24, xl: 48 },
};

export const springs = {
  snappy: { type: 'spring' as const, stiffness: 300, damping: 30 },
  gentle: { type: 'spring' as const, stiffness: 120, damping: 14 },
  instant: { type: 'spring' as const, stiffness: 600, damping: 35 },
};

/** Fades and lifts its children once when they scroll into view. Opacity-only when reduced motion is requested. */
export function Reveal({ children, delay = 0, y = motionTokens.distance.lg, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: reduce ? motionTokens.duration.fast : motionTokens.duration.slow, ease: motionTokens.easing.smooth, delay: reduce ? 0 : delay }}
    >
      {children}
    </motion.div>
  );
}
