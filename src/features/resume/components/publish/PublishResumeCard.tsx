import { Link2, Link2Off } from "lucide-react";
import { useState } from "react";
import { ConfirmModal } from "../../../../shared/components/feedback/ConfirmModal";
import { notify } from "../../../../shared/lib/notify";
import {
  useDisablePublishedResume,
  useEnablePublishedResume,
  usePublishedResumeLink,
} from "../../api/published-resumes";
import type { Resume } from "../../types/resume.types";

export function PublishResumeCard({
  resume,
  userId,
}: {
  resume: Resume;
  userId: string;
}) {
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState<"publish" | "disable">("publish");
  const linkQuery = usePublishedResumeLink(resume.id);
  const enableMutation = useEnablePublishedResume();
  const disableMutation = useDisablePublishedResume();
  const link = linkQuery.data;
  const busy = enableMutation.isPending || disableMutation.isPending;

  function buildUrl(slug: string) {
    return `${window.location.origin}${window.location.pathname}#/public-resume/${slug}`;
  }

  async function copyLink(slug: string) {
    try {
      await navigator.clipboard.writeText(buildUrl(slug));
      notify.success("Public resume link copied.");
    } catch {
      notify.error("Could not copy the link. Check browser clipboard access.");
    }
  }

  async function confirmAction() {
    if (busy) return;

    try {
      if (intent === "publish") {
        const published = await enableMutation.mutateAsync({
          ownerId: userId,
          resume,
        });
        await copyLink(published.slug);
      } else if (link) {
        await disableMutation.mutateAsync({
          resumeId: resume.id,
          slug: link.slug,
        });
        notify.success("Public resume link disabled.");
      }
      setOpen(false);
    } catch (error) {
      notify.error(
        error instanceof Error ? error.message : "Could not update publishing.",
      );
    }
  }

  if (linkQuery.isLoading) {
    return (
      <span className="shadow-button inline-flex min-h-7 items-center rounded-lg px-3 text-xs text-[var(--muted)]">
        Checking link…
      </span>
    );
  }

  return (
    <>
      {link?.enabled ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void copyLink(link.slug)}
            className="shadow-button inline-flex min-h-7 items-center justify-center gap-1.5 rounded-lg px-2.5 !text-xs !font-semibold !text-[var(--bg)] !bg-[var(--warning)] hover:!text-[var(--warning)] hover:!bg-[var(--bg)]"
          >
            <Link2 size={14} aria-hidden="true" />
            Copy Link
          </button>
          <button
            type="button"
            onClick={() => {
              setIntent("disable");
              setOpen(true);
            }}
            aria-label="Disable public link"
            title="Disable public link"
            className="shadow-button grid size-7 place-items-center rounded-lg !bg-[var(--bg)] text-[var(--danger)]"
          >
            <Link2Off size={14} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={linkQuery.isError || !resume.finalizedAt}
          onClick={() => {
            setIntent("publish");
            setOpen(true);
          }}
          className="shadow-button inline-flex min-h-7 items-center justify-center gap-2 rounded-lg px-3 !text-xs !font-semibold !text-[var(--bg)] !bg-[var(--warning)] hover:!text-[var(--warning)] hover:!bg-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Link2 size={16} aria-hidden="true" />
          Publish &amp; Copy Link
        </button>
      )}

      <ConfirmModal
        open={open}
        title={
          intent === "publish"
            ? "Publish this resume online?"
            : "Disable this public link?"
        }
        description={
          intent === "publish"
            ? `Anyone with the link will be able to view “${resume.title}”. You can disable the link later.`
            : `“${resume.title}” will no longer be available through its public link.`
        }
        confirmText={intent === "publish" ? "Publish & Copy Link" : "Disable Link"}
        cancelText="Cancel"
        icon={intent === "publish" ? Link2 : Link2Off}
        tone="default"
        loading={busy}
        onConfirm={() => void confirmAction()}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
      />
    </>
  );
}
