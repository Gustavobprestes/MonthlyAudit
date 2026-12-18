import type { Transition, Variants } from "framer-motion";

export const SOFTLAN_EASE = [0.22, 1, 0.36, 1] as const;

export const SOFTLAN_SPRING: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 28,
  mass: 1.05,
};

export const SOFTLAN_SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 30,
  mass: 0.9,
};

/** Transição padrão entre abas/páginas com delay perceptível e pouso suave */
export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 14 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      delay: 0.09,
      duration: 0.46,
      ease: SOFTLAN_EASE,
      when: "beforeChildren",
      staggerChildren: 0.07,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.22, ease: SOFTLAN_EASE },
  },
};

/** Abertura e fechamento padrão de popovers, selects e pickers */
export const inputPopoverVariants: Variants = {
  initial: { opacity: 0, y: 4, scale: 0.96 },
  animate: {
    opacity: 1,
    y: 8,
    scale: 1,
    transition: {
      delay: 0.04,
      duration: 0.3,
      ease: SOFTLAN_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: 4,
    scale: 0.97,
    transition: { duration: 0.18, ease: SOFTLAN_EASE },
  },
};

/** Modais centrados com entrada cadenciada após o backdrop */
export const modalBackdropVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.28, ease: SOFTLAN_EASE } },
  exit: { opacity: 0, transition: { duration: 0.2, ease: SOFTLAN_EASE } },
};

export const modalPanelVariants: Variants = {
  initial: { opacity: 0, scale: 0.95, y: 16 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      ...SOFTLAN_SPRING,
      delay: 0.06,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 10,
    transition: { duration: 0.2, ease: SOFTLAN_EASE },
  },
};

/** Variantes reutilizáveis para grades e cards em cascata perceptível */
export const staggerGridVariants: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      delayChildren: 0.1,
      staggerChildren: 0.075,
    },
  },
};

export const staggerCardVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, ease: SOFTLAN_EASE },
  },
};