import { Link2 } from "lucide-react";
import { useState } from "react";

import { ConfirmModal } from "../../../../shared/components/feedback/ConfirmModal";

export function PublishResumeCard({ title }: { title: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shadow-button inline-flex min-h-7 items-center justify-center gap-2 rounded-lg px-3 !text-xs !font-semibold !text-[var(--bg)] !bg-[var(--warning)] hover:!text-[var(--warning)] hover:!bg-[var(--bg)]"
      >
        <Link2 size={16} aria-hidden="true" />
        Publish &amp; Copy Link
      </button>

      <ConfirmModal
        open={open}
        title="Publish this resume online?"
        description={`“${title}” is currently private. Once sharing is connected, anyone with the link will be able to view the published version until you disable the link. Online sharing is currently unavailable.`}
        confirmText="Done"
        cancelText="Cancel"
        icon={Link2}
        tone="default"
        onConfirm={() => setOpen(false)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}