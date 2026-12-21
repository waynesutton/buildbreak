import { useQuery } from "convex/react";
import { LoadingLine, ProjectCard, SubPage, XLink, weekLabel } from "./GalleryPages";
import { profileByUsernameRef, type PublicProfile } from "../lib/convexApi";

interface PublicProfilePageProps {
  username: string;
  convexConnected: boolean;
}

/** Public builder page at /profile/<username>: who they are, where to find them, what shipped. */
export function PublicProfilePage({ username, convexConnected }: PublicProfilePageProps) {
  const profile = useQuery(profileByUsernameRef, convexConnected ? { username } : "skip");
  const title = profile ? profile.name : profile === null ? "Profile not found" : "Profile";
  return (
    <SubPage
      title={title}
      heading={profile ? <ProfileHeading profile={profile} /> : undefined}
      convexConnected={convexConnected}
    >
      {profile === undefined ? (
        <LoadingLine />
      ) : profile === null ? (
        <div className="gallery-empty">
          <p className="gallery-empty-copy">
            Nobody has buildbreak.sh/profile/<wbr />{username} yet.
          </p>
          <a className="auth-button auth-button-primary" href="/gallery">
            Browse the gallery
          </a>
        </div>
      ) : (
        <ProfileProjects profile={profile} />
      )}
    </SubPage>
  );
}

function ProfileHeading({ profile }: { profile: PublicProfile }) {
  return (
    <header className="profile-hero">
      <img
        className="profile-avatar"
        src={profile.avatarUrl ?? "/favicon.svg"}
        alt=""
        width={64}
        height={64}
        referrerPolicy="no-referrer"
      />
      <div className="profile-hero-text">
        <h1 className="sub-title">{profile.name}</h1>
        <p className="profile-path">buildbreak.sh/profile/<wbr />{profile.username}</p>
        <p className="profile-links">
          {profile.githubLogin ? (
            <a
              className="handle-link"
              href={"https://github.com/" + profile.githubLogin}
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
          ) : null}
          {profile.xHandle ? <XLink handle={profile.xHandle} /> : null}
          {profile.linkedinUrl ? (
            <a className="handle-link" href={profile.linkedinUrl} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
          ) : null}
          {profile.isMe ? (
            <a className="profile-edit" href="/profile">
              Edit profile
            </a>
          ) : null}
        </p>
      </div>
    </header>
  );
}

function ProfileProjects({ profile }: { profile: PublicProfile }) {
  const count = profile.projects.length;
  return (
    <section className="profile-projects" aria-labelledby="profile-projects-title">
      <h2 className="profile-section-title" id="profile-projects-title">
        {count === 0
          ? "No projects in the gallery yet"
          : count === 1
            ? "1 project in the gallery"
            : count + " projects in the gallery"}
      </h2>
      {count > 0 ? (
        <ul className="gallery-grid profile-grid">
          {profile.projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              eyebrow={weekLabel(project.weekId)}
              byline={
                project.teammateName ? (
                  <p className="gallery-card-by">
                    <span>
                      With {project.teammateName}
                      {project.teammate ? <> <XLink handle={project.teammate} /></> : null}
                    </span>
                  </p>
                ) : undefined
              }
            />
          ))}
        </ul>
      ) : profile.isMe ? (
        <p className="sub-empty">
          Projects show up here once they're approved for the gallery.{" "}
          <a className="builder-link" href="/submit">Submit this week's app</a>
        </p>
      ) : null}
    </section>
  );
}
