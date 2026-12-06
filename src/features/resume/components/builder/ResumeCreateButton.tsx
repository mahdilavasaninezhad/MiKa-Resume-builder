import { Plus } from "lucide-react";
import { ButtonSpinner } from "../../../../shared/components/feedback/ButtonSpinner";

export function ResumeCreateButton({
  onClick,
  disabled = false,
  loading = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading}
      onClick={onClick}
      className="pointer-events-auto shadow-button inline-flex w-fit max-w-full self-center items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold !text-[var(--bg)] !bg-[var(--accent)] transition-colors hover:!bg-[var(--bg)] hover:!text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {loading ? (
        <ButtonSpinner size={20} />
      ) : (
        <Plus size={20} aria-hidden="true" />
      )}
      New Resume
    </button>
  );
}