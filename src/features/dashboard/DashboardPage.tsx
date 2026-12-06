import { usePanelLoading } from "../../shared/components/loading/PanelLoadingProvider";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Carousel } from "../../shared/components/carousel/Carousel";
import {
  CompactDisplay,
  DisplayModeToggle,
  type DisplayMode,
} from "../../shared/components/tabs/DisplayModeToggle";
import { supabase } from "../../shared/lib/supabase";
import { useAuthStore } from "../auth/store/auth.store";
import { useActiveFinalizedResume } from "../resume/api/matching-preferences";
import { TemplateRenderer } from "../resume/components/builder/ResumePreview";
import type { Resume } from "../resume/types/resume.types";

const pageSize = 12;

const statuses = {
  submitted: "Submitted",
  in_review: "In review",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

type Application = {
  provider: string;
  receipt_id: string;
  job_title: string;
  job_url: string;
  submitted_at: string;
  status: keyof typeof statuses;
};

export function DashboardPage() {
  const userId = useAuthStore((state) => state.user?.id ?? null);

  const { resume, isPending } = useActiveFinalizedResume(userId);

  usePanelLoading(Boolean(userId) && isPending);

  if (!userId || isPending) return null;

  if (!resume) return <Navigate to="/resume" replace />;

  return <Dashboard key={userId} userId={userId} resume={resume} />;
}

function Dashboard({ userId, resume }: { userId: string; resume: Resume }) {
  const [view, setView] = useState<DisplayMode>("slider");
  const [page, setPage] = useState(0);

  const assessments = useQuery({
    queryKey: ["assessment-completions", userId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("assessment_completions")
        .select("attempt_id", { count: "exact", head: true })
        .eq("owner_id", userId);

      if (error) throw error;
      return count ?? 0;
    },
  });

  const applications = useQuery({
    queryKey: ["confirmed-job-applications", userId, page],
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from("confirmed_job_applications")
        .select("provider,receipt_id,job_title,job_url,submitted_at,status", {
          count: "exact",
        })
        .eq("owner_id", userId)
        .order("submitted_at", { ascending: false })
        .order("provider")
        .order("receipt_id")
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;
      return { items: data as Application[], count: count ?? 0 };
    },
  });

  usePanelLoading(assessments.isPending || applications.isPending);

  const items = applications.data?.items ?? [];
  const pageCount = Math.ceil((applications.data?.count ?? 0) / pageSize);

  return (
    <div className="relative flex min-w-0 flex-col gap-5">
      <header className="glass-panel-header rounded-[32px] p-5 text-center">
        <h1 className="text-xl font-semibold">Dashboard</h1>
      </header>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2" dir="ltr">
        <section
          aria-label="Active resume preview"
          className="glass-panel flex min-w-0 justify-center rounded-[28px] p-3"
        >
          <div className="relative aspect-[794/1123] w-full max-w-[794px] overflow-hidden rounded-xl bg-white [container-type:inline-size] lg:max-w-[calc((100dvh_-_11rem)*794/1123)]">
            <div
              inert
              className="absolute left-0 top-0 h-[1123px] w-[794px] origin-top-left"
              style={{ scale: "tan(atan2(100cqw, 794px))" }}
            >
              <TemplateRenderer resume={resume} />
            </div>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="glass-panel min-w-0 rounded-2xl p-4">
            <h2 className="text-sm text-[var(--muted)]">Active Resume</h2>
            <p className="mt-2 break-words font-semibold" dir="auto">
              {resume.title}
            </p>
          </div>

          <section aria-label="Career activity" className="grid gap-3 sm:grid-cols-2">
            <Metric title="Applications Sent" value={applications.data?.count} failed={applications.isError} />
            <Metric title="Assessments Completed" value={assessments.data} failed={assessments.isError} />
          </section>

          <section className="glass-panel min-w-0 rounded-[28px] p-4">
            <h2 className="mb-4 text-center text-lg font-semibold">Application Status</h2>

            {applications.isError && (
              <button type="button" className="neo-button rounded-xl px-3 py-2" onClick={() => void applications.refetch()}>
                Could not load applications. Retry
              </button>
            )}

            {applications.isSuccess && items.length === 0 && (
              <p className="text-center text-sm text-[var(--muted)]">
                No confirmed applications to show.
              </p>
            )}

            {items.length > 0 && (
              <>
                {view === "slider" ? (
                  <Carousel key={page} label="Confirmed applications">
                    {items.map((item) => (
                      <article key={applicationKey(item)} className="neo-surface rounded-2xl p-4">
                        <ApplicationDetails item={item} />
                      </article>
                    ))}
                  </Carousel>
                ) : (
                  <CompactDisplay label="Confirmed applications" tone="accent">
                    {items.map((item) => (
                      <li key={applicationKey(item)} className="neo-surface min-w-0 rounded-xl p-3">
                        <ApplicationDetails item={item} />
                      </li>
                    ))}
                  </CompactDisplay>
                )}
                <DisplayModeToggle value={view} onChange={setView} tone="accent" />
              </>
            )}

            {(page > 0 || pageCount > 1) && (
              <div className="mt-4 flex items-center justify-center gap-3 text-sm">
                <button type="button" className="neo-button rounded-xl px-3 py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <span>Page {page + 1}</span>
                <button type="button" className="neo-button rounded-xl px-3 py-2 disabled:opacity-40" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Metric({ title, value, failed }: { title: string; value?: number; failed: boolean }) {
  return (
    <div className="glass-panel rounded-2xl p-4">
      <h2 className="text-sm text-[var(--muted)]">{title}</h2>
      <p className="mt-2 text-xl font-semibold">{failed ? "Unavailable" : value?.toLocaleString() ?? "—"}</p>
    </div>
  );
}

function applicationKey(item: Application) {
  return JSON.stringify([item.provider, item.receipt_id]);
}

function ApplicationDetails({ item }: { item: Application }) {
  const url = URL.canParse(item.job_url) ? new URL(item.job_url) : null;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 dir="auto" className="break-words font-semibold">{item.job_title}</h3>
      <p className="break-words text-xs text-[var(--muted)]">{item.provider}</p>
      <p className="text-sm text-[var(--accent)]">{statuses[item.status]}</p>
      <time dateTime={item.submitted_at} className="text-xs text-[var(--muted)]">
        {new Date(item.submitted_at).toLocaleDateString()}
      </time>
      {url?.protocol === "https:" && (
        <a href={url.href} target="_blank" rel="noopener noreferrer" className="mt-1 self-start text-sm font-medium text-[var(--accent)]">
          View Job
        </a>
      )}
    </div>
  );
}