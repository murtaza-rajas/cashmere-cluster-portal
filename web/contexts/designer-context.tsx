"use client";

import { createContext, useContext } from "react";
import type { Designer } from "@/lib/designer-api";

interface DesignerContextValue {
  designer: Designer;
  setDesigner: (designer: Designer) => void;
}

const DesignerContext = createContext<DesignerContextValue | null>(null);

export function DesignerProvider({
  designer,
  onDesignerChange,
  children,
}: {
  designer: Designer;
  onDesignerChange: (designer: Designer) => void;
  children: React.ReactNode;
}) {
  return (
    <DesignerContext.Provider value={{ designer, setDesigner: onDesignerChange }}>{children}</DesignerContext.Provider>
  );
}

function useDesignerContext(): DesignerContextValue {
  const value = useContext(DesignerContext);
  if (!value) throw new Error("useDesigner() called outside app/designer — no designer in context");
  return value;
}

/** Only valid inside app/designer/layout.tsx, which loads the designer first. */
export function useDesigner(): Designer {
  return useDesignerContext().designer;
}

export function useSetDesigner(): (designer: Designer) => void {
  return useDesignerContext().setDesigner;
}
