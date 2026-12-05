/* eslint-disable @next/next/no-img-element */
import { AtSign, Globe, MapPin, UserRound } from "lucide-react";
import type { PublicProfile } from "@/lib/designer-api";

function websiteHref(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function instagramHandle(value: string) {
  return value.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/$/, "");
}

// A designer's public profile, exactly as members will see it. Used for the
// designer's own preview, for DCC Admin's approval view, and on the public
// page. Shows only what's in the profile object — never anything else.
export function DesignerProfileCard({ profile, compact = false }: { profile: PublicProfile; compact?: boolean }) {
  const handle = profile.instagram ? instagramHandle(profile.instagram) : null;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div
        className={`relative shrink-0 overflow-hidden rounded-2xl bg-cashmere-sidebar ${
          compact ? "h-20 w-20" : "h-28 w-28"
        }`}
      >
        {profile.photoUrl ? (
          <img src={profile.photoUrl} alt={profile.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-cashmere-text-muted">
            <UserRound size={compact ? 28 : 36} strokeWidth={1.25} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-serif tracking-tight text-cashmere-text ${compact ? "text-xl" : "text-2xl"}`}>
          {profile.studioName || profile.name}
        </p>
        {profile.studioName && profile.studioName !== profile.name && (
          <p className="text-sm text-cashmere-text-muted">{profile.name}</p>
        )}
        {profile.designFocus && (
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-cashmere-accent-dark">{profile.designFocus}</p>
        )}
        {profile.bio && (
          <p className={`mt-3 whitespace-pre-line break-words text-sm text-cashmere-text ${compact ? "line-clamp-4" : ""}`}>
            {profile.bio}
          </p>
        )}
        {(profile.country || profile.website || handle) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-cashmere-text-muted">
            {profile.country && (
              <span className="flex items-center gap-1.5">
                <MapPin size={14} /> {profile.country}
              </span>
            )}
            {profile.website && (
              <a
                href={websiteHref(profile.website)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="flex items-center gap-1.5 underline underline-offset-2 hover:text-cashmere-text"
              >
                <Globe size={14} /> {profile.website.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
              </a>
            )}
            {handle && (
              <a
                href={`https://instagram.com/${encodeURIComponent(handle)}`}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="flex items-center gap-1.5 underline underline-offset-2 hover:text-cashmere-text"
              >
                <AtSign size={14} /> {handle}
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
