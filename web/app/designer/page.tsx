"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDesigner } from "@/contexts/designer-context";
import { isApprovedDesigner } from "@/lib/designer-api";

// The Designer Hub's front door: approved designers go to their designs,
// applicants to their application status.
export default function DesignerIndexPage() {
  const designer = useDesigner();
  const router = useRouter();
  const target = isApprovedDesigner(designer) ? "/designer/designs" : "/designer/application";
  useEffect(() => {
    router.replace(target);
  }, [router, target]);
  return null;
}
