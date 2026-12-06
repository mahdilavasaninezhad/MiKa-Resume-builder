import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { supabase } from "../../../shared/lib/supabase";
import type { Resume } from "../types/resume.types";

export interface PublishedResumeLink {
  slug: string;
  enabled: boolean;
}

const linkKey = (resumeId: string) => ["published-resume", resumeId] as const;

export function usePublishedResumeLink(resumeId: string | null) {
  return useQuery({
    queryKey: linkKey(resumeId ?? ""),
    queryFn: async (): Promise<PublishedResumeLink | null> => {
      const { data, error } = await supabase
        .from("published_resumes")
        .select("slug, enabled")
        .eq("resume_id", resumeId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(resumeId),
  });
}

export function useEnablePublishedResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      ownerId,
      resume,
    }: {
      ownerId: string;
      resume: Resume;
    }): Promise<PublishedResumeLink> => {
      if (!resume.finalizedAt) {
        throw new Error("Finalize the resume before publishing it.");
      }

      const { data: existing, error: lookupError } = await supabase
        .from("published_resumes")
        .select("slug")
        .eq("resume_id", resume.id)
        .maybeSingle();
      if (lookupError) throw lookupError;

      if (existing) {
        const { data, error } = await supabase
          .from("published_resumes")
          .update({
            title: resume.title,
            snapshot: resume,
            enabled: true,
          })
          .eq("slug", existing.slug)
          .select("slug, enabled")
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await supabase
        .from("published_resumes")
        .insert({
          owner_id: ownerId,
          resume_id: resume.id,
          title: resume.title,
          snapshot: resume,
          enabled: true,
        })
        .select("slug, enabled")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (link, variables) => {
      queryClient.setQueryData(linkKey(variables.resume.id), link);
    },
  });
}

export function useDisablePublishedResume() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      resumeId,
      slug,
    }: {
      resumeId: string;
      slug: string;
    }) => {
      const { data, error } = await supabase
        .from("published_resumes")
        .update({ enabled: false })
        .eq("slug", slug)
        .select("slug, enabled")
        .single();
      if (error) throw error;
      return { resumeId, data };
    },
    onSuccess: ({ resumeId, data }) => {
      queryClient.setQueryData(linkKey(resumeId), data);
    },
  });
}

export interface PublicResume {
  title: string;
  snapshot: Resume;
}

export async function getPublicResume(slug: string): Promise<PublicResume> {
  const { data, error } = await supabase.rpc("get_published_resume", {
    link_id: slug,
  });
  if (error) throw error;

  const record = Array.isArray(data) ? data[0] : data;
  if (
    !record ||
    typeof record !== "object" ||
    !("title" in record) ||
    !("snapshot" in record)
  ) {
    throw new Error("This resume link is unavailable.");
  }

  return record as PublicResume;
}
