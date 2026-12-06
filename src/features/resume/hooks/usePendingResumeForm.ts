import { useEffect } from "react";
import type { FieldValues, UseFormWatch } from "react-hook-form";
import type {
  PendingResumeSection,
  UpdateResumeInput,
} from "../types/resume.types";

export function usePendingResumeForm<T extends FieldValues>(
  section: PendingResumeSection,
  editingId: string | null,
  watch: UseFormWatch<T>,
  emptyValues: T,
  onUpdate: (data: UpdateResumeInput) => void,
) {
  useEffect(() => {
    const subscription = watch((values, { name }) => {
      if (!name) return;

      const current = { ...emptyValues, ...values };
      const isEmpty =
        editingId === null &&
        Object.keys(emptyValues).every(
          (key) =>
            JSON.stringify(current[key]) === JSON.stringify(emptyValues[key]),
        );

      onUpdate({
        pendingForms: {
          [section]: isEmpty ? null : { editingId, values: current },
        },
      });
    });

    return () => subscription.unsubscribe();
  }, [section, editingId, watch, emptyValues, onUpdate]);
}