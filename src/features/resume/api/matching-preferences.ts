import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { supabase } from "../../../shared/lib/supabase";
import { useResume } from "./resume.queries";

const key = (userId: string) => ["matching-resume", userId] as const;

async function loadActiveResumeId(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("matching_preferences")
    .select("resume_id")
    .eq("owner_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data?.resume_id ?? null;
}

export function useActiveMatchingResume(userId: string | null) {
  return useQuery({
    queryKey: key(userId ?? ""),
    queryFn: () => loadActiveResumeId(userId!),
    enabled: Boolean(userId),
  });
}

export function useActiveFinalizedResume(userId: string | null) {
  const matching = useActiveMatchingResume(userId);
  const resume = useResume(matching.data ?? null);
  const isPending =
    Boolean(userId) &&
    (matching.isPending || (Boolean(matching.data) && resume.isPending));

  const candidate = resume.data;

  return {
    isPending,
    resume:
      candidate?.finalizedAt &&
      candidate.userId === userId &&
      candidate.id === matching.data
        ? candidate
        : null,
  };
}

export function useSetActiveMatchingResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      resumeId,
    }: {
      userId: string;
      resumeId: string | null;
    }) => {
      if (resumeId === null) {
        const { error } = await supabase
          .from("matching_preferences")
          .delete()
          .eq("owner_id", userId);

        if (error) throw error;
        return null;
      }

      const { data, error } = await supabase
        .from("matching_preferences")
        .upsert(
          { owner_id: userId, resume_id: resumeId },
          { onConflict: "owner_id" },
        )
        .select("resume_id")
        .single();

      if (error) throw error;
      return data.resume_id as string;
    },

    onSuccess: (resumeId, variables) => {
      queryClient.setQueryData(key(variables.userId), resumeId);
    },
  });
}