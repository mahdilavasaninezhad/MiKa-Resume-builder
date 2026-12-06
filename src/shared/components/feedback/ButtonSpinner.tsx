import { LoaderCircle } from "lucide-react";

export function ButtonSpinner({ size = 20 }: { size?: number }) {
  return (
    <LoaderCircle
      size={size}
      className="shrink-0 animate-spin"
      aria-hidden="true"
    />
  );
}