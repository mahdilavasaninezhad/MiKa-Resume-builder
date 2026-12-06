import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { TemplateRenderer } from "../builder/ResumePreview";
import type { Resume, ResumeTemplate } from "../../types/resume.types";
import { createEmptyResume } from "../../utils/createEmptyResume";

const TYPE_DURATION_MS = 1100;
const CYCLE_DURATION_MS = 1500;

const templates: ResumeTemplate[] = [
  "modern",
  "professional",
  "creative",
  "minimal",
  "compact",
];

const sample: Resume = {
  ...createEmptyResume("loading", {
    fullName: "Lorma Vensai",
    jobTitle: "Noveri Talem",
    email: "lorem@example.com",
    phoneNumber: "000 000 0000",
    city: "Velsora",
  }),
  id: "resume-loading-sample",
  createdAt: "",
  updatedAt: "",
  summary:
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Norem vitae est vel lectus posuere, vitae commodo arcu faucibus.",
  experiences: [
    {
      id: "sample-role",
      company: "Velora Norem",
      position: "Sorem Valen",
      location: "Velsora",
      startDate: "2021-01",
      endDate: "2024-06",
      current: false,
      description:
        "Donec sit amet nisl at arcu vehicula vehicula. Aenean et tortor vel massa sollicitudin varius.",
      order: 0,
    },
  ],
  educations: [
    {
      id: "sample-education",
      institution: "Vela Loris",
      degree: "Loren Vitae",
      field: "Novi Porta",
      location: "",
      startDate: "2017-01",
      endDate: "2021-01",
      description: "",
      order: 0,
    },
  ],
  skills: [
    { id: "sample-skill-1", name: "Velorum", level: "advanced", order: 0 },
    { id: "sample-skill-2", name: "Noveris", level: "intermediate", order: 1 },
    { id: "sample-skill-3", name: "Lortem", level: "intermediate", order: 2 },
  ],
};

export function ResumeLoadingOverlay({
  loading,
  onComplete,
}: {
  loading: boolean;
  onComplete: () => void;
}) {
  const [cycle, setCycle] = useState(0);
  const [reduceMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const latest = useRef({ loading, onComplete });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    latest.current = { loading, onComplete };
  }, [loading, onComplete]);

  useLayoutEffect(() => {
    if (reduceMotion && !loading) onComplete();
  }, [reduceMotion, loading, onComplete]);

  useLayoutEffect(() => {
    if (reduceMotion) return;

    const canvas = canvasRef.current;
    const stamp = stampRef.current;
    if (!canvas || !stamp) return;

    const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT);
    const textRuns: Array<{
      node: Text;
      original: string;
      letters: string[];
      start: number;
    }> = [];
    let letterCount = 0;

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!(node instanceof Text) || !node.data.trim()) continue;

      const original = node.data;
      const letters = Array.from(scrambleInk(original, letterCount));

      textRuns.push({ node, original, letters, start: letterCount });
      letterCount += letters.length;
      node.data = "";
    }

    const startedAt = performance.now();
    let requestId = 0;
    let visibleLetters = -1;
    let stamped = false;

    function frame(timestamp: number) {
      const elapsed = timestamp - startedAt;
      const progress = Math.min(elapsed / TYPE_DURATION_MS, 1);
      const nextVisible = Math.floor(letterCount * progress);

      if (nextVisible !== visibleLetters) {
        visibleLetters = nextVisible;

        for (const { node, letters, start } of textRuns) {
          const length = Math.max(
            0,
            Math.min(letters.length, visibleLetters - start),
          );
          const text = letters.slice(0, length).join("");

          if (node.data !== text) node.data = text;
        }
      }

      if (!stamped && elapsed >= TYPE_DURATION_MS) {
        stamped = true;
        stamp?.classList.remove("opacity-0", "scale-125");
      }

      if (elapsed >= CYCLE_DURATION_MS) {
        if (latest.current.loading) {
          setCycle((current) => current + 1);
        } else {
          latest.current.onComplete();
        }
        return;
      }

      requestId = window.requestAnimationFrame(frame);
    }

    requestId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(requestId);

      for (const { node, original } of textRuns) {
        node.data = original;
      }
    };
  }, [cycle, reduceMotion]);

  const template = templates[cycle % templates.length] ?? "modern";

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Loading Pulse"
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-auto w-[min(174px,calc(100vw_-_2rem))] max-h-none max-w-none overflow-visible border-0 bg-transparent p-0 backdrop:bg-slate-950/25 backdrop:backdrop-blur-md"
    >
      <span className="sr-only" role="status">
        Loading Pulse…
      </span>

      <div
        key={cycle}
        aria-hidden="true"
        inert
        dir="ltr"
        className="relative aspect-[794/1123] w-full overflow-hidden rounded-lg bg-white shadow-2xl ring-1 ring-black/10 [container-type:inline-size]"
      >
        <div
          ref={canvasRef}
          className="absolute left-0 top-0 h-[1123px] w-[794px] origin-top-left italic blur-[1.3px] [&_*]:!font-[cursive] [&_*]:!tracking-[-0.08em]"
          style={{ scale: "tan(atan2(100cqw, 794px))" }}
        >
          <TemplateRenderer resume={previewResume(template, reduceMotion)} />
        </div>

        <div
          ref={stampRef}
          className={`absolute bottom-7 right-3 -rotate-12 rounded-md border-[3px] border-emerald-700 bg-emerald-50/95 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-800 transition-[opacity,scale] duration-150 ${
            reduceMotion ? "" : "scale-125 opacity-0"
          }`}
        >
          Approved
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

function scrambleInk(text: string, offset = 0) {
  const strokes = ["ℓ", "ɾ", "ʃ", "ɱ", "ɷ", "ʋ", "ŋ", "ʅ", "ʒ"];

  return Array.from(text, (letter, index) =>
    /[\p{L}\p{N}]/u.test(letter)
      ? strokes[(offset + index * 7) % strokes.length]
      : letter,
  ).join("");
}

function previewResume(template: ResumeTemplate, staticPreview: boolean): Resume {
  if (!staticPreview) return { ...sample, template };

  return {
    ...sample,
    template,
    personal: {
      ...sample.personal,
      fullName: scrambleInk(sample.personal.fullName),
      jobTitle: scrambleInk(sample.personal.jobTitle),
      email: scrambleInk(sample.personal.email),
      city: scrambleInk(sample.personal.city),
      phoneNumber: "",
    },
    summary: scrambleInk(sample.summary),
    experiences: sample.experiences.map((item) => ({
      ...item,
      position: scrambleInk(item.position),
      company: scrambleInk(item.company),
      location: scrambleInk(item.location),
      description: scrambleInk(item.description),
    })),
    educations: sample.educations.map((item) => ({
      ...item,
      degree: scrambleInk(item.degree),
      institution: scrambleInk(item.institution),
      field: scrambleInk(item.field),
    })),
    skills: sample.skills.map((item) => ({
      ...item,
      name: scrambleInk(item.name),
    })),
  };
}