import {
  Check,
  Eraser,
  FileCheck,
  Maximize,
  Pencil,
  RotateCcw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Carousel } from "../../../shared/components/carousel/Carousel";
import { ConfirmModal } from "../../../shared/components/feedback/ConfirmModal";
import { notify } from "../../../shared/lib/notify";
import { useAuthStore } from "../../auth/store/auth.store";
import {
  useCreateResume,
  useDeleteResume,
  useResumes,
  useUpdateResume,
} from "../api/resume.queries";
import {
  useActiveMatchingResume,
  useSetActiveMatchingResume,
} from "../api/matching-preferences";
import { FullscreenResumePreview } from "../components/builder/FullscreenResumePreview";
import { ResumeAppearancePanel } from "../components/builder/ResumeAppearancePanel";
import { ResumeControlBar } from "../components/builder/ResumeControlBar";
import { ResumeCreateButton } from "../components/builder/ResumeCreateButton";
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
import { PublishResumeCard } from "../components/publish/PublishResumeCard";
import { useResumeCompletion } from "../hooks/useResumeCompletion";
import { useResumeEditorStore } from "../store/resume-editor.store";
import type {
  CreateResumeInput,
  Resume,
  UpdateResumeInput,
} from "../types/resume.types";
import { createEmptyResume } from "../utils/createEmptyResume";
import { createDuplicateResume } from "../utils/duplicateResume";

const PANEL_ANIMATION_MS = 850;

type EditingSession = {
  key: string;
  resume: Resume;
  isNew: boolean;
  baseline: string;
};

export function ResumeBuilderPage() {
  const user = useAuthStore((state) => state.user);

  return user ? <ResumeWorkspace key={user.id} /> : null;
}

function ResumeWorkspace() {
  const user = useAuthStore((state) => state.user);
  const previewMode = useResumeEditorStore((state) => state.previewMode);
  const setFullscreenPreview = useResumeEditorStore(
    (state) => state.setFullscreenPreview,
  );

  const [session, setSession] = useState<EditingSession | null>(null);
  const library = session === null;
  const [discardTarget, setDiscardTarget] = useState<Resume | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [fullscreenId, setFullscreenId] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [opening, setOpening] = useState<"editor" | "library" | null>(null);
  const [libraryIndex, setLibraryIndex] = useState(0);
  const [resumeResetKey, setResumeResetKey] = useState(0);

  const editorRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);
  const closingAnimationRef = useRef<Animation | null>(null);
  const saveStarted = useRef(false);

  const resumesQuery = useResumes(user?.id ?? null);
  const { mutateAsync: createResumeAsync, isPending: isCreatingResume } =
    useCreateResume();
  const { mutateAsync: updateResumeAsync, isPending: isFinalizing } =
    useUpdateResume();
  const matchingResumeQuery = useActiveMatchingResume(user?.id ?? null);
  const { mutateAsync: setMatchingResumeAsync, isPending: isUpdatingMatching } =
    useSetActiveMatchingResume();
  const { mutateAsync: deleteResumeAsync, isPending: isDeleting } =
    useDeleteResume();

  const resume = session?.resume;
  const resumes = resumesQuery.data ?? [];
  const completion = useResumeCompletion(resume);
  const fullscreenResume = resumes.find((item) => item.id === fullscreenId);
  const isSaving = isCreatingResume || isFinalizing;
  const saveStatus = isSaving ? "saving" : saveFailed ? "error" : "draft";
  const hasChanges = Boolean(
    session && resumeFingerprint(session.resume) !== session.baseline,
  );
  const canFinalize = Boolean(resume?.personal.fullName.trim()) && !isSaving;
  const collectionReady = resumesQuery.data !== undefined;

  useEffect(() => {
    return () => closingAnimationRef.current?.cancel();
  }, []);

  useLayoutEffect(() => {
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
  }, [opening, library, session?.key, collectionReady]);

  async function returnToLibrary() {
    if (transitioning || closingAnimationRef.current) return;

    setOpening(null);
    setTransitioning(true);

    const editor = editorRef.current;
    let timeout: number | undefined;

    try {
      const animation = editor ? animatePanel(editor, true) : undefined;

      if (animation) {
        closingAnimationRef.current = animation;

        await Promise.race([
          animation.finished.catch(() => undefined),
          new Promise<void>((resolve) => {
            timeout = window.setTimeout(resolve, PANEL_ANIMATION_MS + 150);
          }),
        ]);
      }
    } finally {
      window.clearTimeout(timeout);
      closingAnimationRef.current = null;

      if (editor?.isConnected) {
        setLibraryIndex(0);
        setOpening("library");
        setSession(null);
        setTransitioning(false);
      }
    }
  }

  function openEditor(
    nextResume: Resume,
    isNew: boolean,
    baseline = resumeFingerprint(nextResume),
  ) {
    setSaveFailed(false);
    setFullscreenId(null);
    setFullscreenPreview(false);
    setSession({ key: crypto.randomUUID(), resume: nextResume, isNew, baseline });
    setOpening("editor");
  }

  function createNewResume() {
    if (!user || isSaving) return;
    openEditor(createLocalResume(createFromProfile(user)), true);
  }

  function duplicateResume() {
    if (!resume || isSaving) return;

    openEditor(
      createLocalResume(createDuplicateResume(resume)),
      true,
      resumeFingerprint(createLocalResume(createEmptyResume(resume.userId))),
    );
  }

  function updateResume(data: UpdateResumeInput) {
    const sessionKey = session?.key;
    if (!sessionKey || isSaving || transitioning) return;

    setSaveFailed(false);
    setSession((current) => {
      if (!current || current.key !== sessionKey) return current;

      const previous = current.resume;

      return {
        ...current,
        resume: {
          ...previous,
          ...data,
          personal: { ...previous.personal, ...data.personal },
          pendingForms:
            data.pendingForms === undefined
              ? previous.pendingForms
              : data.pendingForms === null
                ? null
                : { ...previous.pendingForms, ...data.pendingForms },
          appearance: {
            ...previous.appearance,
            ...data.appearance,
            sectionStyles:
              data.appearance?.sectionStyles === undefined
                ? previous.appearance.sectionStyles
                : data.appearance.sectionStyles ?? {},
          },
        },
      };
    });
  }

  function requestDiscard(target: Resume | null = null) {
    if (!session || isSaving || transitioning) return;

    setDiscardTarget(target);
    setConfirmation(
      !hasChanges ? "leave" : session.isNew && !target ? "draft" : "discard",
    );
  }

  async function confirmCancel() {
    if (!session || isSaving || transitioning || saveStarted.current) return;

    if (confirmation === "draft") {
      const { id, createdAt, updatedAt, ...document } = session.resume;
      saveStarted.current = true;
      setSaveFailed(false);

      try {
        await createResumeAsync({ ...document, finalizedAt: null });
      } catch {
        setSaveFailed(true);
        notify.error("Could not save your draft. Try again.");
        return;
      } finally {
        saveStarted.current = false;
      }
    }

    const target = discardTarget;
    setDiscardTarget(null);
    setConfirmation(null);

    if (target) {
      openEditor(target, false);
      return;
    }

    await returnToLibrary();
  }

  function requestFinalize() {
    if (
      resume?.pendingTitle != null ||
      Object.values(resume?.pendingForms ?? {}).some(Boolean)
    ) {
      notify.warning(
        "Apply or close any open section or rename form before finalizing.",
      );
      return;
    }

    setConfirmation("finalize");
  }

  async function finalizeResume() {
    if (!session || !canFinalize || transitioning || saveStarted.current) return;

    const { id, createdAt, updatedAt, ...document } = session.resume;
    const finalizedAt = document.finalizedAt ?? new Date().toISOString();
    saveStarted.current = true;
    setSaveFailed(false);

    try {
      if (session.isNew) {
        await createResumeAsync({
          ...document,
          pendingForms: null,
          pendingTitle: null,
          finalizedAt,
        });
      } else {
        const { userId, ...updates } = document;

        await updateResumeAsync({
          id,
          data: {
            ...updates,
            pendingForms: null,
            pendingTitle: null,
            appearance: {
              ...updates.appearance,
              sectionStyles: updates.appearance.sectionStyles ?? {},
            },
            finalizedAt,
          },
        });
      }
    } catch {
      setSaveFailed(true);
      notify.error("Could not save the resume. Try again.");
      return;
    } finally {
      saveStarted.current = false;
    }

    setConfirmation(null);
    await returnToLibrary();
  }

  async function removeResume() {
    if (
      !user ||
      !confirmation ||
      confirmation === "finalize" ||
      confirmation === "reset" ||
      confirmation === "discard" ||
      confirmation === "leave" ||
      confirmation === "draft" ||
      isDeleting
    ) {
      return;
    }

    const id = confirmation;

    try {
      await deleteResumeAsync({ id, userId: user.id });
      setConfirmation(null);
    } catch {
      notify.error("Could not delete resume.");
    }
  }

  function clearResumeInformation() {
    if (!user || !session || confirmation !== "reset" || isSaving) return;

    const cleared = {
      ...session.resume,
      ...createEmptyResume(user.id),
      pendingForms: null,
      pendingTitle: null,
    };

    setSession({
      ...session,
      key: crypto.randomUUID(),
      resume: cleared,
      baseline: resumeFingerprint(cleared),
    });
    setResumeResetKey((current) => current + 1);
    setSaveFailed(false);
    setConfirmation(null);
  }

  if (!user) {
    return null;
  }

  if (library && resumesQuery.data !== undefined) {
    const centeredResume = resumes[libraryIndex] ?? resumes[0];
    const isMatchingActive =
      Boolean(centeredResume) &&
      matchingResumeQuery.data === centeredResume?.id;

    async function toggleMatchingResume() {
      if (!user || !centeredResume?.finalizedAt || isUpdatingMatching) return;

      try {
        await setMatchingResumeAsync({
          userId: user.id,
          resumeId: isMatchingActive ? null : centeredResume.id,
        });

        notify.success(
          isMatchingActive
            ? "Resume matching turned off."
            : "Resume activated for Jobs and Learning.",
        );
      } catch {
        notify.error("Could not update the matching resume.");
      }
    }

    return (
      <div
        key="library"
        className="relative flex min-h-[calc(100dvh-8rem)] min-w-0 items-center justify-center py-6"
      >
        <div
          ref={destinationRef}
          className="flex w-full min-w-0 max-w-5xl flex-col gap-5"
        >
          {centeredResume?.finalizedAt && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isUpdatingMatching || matchingResumeQuery.isLoading}
                onClick={() => void toggleMatchingResume()}
                className={`shadow-button inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  isMatchingActive
                    ? "!bg-[var(--success-soft)] text-[var(--success)]"
                    : "!bg-[var(--bg)] text-[var(--text)] hover:text-[var(--accent)]"
                }`}
              >
                {isMatchingActive ? <Check size={18} /> : <Target size={18} />}
                {isMatchingActive
                  ? "Active for Jobs & Learning"
                  : "Use this resume for Jobs & Learning"}
              </button>

              <PublishResumeCard resume={centeredResume} userId={user.id} />
            </div>
          )}

          {resumes.length === 0 && (
            <p className="text-center text-sm text-[var(--muted)]">
              No resumes yet.
            </p>
          )}

          <Carousel
            label="All resumes"
            onActiveChange={setLibraryIndex}
            renderHeading={(index) => {
              const item = resumes[index];
              const title = item.finalizedAt ? item.title : `${item.title} · Draft`;

              return <ResumeSlideTitle key={item.id} title={title} />;
            }}
          >
            {resumes.map((item) => (
              <article
                key={item.id}
                className="relative mt-4 flex aspect-square min-w-0 flex-col items-center rounded-2xl"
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

                {item.id === centeredResume?.id && (
                  <div className="absolute -bottom-4 z-10 flex gap-5">
                    <button
                      type="button"
                      aria-label={`Edit ${item.title}`}
                      title="Edit"
                      className="shadow-button !bg-[var(--bg)] grid size-8 place-items-center rounded-lg transition hover:text-[var(--warning)]"
                      onClick={() => openEditor(item, false)}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      type="button"
                      aria-label={`Preview ${item.title} fullscreen`}
                      title="Fullscreen"
                      className="shadow-button !bg-[var(--bg)] grid size-8 place-items-center rounded-lg transition hover:text-[var(--accent)]"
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
                      className="shadow-button !bg-[var(--bg)] grid size-8 place-items-center rounded-lg transition hover:text-[var(--danger)]"
                      onClick={() => setConfirmation(item.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </article>
            ))}
          </Carousel>

          <ResumeCreateButton
            disabled={isCreatingResume}
            loading={isCreatingResume}
            onClick={() => void createNewResume()}
          />
        </div>

        {fullscreenResume && (
          <FullscreenResumePreview resume={fullscreenResume} />
        )}

        <ConfirmModal
          open={
            confirmation !== null &&
            confirmation !== "finalize" &&
            confirmation !== "reset" &&
            confirmation !== "discard" &&
            confirmation !== "leave" &&
            confirmation !== "draft"
          }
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

  if (resumesQuery.isLoading) {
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

  if (!resume || !session) {
    return (
      <ResumeBuilderError
        title="Resume unavailable"
        description="The selected resume could not be found."
      />
    );
  }

  return (
    <div
      key="editor"
      ref={editorRef}
      inert={transitioning || isSaving}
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
              <ResumeEditor
                key={`${session.key}-${resumeResetKey}`}
                resume={resume}
                onUpdate={updateResume}
              />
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
              key={`${session.key}-${resumeResetKey}`}
              resume={resume}
              resumes={resumes}
              saveStatus={saveStatus}
              onUpdate={updateResume}
              onDuplicate={duplicateResume}
              onSelect={(item) => requestDiscard(item)}
            />
          </div>

          <div className="mt-4 min-h-0 flex-1">
            <ResumeAppearancePanel
              key={`${session.key}-${resumeResetKey}`}
              resume={resume}
              onUpdate={updateResume}
            />
          </div>
        </aside>

        <div className="min-w-0 shrink-0 space-y-8 pb-6 xl:hidden">
          <ResumeProgress value={completion} />

          <ResumeControlBar
            key={`${session.key}-${resumeResetKey}`}
            resume={resume}
            resumes={resumes}
            saveStatus={saveStatus}
            onUpdate={updateResume}
            onDuplicate={duplicateResume}
            onSelect={(item) => requestDiscard(item)}
          />

          <ResumeAppearancePanel
            key={`${session.key}-${resumeResetKey}`}
            resume={resume}
            onUpdate={updateResume}
          />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex flex-wrap justify-center gap-2 xl:bottom-[-3.5rem] left-1/2 -translate-x-1/2">
        <button
          type="button"
          disabled={transitioning || isSaving}
          onClick={() => setConfirmation("reset")}
          className="pointer-events-auto shadow-button inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold !bg-[var(--bg)] text-[var(--muted)] transition hover:text-[var(--danger)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw size={18} />
          Clear Information
        </button>

        <button
          type="button"
          disabled={transitioning || isSaving}
          onClick={() => requestDiscard()}
          className="pointer-events-auto shadow-button inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold !bg-[var(--bg)] text-[var(--muted)] transition hover:text-[var(--text)] disabled:opacity-50"
        >
          <X size={18} />
          Cancel
        </button>

        <button
          type="button"
          disabled={!canFinalize || transitioning || isFinalizing}
          onClick={requestFinalize}
          className="pointer-events-auto shadow-button inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm !font-semibold !text-[var(--bg)] !bg-[var(--accent)] hover:!text-[var(--accent)] hover:!bg-[var(--bg)] disabled:opacity-40"
        >
          <Check size={22} />
          Finalize Resume
        </button>
      </div>

      <ConfirmModal
        open={confirmation === "finalize"}
        title="Finalize this resume?"
        description="Save this resume and return to your collection."
        confirmText="Finalize"
        icon={FileCheck}
        tone="default"
        loading={isSaving}
        onConfirm={() => void finalizeResume()}
        onClose={() => {
          if (!isSaving) setConfirmation(null);
        }}
      />

      <ConfirmModal
        open={confirmation === "reset"}
        title="Clear resume information?"
        description="Clear the form. Your saved resume stays unchanged unless you finalize it."
        confirmText="Clear Information"
        icon={Eraser}
        tone="danger"
        onConfirm={clearResumeInformation}
        onClose={() => setConfirmation(null)}
      />

      <ConfirmModal
        open={
          confirmation === "discard" ||
          confirmation === "draft" ||
          confirmation === "leave"
        }
        title={
          confirmation === "draft"
            ? "Save as a draft?"
            : confirmation === "discard"
              ? "Discard unsaved changes?"
              : discardTarget
                ? "Open the selected resume?"
                : "Return to your resume collection?"
        }
        description={
          confirmation === "draft"
            ? "Save your entries as a draft and return to your resume collection."
            : confirmation === "discard"
              ? "Your unsaved edits will be discarded. The saved version will stay unchanged."
              : "Leave this form without saving."
        }
        confirmText={
          confirmation === "draft"
            ? "Save Draft"
            : confirmation === "discard"
              ? "Discard Changes"
              : discardTarget
                ? "Open Resume"
                : "Return to Resumes"
        }
        cancelText="Keep Editing"
        icon={X}
        tone={confirmation === "discard" ? "danger" : "default"}
        loading={isSaving}
        onConfirm={() => void confirmCancel()}
        onClose={() => {
          if (isSaving) return;
          setDiscardTarget(null);
          setConfirmation(null);
        }}
      />

      <FullscreenResumePreview resume={resume} />
    </div>
  );
}

function ResumeSlideTitle({ title }: { title: string }) {
  const [length, setLength] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      setLength((current) => current + 1);
    }, 45);

    const stop = window.setTimeout(
      () => window.clearInterval(timer),
      Array.from(title).length * 45 + 45,
    );

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, [title]);

  return (
    <h2 dir="auto" title={title} className="grid text-center text-xl font-semibold">
      <span className="col-start-1 row-start-1 invisible motion-reduce:visible">
        {title}
      </span>

      <span className="sr-only motion-reduce:hidden">{title}</span>

      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 motion-reduce:hidden"
      >
        {Array.from(title).slice(0, length).join("")}
      </span>
    </h2>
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

function resumeFingerprint(resume: Resume) {
  const {
    id,
    createdAt,
    updatedAt,
    finalizedAt,
    pendingForms,
    pendingTitle,
    ...content
  } = resume;

  return JSON.stringify(
    {
      ...content,
      appearance: {
        ...content.appearance,
        sectionStyles: content.appearance.sectionStyles ?? {},
      },
      pendingForms: Object.fromEntries(
        Object.entries(pendingForms ?? {}).filter(([, values]) => values != null),
      ),
      pendingTitle: pendingTitle ?? null,
    },
    (_, value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return value;
      }

      return Object.fromEntries(
        Object.entries(value).sort(([first], [second]) =>
          first.localeCompare(second),
        ),
      );
    },
  );
}

function createLocalResume(data: CreateResumeInput): Resume {
  const now = new Date().toISOString();

  return {
    ...data,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
}

function animatePanel(element: HTMLElement, closing: boolean) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof element.animate !== "function") return;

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
      duration: PANEL_ANIMATION_MS,
      easing: "cubic-bezier(0.45, 0, 0.55, 1)",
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