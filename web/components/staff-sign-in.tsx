"use client";

import { requestStaffEmailCode, verifyStaffEmailCode } from "@/lib/api";
import { EmailCodeSignIn } from "@/components/email-code-sign-in";

// Admin sign-in: a 6-digit code emailed to the staff member's address.
export function StaffSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  return (
    <EmailCodeSignIn
      title="Admin sign-in"
      subtitle="Cashmere Lovers’ Club staff"
      emailLabel="Work email address"
      requestCode={requestStaffEmailCode}
      verifyCode={verifyStaffEmailCode}
      onSignedIn={onSignedIn}
    />
  );
}
