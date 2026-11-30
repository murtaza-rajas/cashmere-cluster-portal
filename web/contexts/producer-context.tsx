"use client";

import { createContext, useContext } from "react";
import type { Producer } from "@/lib/producer-api";

interface ProducerContextValue {
  producer: Producer;
  setProducer: (producer: Producer) => void;
}

const ProducerContext = createContext<ProducerContextValue | null>(null);

export function ProducerProvider({
  producer,
  onProducerChange,
  children,
}: {
  producer: Producer;
  onProducerChange: (producer: Producer) => void;
  children: React.ReactNode;
}) {
  return (
    <ProducerContext.Provider value={{ producer, setProducer: onProducerChange }}>{children}</ProducerContext.Provider>
  );
}

/** Only valid inside app/producer/layout.tsx, which loads the producer first. */
export function useProducer(): ProducerContextValue {
  const value = useContext(ProducerContext);
  if (!value) throw new Error("useProducer() called outside app/producer — no producer in context");
  return value;
}
