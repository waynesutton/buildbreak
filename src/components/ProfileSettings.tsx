import { type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { myProfileRef, updateMyProfileRef, type MyProfileSettings } from "../lib/convexApi";

/** Public profile form on /profile: profile URL, X and LinkedIn. */
export function ProfileSettings() {
  const settings = useQuery(myProfileRef, {});
  if (settings === undefined || settings === null) return null;
  return <ProfileSettingsForm settings={settings} />;
}

function ProfileSettingsForm({ settings }: { settings: MyProfileSettings }) {
  const update = useMutation(updateMyProfileRef);
  const [username, setUsername] = useState(settings.username ?? "");
  // Prefill from the latest submission so builders don't retype links. Nothing is public
  // until they press Save.
  const [xHandle, setXHandle] = useState(settings.xHandle ?? settings.suggestedXHandle ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(
    settings.linkedinUrl ?? settings.suggestedLinkedinUrl ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(false);
  }, [username, xHandle, linkedinUrl]);

  const publicPath = settings.username ? "/profile/" + settings.username : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await update({
        username,
        xHandle: xHandle.trim() || undefined,
        linkedinUrl: linkedinUrl.trim() || undefined,
      });
      if (result.status === "error") setError(result.message);
      else setSaved(true);
    } catch (cause) {
      console.error("Profile save failed:", cause);
      setError("Couldn't save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="signup-card profile-settings" onSubmit={handleSubmit} noValidate>
      <div className="signup-header">
        <h2 className="signup-title">Public profile</h2>
        {publicPath ? (
          <a className="builder-link" href={publicPath}>
            View profile
          </a>
        ) : null}
      </div>
      <p className="submit-note">
        Anyone can see your name, links and the projects that made the gallery. Entries in
        review stay private.
      </p>

      <div className="field-group">
        <label className="field-label" htmlFor="profile-username">Profile URL</label>
        <div className="url-field">
          <span className="url-field-prefix" aria-hidden="true">buildbreak.sh/profile/</span>
          <input
            id="profile-username"
            className="url-field-input"
            type="text"
            maxLength={39}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            required
          />
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="profile-x">X handle</label>
        <div className="field-input-wrap">
          <span className="field-prefix" aria-hidden="true">@</span>
          <input
            id="profile-x"
            className="field-input has-prefix"
            type="text"
            maxLength={60}
            autoComplete="off"
            value={xHandle}
            onChange={(e) => setXHandle(e.target.value.replace(/^@+/, ""))}
          />
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="profile-linkedin">LinkedIn profile</label>
        <input
          id="profile-linkedin"
          className="field-input"
          type="url"
          inputMode="url"
          maxLength={200}
          placeholder="https://www.linkedin.com/in/you"
          value={linkedinUrl}
          onChange={(e) => setLinkedinUrl(e.target.value)}
        />
      </div>

      {error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : null}
      {saved ? (
        <p className="submit-saved" role="status">Saved. Your profile is up to date.</p>
      ) : null}

      <button type="submit" className="submit-button" disabled={saving}>
        {saving ? "Saving..." : "Save profile _"}
      </button>
    </form>
  );
}
