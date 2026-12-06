import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { resumeRepository } from "../data";
import { supabase } from "../../../shared/lib/supabase";
import type {
  CreateResumeInput,
  UpdateResumeInput,
} from "../types/resume.types";
import { resumeKeys } from "./resume.keys";

export function useResume(id: string | null) {
  return useQuery({
    queryKey: resumeKeys.detail(id ?? ""),
    queryFn: () => resumeRepository.getResume(id!),
    enabled: Boolean(id),
  });
}

export function useResumes(userId: string | null) {
  return useQuery({
    queryKey: resumeKeys.list(userId ?? ""),
    queryFn: () => resumeRepository.listResumes(userId!),
    enabled: Boolean(userId),
  });
}

export function useCreateResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateResumeInput) =>
      resumeRepository.createResume(data),

    onSuccess: (resume) => {
      queryClient.invalidateQueries({
        queryKey: resumeKeys.list(resume.userId),
      });

      queryClient.setQueryData(resumeKeys.detail(resume.id), resume);

      if (resume.finalizedAt) {
        void queryClient.invalidateQueries({
          queryKey: ["matching-resume", resume.userId],
        });
      }
    },
  });
}

export function useUpdateResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateResumeInput;
    }) => resumeRepository.updateResume(id, data),

    onSuccess: (resume) => {
      queryClient.setQueryData(resumeKeys.detail(resume.id), resume);

      queryClient.invalidateQueries({
        queryKey: resumeKeys.list(resume.userId),
      });

      if (resume.finalizedAt) {
        void queryClient.invalidateQueries({
          queryKey: ["matching-resume", resume.userId],
        });
      }
    },
  });
}

export function useResetResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      userId,
      data,
    }: {
      id: string;
      userId: string;
      data: UpdateResumeInput;
    }) => {
      const { error: matchingError } = await supabase
        .from("matching_preferences")
        .delete()
        .eq("owner_id", userId)
        .eq("resume_id", id);

      if (matchingError) throw matchingError;

      const { error: publicationError } = await supabase
        .from("published_resumes")
        .delete()
        .eq("owner_id", userId)
        .eq("resume_id", id);

      if (publicationError) throw publicationError;

      return resumeRepository.updateResume(id, data);
    },

    onSuccess: (resume, variables) => {
      queryClient.setQueryData(resumeKeys.detail(resume.id), resume);

      queryClient.invalidateQueries({
        queryKey: resumeKeys.list(resume.userId),
      });

      queryClient.invalidateQueries({
        queryKey: ["matching-resume", variables.userId],
      });

      queryClient.removeQueries({
        queryKey: ["published-resume", resume.id],
      });
    },
  });
}

export function useDeleteResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      userId,
    }: {
      id: string;
      userId: string;
    }) => {
      const { error: matchingError } = await supabase
        .from("matching_preferences")
        .delete()
        .eq("owner_id", userId)
        .eq("resume_id", id);

      if (matchingError) throw matchingError;

      const { error: publicationError } = await supabase
        .from("published_resumes")
        .delete()
        .eq("owner_id", userId)
        .eq("resume_id", id);

      if (publicationError) throw publicationError;

      return resumeRepository.deleteResume(id);
    },

    onSuccess: (_, variables) => {
      queryClient.removeQueries({
        queryKey: resumeKeys.detail(variables.id),
      });

      queryClient.invalidateQueries({
        queryKey: resumeKeys.list(variables.userId),
      });

      queryClient.invalidateQueries({
        queryKey: ["matching-resume", variables.userId],
      });
    },
  });
}