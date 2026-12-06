import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { ResumeLoadingOverlay } from "../../features/resume/components/loading/ResumeLoadingOverlay";
import { PanelLoadingProvider, usePanelLoading } from "../../shared/components/loading/PanelLoadingProvider";
import { useAuthStore } from "../../features/auth/store/auth.store";

let refreshLoaderShown = false;

export function ProtectedRoute() {
  const [showOnRefresh] = useState(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;

    return !refreshLoaderShown && navigation?.type === "reload";
  });

  useEffect(() => {
    if (showOnRefresh) refreshLoaderShown = true;
  }, [showOnRefresh]);

  return (
    <PanelLoadingProvider
      showOnMount={showOnRefresh}
      renderOverlay={(props) => <ResumeLoadingOverlay {...props} />}
    >
      <ProtectedContent />
    </PanelLoadingProvider>
  );
}

function ProtectedContent() {
  const user = useAuthStore((state) => state.user);
  const initialized = useAuthStore((state) => state.initialized);
  usePanelLoading(!initialized);
  if (!initialized) return null;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}