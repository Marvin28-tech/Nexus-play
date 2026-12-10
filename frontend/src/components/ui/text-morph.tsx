import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export interface TextMorphProps {
  words: string[];
  intervalMs?: number;
  className?: string;
  wordClassName?: string;
}

/**
 * Smooth fluid text-morph component powered by Framer Motion:
 * cross-dissolves successive words with soft Gaussian blur, scale,
 * and subtle vertical motion while respecting reduced-motion settings.
 */
export const TextMorph: React.FC<TextMorphProps> = ({
  words,
  intervalMs = 2600,
  className = '',
  wordClassName = '',
}) => {
  const [index, setIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (words.length <= 1 || prefersReducedMotion) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [words.length, intervalMs, prefersReducedMotion]);

  if (!words.length) return null;
  const currentWord = words[index % words.length];

  if (prefersReducedMotion) {
    return <span className={`inline-block ${wordClassName}`}>{words[0]}</span>;
  }

  return (
    <motion.span
      layout
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className={`relative inline-grid align-baseline overflow-visible ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={currentWord}
          initial={{
            opacity: 0,
            filter: 'blur(10px)',
            scale: 0.92,
            y: 8,
          }}
          animate={{
            opacity: 1,
            filter: 'blur(0px)',
            scale: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
            filter: 'blur(10px)',
            scale: 1.06,
            y: -8,
          }}
          transition={{
            duration: 0.55,
            ease: [0.22, 1, 0.36, 1],
          }}
          className={`col-start-1 row-start-1 inline-block whitespace-nowrap ${wordClassName}`}
        >
          {currentWord}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
};
