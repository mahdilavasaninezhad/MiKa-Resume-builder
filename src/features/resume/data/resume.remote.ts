import { supabase } from "../../../shared/lib/supabase";
import { normalizeResumeAppearance } from "../utils/resumeAppearance";
import type {
  CreateResumeInput,
  Resume,
  UpdateResumeInput,
} from "../types/resume.types";
import type { ResumeRepository } from "./resume.repository";

interface ResumeRow {
  id: string;
  owner_id: string;
  title: string;
  document: Resume;
  created_at: string;
  finalized_at: string | null;
}

function fromRow(row: ResumeRow): Resume {
  const document = row.document;

  return {
    ...document,
    id: row.id,
    userId: row.owner_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: document.updatedAt || row.created_at,
    finalizedAt: row.finalized_at,
    appearance: normalizeResumeAppearance(document.appearance),
  };
}

function mergeResume(existing: Resume, update: UpdateResumeInput): Resume {
  return {
    ...existing,
    ...update,
    personal: update.personal
      ? { ...existing.personal, ...update.personal }
      : existing.personal,
    appearance: update.appearance
      ? {
          ...existing.appearance,
          ...update.appearance,
          sectionStyles:
            update.appearance.sectionStyles === undefined
              ? existing.appearance.sectionStyles
              : update.appearance.sectionStyles ?? {},
        }
      : existing.appearance,
    updatedAt: new Date().toISOString(),
  };
}

export class SupabaseResumeRepository implements ResumeRepository {
  async getResume(id: string): Promise<Resume | null> {
    const { data, error } = await supabase
      .from("resumes")
      .select("id, owner_id, title, document, created_at, finalized_at")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    return data ? fromRow(data as ResumeRow) : null;
  }

  async listResumes(userId: string): Promise<Resume[]> {
    const { data, error } = await supabase
      .from("resumes")
      .select("id, owner_id, title, document, created_at, finalized_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data as ResumeRow[]).map(fromRow);
  }

  async createResume(input: CreateResumeInput): Promise<Resume> {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError) throw authError;
    if (!authData.user) throw new Error("You are not logged in.");

    if (authData.user.id !== input.userId) {
      throw new Error("Resume owner does not match the current account.");
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    const resume: Resume = {
      ...input,
      id,
      createdAt: now,
      updatedAt: now,
      appearance: normalizeResumeAppearance(input.appearance),
    };

    const { data, error } = await supabase
      .from("resumes")
      .insert({
        id,
        owner_id: authData.user.id,
        title: resume.title,
        document: resume,
        finalized_at: input.finalizedAt ?? null,
      })
      .select("id, owner_id, title, document, created_at, finalized_at")
      .single();

    if (error) throw error;
    return fromRow(data as ResumeRow);
  }

  async updateResume(id: string, update: UpdateResumeInput): Promise<Resume> {
    const existing = await this.getResume(id);
    if (!existing) throw new Error("Resume was not found.");

    const updated = mergeResume(existing, update);
    const { data, error } = await supabase
      .from("resumes")
      .update({
        title: updated.title,
        document: updated,
        ...(update.finalizedAt !== undefined
          ? { finalized_at: update.finalizedAt }
          : {}),
      })
      .eq("id", id)
      .select("id, owner_id, title, document, created_at, finalized_at")
      .single();

    if (error) throw error;
    return fromRow(data as ResumeRow);
  }

  async deleteResume(id: string): Promise<void> {
    const { error } = await supabase.from("resumes").delete().eq("id", id);
    if (error) throw error;
  }
}