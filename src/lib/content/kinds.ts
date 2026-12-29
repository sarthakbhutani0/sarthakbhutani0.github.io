/** The fixed lists behind the content. They live apart from schema.ts so public pages can use them without its large checking library. */
export const SECTIONS = ["work", "labs", "skills", "certifications", "writing", "questions", "contact"] as const;
export const JOB_KINDS = ["job", "freelance"] as const;
/** Used in a job, used in something built outside one, finished an exam or a course in it, or still learning it. */
export const LEVELS = ["work", "built", "exam", "learning"] as const;
export const POST_KINDS = ["article", "note", "cheatsheet"] as const;
export const RESOURCE_KINDS = ["video", "course", "book", "docs", "tool", "article"] as const;
