import { videoEmbed } from "../lib/videoEmbed";
import { External, Section } from "./AdminUi";

/** The builder's demo video, playable in place when the host allows it. */
export function AdminVideo({ url, title }: { url: string; title: string }) {
  const embed = videoEmbed(url);
  return (
    <Section title="Demo video">
      {embed?.kind === "iframe" ? (
        // YouTube refuses to play without a referrer.
        <iframe
          className="adm-video"
          src={embed.src}
          title={`Demo video of ${title}`}
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : embed ? (
        <video className="adm-video" src={embed.src} controls preload="metadata" aria-label={`Demo video of ${title}`} />
      ) : null}
      <p className="adm-secondary">
        {embed ? "Not playing? " : "This link can't play here. "}
        <External href={url}>Watch the video in a new tab</External>
      </p>
    </Section>
  );
}
