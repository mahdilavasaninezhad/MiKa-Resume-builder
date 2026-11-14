import { Check, FileCheck, Maximize, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ConfirmModal } from "../../../shared/components/feedback/ConfirmModal";
import { notify } from "../../../shared/lib/notify";
import { useAuthStore } from "../../auth/store/auth.store";
import {
  useCreateResume,
  useDeleteResume,
  useResume,
  useResumes,
} from "../api/resume.queries";
import { FullscreenResumePreview } from "../components/builder/FullscreenResumePreview";
import { ResumeAppearancePanel } from "../components/builder/ResumeAppearancePanel";
import { ResumeControlBar } from "../components/builder/ResumeControlBar";
import {
  ResumeEditor,
  ResumeSectionInfo,
} from "../components/builder/ResumeEditor";
import {
  ResumePreview,
  TemplateRenderer,
} from "../components/builder/ResumePreview";
import { ResumeProgress } from "../components/builder/ResumeProgress";
import { ResumeSectionNav } from "../components/builder/ResumeSectionNav";
import { useResumeAutosave } from "../hooks/useResumeAutosave";
import { useResumeCompletion } from "../hooks/useResumeCompletion";
import { useResumeEditorStore } from "../store/resume-editor.store";
import { createEmptyResume } from "../utils/createEmptyResume";

export function ResumeBuilderPage() {
  const user = useAuthStore((state) => state.user);

  return user ? <ResumeWorkspace key={user.id} /> : null;
}

function ResumeWorkspace() {
  const user = useAuthStore((state) => state.user);
  const activeResumeId = useResumeEditorStore((state) => state.activeResumeId);
  const setActiveResumeId = useResumeEditorStore(
    (state) => state.setActiveResumeId,
  );
  const previewMode = useResumeEditorStore((state) => state.previewMode);
  const setFullscreenPreview = useResumeEditorStore(
    (state) => state.setFullscreenPreview,
  );

  const storageKey = `pulse:finalized-resumes:${user?.id}`;
  const [finalized, setFinalized] = useState<string[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");

      return Array.isArray(value)
        ? value.filter((id): id is string => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  });

  const [library, setLibrary] = useState(finalized.length > 0);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [fullscreenId, setFullscreenId] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [opening, setOpening] = useState<"editor" | "library" | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);
  const creationStarted = useRef(false);

  const resumesQuery = useResumes(user?.id ?? null);
  const { mutateAsync: createResumeAsync, isPending: isCreatingResume } =
    useCreateResume();
  const { mutateAsync: deleteResumeAsync, isPending: isDeleting } =
    useDeleteResume();

  const resumeQuery = useResume(activeResumeId);
  const resume = resumeQuery.data;
  const resumes = resumesQuery.data ?? [];
  const completion = useResumeCompletion(resume);
  const { updateResume, saveStatus } = useResumeAutosave(activeResumeId);
  const fullscreenResume = resumes.find((item) => item.id === fullscreenId);
  const canFinalize =
    Boolean(resume?.personal.fullName.trim()) && saveStatus === "saved";

  function saveFinalized(ids: string[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
      setFinalized(ids);
      return true;
    } catch {
      notify.error("Could not save the finalized resume list.");
      return false;
    }
  }

  useEffect(() => {
    const target =
      opening === "editor" ? editorRef.current : destinationRef.current;

    if (!opening || !target) return;

    const animation = animatePanel(target, false);

    if (!animation) {
      setOpening(null);
      return;
    }

    void animation.finished.then(
      () => setOpening(null),
      () => undefined,
    );

    return () => animation.cancel();
  }, [opening, library, resume?.id]);

  useEffect(() => {
    if (!user || !resumesQuery.isSuccess || library) return;
    if (resumes.some((item) => item.id === activeResumeId)) return;

    if (resumes[0]) {
      setActiveResumeId(resumes[0].id);
      return;
    }

    if (creationStarted.current) return;
    creationStarted.current = true;

    void createResumeAsync(createFromProfile(user))
      .then((created) => setActiveResumeId(created.id))
      .catch(() => notify.error("Could not create resume."));
  }, [
    user,
    resumesQuery.isSuccess,
    library,
    resumes,
    activeResumeId,
    setActiveResumeId,
    createResumeAsync,
  ]);

  async function finalizeResume() {
    if (!resume || !canFinalize || transitioning) return;
    if (!saveFinalized(Array.from(new Set([...finalized, resume.id])))) return;

    setConfirmation(null);
    setTransitioning(true);

    let timeout: number | undefined;

    try {
      const animation =
        editorRef.current && animatePanel(editorRef.current, true);

      if (animation) {
        await Promise.race([
          animation.finished,
          new Promise<void>((resolve) => {
            timeout = window.setTimeout(resolve, 500);
          }),
        ]);
      }
    } catch {
    } finally {
      window.clearTimeout(timeout);
      setOpening("library");
      setLibrary(true);
      setTransitioning(false);
    }
  }

  async function createNewResume() {
    if (!user || isCreatingResume) return;

    try {
      const created = await createResumeAsync(createFromProfile(user));
      setActiveResumeId(created.id);
      setOpening("editor");
      setLibrary(false);
    } catch {
      notify.error("Could not create resume.");
    }
  }

  async function removeResume() {
    if (!user || !confirmation || confirmation === "finalize" || isDeleting) {
      return;
    }

    const id = confirmation;

    try {
      await deleteResumeAsync({ id, userId: user.id });
      saveFinalized(finalized.filter((item) => item !== id));
      setConfirmation(null);
    } catch {
      notify.error("Could not delete resume.");
    }
  }

  if (!user) {
    return null;
  }

  if (library && resumesQuery.data !== undefined) {
    return (
      <div
        key="library"
        className="relative flex min-h-[calc(100dvh-8rem)] min-w-0 items-center justify-center py-6"
      >
        <div
          ref={destinationRef}
          className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:gap-5"
        >
          {resumes.filter((item) => finalized.includes(item.id)).map((item) => (
            <article
              key={item.id}
              className="glass-panel flex aspect-square min-w-0 flex-col items-center gap-2 rounded-2xl p-3"
            >
              <div
                aria-hidden="true"
                inert
                className="relative min-h-0 w-full flex-1 overflow-hidden rounded-xl [container-type:size]"
              >
                <div
                  className="pointer-events-none absolute left-1/2 top-0 bg-white"
                  style={{
                    width: 794,
                    height: 1123,
                    scale:
                      "min(tan(atan2(100cqw, 794px)), tan(atan2(100cqh, 1123px)))",
                    translate: "-50% 0",
                    transformOrigin: "top center",
                  }}
                >
                  <TemplateRenderer resume={item} />
                </div>
              </div>

              <h2
                title={item.title}
                className="w-full truncate text-center text-sm font-semibold"
              >
                {item.title}
              </h2>

              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label={`Edit ${item.title}`}
                  title="Edit"
                  className="shadow-button grid size-8 place-items-center rounded-lg"
                  onClick={() => {
                    setActiveResumeId(item.id);
                    setOpening("editor");
                    setLibrary(false);
                  }}
                >
                  <Pencil size={16} />
                </button>

                <button
                  type="button"
                  aria-label={`Preview ${item.title} fullscreen`}
                  title="Fullscreen"
                  className="shadow-button grid size-8 place-items-center rounded-lg"
                  onClick={() => {
                    setFullscreenId(item.id);
                    setFullscreenPreview(true);
                  }}
                >
                  <Maximize size={16} />
                </button>

                <button
                  type="button"
                  aria-label={`Delete ${item.title}`}
                  title="Delete"
                  className="shadow-button grid size-8 place-items-center rounded-lg text-[var(--danger)]"
                  onClick={() => setConfirmation(item.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}

          <button
            type="button"
            disabled={isCreatingResume}
            onClick={() => void createNewResume()}
            className="glass-panel grid aspect-square min-w-0 place-content-center justify-items-center gap-3 rounded-2xl p-3 text-[var(--accent)] transition-colors hover:!bg-[var(--accent-soft)] disabled:opacity-50"
          >
            <Plus size={36} aria-hidden="true" />
            <span className="text-sm font-semibold">New resume</span>
          </button>
        </div>

        {fullscreenResume && (
          <FullscreenResumePreview resume={fullscreenResume} />
        )}

        <ConfirmModal
          open={confirmation !== null}
          title="Delete resume?"
          description="This permanently removes the selected resume."
          confirmText="Delete"
          icon={Trash2}
          loading={isDeleting}
          onConfirm={() => void removeResume()}
          onClose={() => {
            if (!isDeleting) setConfirmation(null);
          }}
        />
      </div>
    );
  }

  const isSelectingResume = resumes.length > 0 && !activeResumeId;
  const isLoading =
    resumesQuery.isLoading ||
    isCreatingResume ||
    isSelectingResume ||
    (Boolean(activeResumeId) && resumeQuery.isLoading);

  if (isLoading) {
    return <ResumeBuilderLoading />;
  }

  if (resumesQuery.isError) {
    return (
      <ResumeBuilderError
        title="Could not load your resumes"
        description="Something went wrong while loading your resume collection."
      />
    );
  }

  if (resumeQuery.isError) {
    return (
      <ResumeBuilderError
        title="Could not load your resume"
        description="Something went wrong while loading the selected resume."
      />
    );
  }

  if (!resume) {
    return <ResumeBuilderLoading />;
  }

  return (
    <div
      key="editor"
      ref={editorRef}
      inert={transitioning}
      className="relative mx-auto h-auto min-w-0 w-full max-w-[1600px] xl:h-[calc(100vh-10rem)]"
    >
      <div
        className="
          relative z-10 grid h-auto min-w-0 grid-cols-1 gap-4
          xl:h-[calc(100vh-8.5rem)]
          xl:grid-cols-[minmax(0,0.98fr)_minmax(0,1.2fr)_minmax(290px,0.25fr)]
        "
      >
        <div
          className={`
            min-h-[380px] min-w-0 h-[min(640px,80svh)]
            grid-rows-[minmax(0,1fr)_auto] gap-5
            xl:h-auto xl:min-h-0
            ${previewMode ? "hidden xl:grid" : "grid"}
          `}
        >
          <section className="glass-panel !bg-[var(--bg)] flex min-h-0 min-w-0 flex-col rounded-2xl">
            <ResumeSectionNav resume={resume} />

            <div className="min-h-0 flex-1 overflow-hidden">
              <ResumeEditor resume={resume} onUpdate={updateResume} />
            </div>
          </section>

          <ResumeSectionInfo />
        </div>

        <section className="block h-[min(760px,85svh)] min-h-[360px] min-w-0 xl:h-auto xl:min-h-0">
          <div className="h-full min-h-0 overflow-hidden overscroll-contain rounded-2xl">
            <ResumePreview resume={resume} />
          </div>
        </section>

        <aside className="hidden min-h-0 flex-col gap-2 xl:flex">
          <div className="shrink-0 px-1">
            <ResumeProgress value={completion} />
          </div>

          <div className="shrink-0">
            <ResumeControlBar
              resume={resume}
              resumes={resumes}
              saveStatus={saveStatus}
              onUpdate={updateResume}
            />
          </div>

          <div className="mt-1 min-h-0 flex-1">
            <ResumeAppearancePanel resume={resume} onUpdate={updateResume} />
          </div>
        </aside>

        <div className="min-w-0 shrink-0 space-y-8 pb-6 xl:hidden">
          <ResumeProgress value={completion} />

          <ResumeControlBar
            resume={resume}
            resumes={resumes}
            saveStatus={saveStatus}
            onUpdate={updateResume}
          />

          <ResumeAppearancePanel resume={resume} onUpdate={updateResume} />
        </div>
      </div>

      <div className="pointer-events-none absolute -bottom-13 left-1/2 -translate-x-5/12 inset-x-0 z-100 flex justify-center">
        <button
          type="button"
          disabled={!canFinalize}
          onClick={() => setConfirmation("finalize")}
          className="pointer-events-auto shadow-button flex items-center justify-center gap-2 rounded-xl h-8.5 px-1 md:px-6 !font-semibold !text-[13px] md:!text-[16px] tracking-[0.5px] !text-[var(--bg)] !bg-[var(--accent)] hover:!text-[var(--accent)] hover:!bg-[var(--bg)] transition disabled:opacity-40"
        >
          <Check size={25}/>
          Finalize Resume
        </button>
      </div>

      <ConfirmModal
        open={confirmation === "finalize"}
        title="Finalize this resume?"
        description="Your resume will appear in your collection. You can edit it again at any time."
        confirmText="Finalize"
        icon={FileCheck}
        tone="default"
        onConfirm={() => void finalizeResume()}
        onClose={() => setConfirmation(null)}
      />

      <FullscreenResumePreview resume={resume} />
    </div>
  );
}

function createFromProfile(
  user: NonNullable<ReturnType<typeof useAuthStore.getState>["user"]>,
) {
  return createEmptyResume(user.id, {
    fullName: user.displayName || user.username,
    email: user.email || "",
    phoneNumber: user.phoneNumber || "",
    city: user.city || "",
    avatarUrl: user.avatarUrl || null,
  });
}

function animatePanel(element: HTMLElement, closing: boolean) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const expanded = { clipPath: "inset(0 round 16px)", opacity: 1 };
  const { width, height } = element.getBoundingClientRect();
  const edge = Math.min(width, height, 180);
  const collapsed = {
    clipPath: `inset(${(height - edge) / 2}px ${(width - edge) / 2}px round 24px)`,
    opacity: 0.4,
  };

  return element.animate(
    closing ? [expanded, collapsed] : [collapsed, expanded],
    {
      duration: 420,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: closing ? "forwards" : "none",
    },
  );
}

function ResumeBuilderLoading() {
  return (
    <div className="mx-auto h-[calc(100dvh-7rem)] w-full max-w-[1800px] overflow-hidden md:h-[calc(100dvh-9rem)]">
      <div
        className="
          grid h-full min-h-0 gap-3
          xl:grid-cols-[minmax(360px,0.9fr)_minmax(420px,1.18fr)_minmax(300px,0.78fr)]
        "
      >
        <div className="flex min-h-0 flex-col gap-3">
          <div className="glass-panel min-h-0 flex-1 animate-pulse rounded-2xl" />
          <div className="glass-panel h-20 shrink-0 animate-pulse rounded-2xl" />
        </div>

        <div className="glass-panel hidden h-full animate-pulse rounded-2xl xl:block" />
        <div className="glass-panel hidden h-full animate-pulse rounded-2xl xl:block" />
      </div>
    </div>
  );
}

function ResumeBuilderError({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="glass-panel mx-auto flex h-[calc(100dvh-7rem)] max-w-[1600px] flex-col items-center justify-center overflow-hidden rounded-2xl p-10 text-center md:h-[calc(100dvh-9rem)]">
      <h2 className="text-xl font-semibold">{title}</h2>

      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[var(--muted)]">
        {description}
      </p>

      <button
        type="button"
        onClick={() => window.location.reload()}
        className="neo-button mt-6 rounded-2xl px-5 py-3 text-sm font-medium text-[var(--accent)]"
      >
        Try again
      </button>
    </div>
  );
}