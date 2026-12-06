import { usePanelLoading } from "../../../shared/components/loading/PanelLoadingProvider";
import { useAuthStore } from "../../auth/store/auth.store";
import { useResumes } from "../api/resume.queries";
import { ResumeBuilderPage } from "./ResumeBuilderPage";

export function ResumeBuilderRoute() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const resumes = useResumes(userId);
  const loading = Boolean(userId) && resumes.isPending;

  usePanelLoading(loading);

  return userId && !loading ? <ResumeBuilderPage /> : null;
}