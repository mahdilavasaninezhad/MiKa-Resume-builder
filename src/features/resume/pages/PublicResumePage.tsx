import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { TemplateRenderer } from "../components/builder/ResumePreview";
import { getPublicResume } from "../api/published-resumes";

export function PublicResumePage() {
  const { slug = "" } = useParams();
  const query = useQuery({
    queryKey: ["public-resume", slug],
    queryFn: () => getPublicResume(slug),
    enabled: Boolean(slug),
    retry: false,
  });

  if (query.isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--surface)] p-6 text-[var(--muted)]">
        Loading resume…
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--surface)] p-6 text-center text-[var(--text)]">
        <section className="glass-panel max-w-lg rounded-3xl p-8">
          <h1 className="text-xl font-semibold">Resume unavailable</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            This link may have been disabled or removed.
          </p>
        </section>
      </main>
    );
  }

  const { title, snapshot } = query.data;

  return (
    <main className="min-h-screen bg-[var(--surface)] px-4 py-8 text-[var(--text)] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            Public Resume
          </p>
          <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
        </header>
        <section className="mx-auto aspect-[210/297] w-full max-w-[794px] overflow-hidden rounded-xl bg-white shadow-xl">
          <TemplateRenderer resume={snapshot} />
        </section>
      </div>
    </main>
  );
}
