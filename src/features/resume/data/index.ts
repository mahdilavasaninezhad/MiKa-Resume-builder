import { SupabaseResumeRepository } from "./resume.remote";

import type {
  ResumeRepository,
} from "./resume.repository";

export const resumeRepository:
  ResumeRepository =
    new SupabaseResumeRepository();
