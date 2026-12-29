"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/** Respect the user's OS "reduce motion" preference for all framer-motion animations. */
export default function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
