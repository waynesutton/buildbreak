import { ExternalLink } from "lucide-react";

// Redirects to the Convex Discord server page, not a channel, so the copy
// around these links has to name the hackathon channel.
const COMMUNITY_URL = "https://www.convex.dev/community";

/** Navbar link, styled by whichever nav it sits in. */
export function CommunityNavLink({ className }: { className: string }) {
  return (
    <a
      href={COMMUNITY_URL}
      className={className + " community-nav-link"}
      target="_blank"
      rel="noreferrer"
    >
      Community
      <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}

export function JoinDiscordLink() {
  return (
    <a href={COMMUNITY_URL} className="community-join" target="_blank" rel="noreferrer">
      Join the Discord
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

/** Slim bar above the gallery week tabs. */
export function CommunityBar() {
  return (
    <section className="community-bar" aria-label="Builder community">
      <p>Connect with other builders in the Convex Discord, hackathon channel.</p>
      <JoinDiscordLink />
    </section>
  );
}
