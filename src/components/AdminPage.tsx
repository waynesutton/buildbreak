import { lazy, Suspense } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { meRef } from "../lib/convexApi";
import { useAdminLocation } from "../lib/useAdminLocation";
import { AdminEmail } from "./AdminEmail";
import { AdminStats } from "./AdminStats";
import { AdminShell } from "./AdminShell";
import { AdminSubmissions } from "./AdminSubmissions";
import { Loading } from "./AdminUi";
import { AdminUsers } from "./AdminUsers";
import { AdminWinners } from "./AdminWinners";
import { LoadingLine, SubPage } from "./GalleryPages";
import "../styles/admin.css";

const AdminPrizes = lazy(() => import("./AdminPrizes").then((module) => ({ default: module.AdminPrizes })));

/** Review queue, winners, prizes, email, site stats and users. The server checks access on every call. */
export function AdminPage({ convexConnected }: { convexConnected: boolean }) {
  if (!convexConnected) return <SubPage title="Admin" convexConnected={false}>{null}</SubPage>;
  return <AdminGate />;
}

function AdminGate() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(meRef, isAuthenticated ? {} : "skip");
  const [location, go] = useAdminLocation();

  if (isLoading || !isAuthenticated || !me?.isAdmin) {
    return (
      <SubPage title="Admin" convexConnected>
        {isLoading || (isAuthenticated && me === undefined) ? (
          <LoadingLine />
        ) : (
          <p className="sub-empty">
            {isAuthenticated
              ? "This section is for Build Break admins and judges."
              : "Log in to open the admin section."}
          </p>
        )}
      </SubPage>
    );
  }

  const superOnly = location.view === "email" || location.view === "prizes";
  const view = superOnly && !me.isSuperAdmin ? "submissions" : location.view;
  const nav = {
    item: view === location.view ? location.item : null,
    onItem: (item: string | null) => go({ item }),
  };

  return (
    <AdminShell me={me} view={view} onNavigate={(next) => go({ view: next })}>
      {view === "submissions" ? (
        <AdminSubmissions
          {...nav}
          canConfigure={me.isSuperAdmin}
          week={location.week}
          onWeek={(week) => go({ week })}
          rank={location.rank}
          onRank={(rank) => go({ rank })}
        />
      ) : view === "winners" ? (
        <AdminWinners {...nav} isSuperAdmin={me.isSuperAdmin} onNavigate={(next) => go({ view: next })} />
      ) : view === "email" ? (
        <AdminEmail {...nav} />
      ) : view === "stats" ? (
        <AdminStats />
      ) : view === "prizes" ? (
        <Suspense fallback={<Loading />}>
          <AdminPrizes />
        </Suspense>
      ) : (
        <AdminUsers canManage={me.isSuperAdmin} />
      )}
    </AdminShell>
  );
}
