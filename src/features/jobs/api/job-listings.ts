import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../../shared/lib/supabase";
import type { Resume } from "../../resume/types/resume.types";

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  source: string;
  skills: string[];
  employmentType: string;
  postedAt: string;
}

export interface RankedJobListing extends JobListing {
  score: number;
}

function stringValue(...values: unknown[]): string {
  const value = values.find(
    (item) => typeof item === "string" && item.trim().length > 0,
  );
  return typeof value === "string" ? value.trim() : "";
}

function arrayValue(...values: unknown[]): string[] {
  const value = values.find((item) => Array.isArray(item) || typeof item === "string");
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  return typeof value === "string"
    ? value.split(/[,;|]/).map((item) => item.trim()).filter(Boolean)
    : [];
}

function mapJob(row: Record<string, unknown>): JobListing | null {
  const url = stringValue(row.url, row.job_url, row.application_url, row.link);
  const title = stringValue(row.title, row.job_title, row.position);
  if (!title || !/^https?:\/\//i.test(url)) return null;

  return {
    id: stringValue(row.id) || url,
    title,
    company: stringValue(row.company, row.company_name, row.employer),
    location: stringValue(row.location, row.city, row.work_location),
    description: stringValue(row.description, row.summary, row.details),
    url,
    source: stringValue(row.source, row.provider, row.board),
    skills: arrayValue(row.skills, row.keywords, row.tags),
    employmentType: stringValue(
      row.employment_type,
      row.job_type,
      row.contract_type,
    ),
    postedAt: stringValue(row.posted_at, row.created_at, row.published_at),
  };
}

export function useJobListings(enabled: boolean) {
  return useQuery({
    queryKey: ["job-listings"],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .limit(500)
        .abortSignal(signal);

      if (error) throw error;
      return (data as Record<string, unknown>[])
        .map(mapJob)
        .filter((job): job is JobListing => Boolean(job));
    },
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function rankJobsForResume(
  jobs: JobListing[],
  resume: Resume | null,
): RankedJobListing[] {
  if (!resume) return [];

  const role = normalize(resume.targetJobTitle || resume.personal.jobTitle);
  const city = normalize(resume.personal.city);
  const skills = resume.skills.map((skill) => normalize(skill.name)).filter(Boolean);
  const searchable = (job: JobListing) =>
    normalize(`${job.title} ${job.description} ${job.skills.join(" ")}`);

  return jobs
    .map((job) => {
      const text = searchable(job);
      let score = 0;
      if (role && text.includes(role)) score += 45;
      if (role) {
        const terms = role.split(/\s+/).filter((term) => term.length > 2);
        score += terms.filter((term) => text.includes(term)).length * 12;
      }
      score += skills.filter((skill) => text.includes(skill)).length * 8;
      if (city && normalize(job.location).includes(city)) score += 12;
      if (/remote|hybrid|دورکار/i.test(job.location) && !city) score += 5;
      return { ...job, score: Math.min(score, 100) };
    })
    .filter((job) => job.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 40);
}

function normalize(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[آأإ]/g, "ا")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[^\p{L}\p{N}\s+#.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
