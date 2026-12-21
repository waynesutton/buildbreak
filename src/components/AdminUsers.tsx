import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { adminListUsersRef, adminSetAdminRef, type AdminUser } from "../lib/convexApi";
import { Button, Empty, ErrorText, formatDate, Loading, PageBar, plural, SearchField, Segmented, useRun } from "./AdminUi";

function summary(users: Array<AdminUser> | undefined, term: string, adminsOnly: boolean, canManage: boolean) {
  if (!users) return term ? "Searching…" : "Loading users…";
  const count = plural(users.length, adminsOnly ? "admin" : "user");
  if (term) return `${count} found.`;
  if (adminsOnly) return `Showing ${count}.`;
  const admins = plural(users.filter((user) => user.isAdmin).length, "admin");
  return `Showing ${count}, ${admins}. ${
    canManage ? "Judges sign in once, then you make them an admin." : "Only a super admin can change access."
  }`;
}

export function AdminUsers({ canManage }: { canManage: boolean }) {
  const [adminsOnly, setAdminsOnly] = useState(false);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const term = input.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term), 200);
    return () => clearTimeout(timer);
  }, [term]);

  // Hide stale role controls while the next lookup is pending.
  const users = useQuery(adminListUsersRef, term !== search ? "skip" : { search, adminsOnly });
  const setAdmin = useMutation(adminSetAdminRef);
  const { run, error, busy } = useRun();

  function toggle(user: AdminUser, isAdmin: boolean) {
    void run(() => setAdmin({ userId: user.id, isAdmin }), {
      done: isAdmin ? `${user.name} is now an admin` : `Removed admin access from ${user.name}`,
      undo: () => void run(() => setAdmin({ userId: user.id, isAdmin: !isAdmin })),
      fallback: "Couldn't change that user. Try again.",
    });
  }

  return (
    <div className="adm-page">
      <PageBar>
        <SearchField label="Name, GitHub or email" value={input} onChange={setInput} />
        <Segmented
          label="Who to show"
          value={adminsOnly ? "admins" : "all"}
          options={[{ value: "all", label: "Everyone" }, { value: "admins", label: "Admins only" }]}
          onChange={(value) => setAdminsOnly(value === "admins")}
        />
      </PageBar>
      <p className="adm-note" role="status">{summary(users, term, adminsOnly, canManage)}</p>
      <ErrorText>{error}</ErrorText>
      {users === undefined ? (
        <Loading />
      ) : users.length === 0 ? (
        <Empty title={term ? "Nobody matches that search" : "No admins yet"} />
      ) : (
        <div className="adm-panel">
          <table className="adm-table adm-table-users">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Account</th>
                <th scope="col">Joined</th>
                {canManage ? <th scope="col"><span className="adm-sr">Change role</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <span className="adm-person">
                      <img
                        src={user.avatarUrl ?? "/favicon.svg"}
                        alt=""
                        width={26}
                        height={26}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <strong>{user.name}</strong>
                      {user.isYou ? <span className="adm-muted">you</span> : null}
                    </span>
                  </td>
                  <td>{user.isAdmin ? <strong className="adm-tone-ok">Admin</strong> : <span className="adm-muted">Builder</span>}</td>
                  <td className="adm-secondary">
                    {user.provider === "github" ? "GitHub" : "Google"}
                    {user.githubLogin ? " " + user.githubLogin : ""}
                    {user.email ? <><br />{user.email}</> : null}
                  </td>
                  <td className="adm-muted">{formatDate(user.createdAt)}</td>
                  {canManage ? (
                    <td className="adm-cell-end">
                      {user.isYou ? null : (
                        <Button disabled={busy} onClick={() => toggle(user, !user.isAdmin)}>
                          {user.isAdmin ? "Remove admin" : "Make admin"}
                        </Button>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
