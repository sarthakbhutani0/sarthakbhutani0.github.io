import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export const projectInputSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]*$/, "Lowercase letters, numbers and dashes only")
    .max(120)
    .default(""),
  summary: z.string().trim().min(10, "Summary must be at least 10 characters").max(300),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(20000),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
  techStack: z.array(z.string().trim().min(1).max(40)).max(24).default([]),
  coverImage: z.string().max(500).nullable().default(null),
  gallery: z.array(z.string().max(500)).max(24).default([]),
  liveUrl: z.union([z.string().url().max(500), z.literal("")]).default(""),
  repoUrl: z.union([z.string().url().max(500), z.literal("")]).default(""),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
});

export type ProjectInput = z.infer<typeof projectInputSchema>;

export interface Project extends ProjectInput {
  id: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

export interface MediaAsset {
  id: string;
  filename: string;
  originalName: string;
  url: string;
  mime: string;
  size: number;
  alt: string;
  sortOrder: number;
  createdAt: string;
}

export const mediaUpdateSchema = z.object({
  alt: z.string().trim().max(300).optional(),
});

/* ------------------------------------------------------------------ */
/* Text blocks                                                         */
/* ------------------------------------------------------------------ */

export interface TextBlock {
  key: string;
  label: string;
  value: string;
  updatedAt: string;
}

export const textBlocksUpdateSchema = z.record(z.string().max(20000));

/* ------------------------------------------------------------------ */
/* Site configuration                                                  */
/* ------------------------------------------------------------------ */

export const skillSchema = z.object({
  name: z.string().trim().min(1).max(40),
  level: z.number().int().min(0).max(100),
  category: z.string().trim().min(1).max(40),
});

export type Skill = z.infer<typeof skillSchema>;

export const sectionSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  enabled: z.boolean(),
});

export type SectionConfig = z.infer<typeof sectionSchema>;

export const siteConfigSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(300),
  email: z.union([z.string().email(), z.literal("")]),
  location: z.string().trim().max(120),
  availableForWork: z.boolean(),
  socials: z.object({
    github: z.string().max(300),
    linkedin: z.string().max(300),
    twitter: z.string().max(300),
    website: z.string().max(300),
  }),
  heroRoles: z.array(z.string().trim().min(1).max(60)).min(1).max(8),
  skills: z.array(skillSchema).max(60),
  sections: z.array(sectionSchema).max(20),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

export const siteConfigUpdateSchema = siteConfigSchema.partial();

/* ------------------------------------------------------------------ */
/* Custom pages                                                        */
/* ------------------------------------------------------------------ */

export const customPageInputSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]*$/, "Lowercase letters, numbers and dashes only")
    .max(120)
    .default(""),
  description: z.string().trim().max(300).default(""),
  content: z.string().trim().min(1, "Content is required").max(50000),
  enabled: z.boolean().default(true),
  showInNav: z.boolean().default(true),
});

export type CustomPageInput = z.infer<typeof customPageInputSchema>;

export interface CustomPage extends CustomPageInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Contact messages                                                    */
/* ------------------------------------------------------------------ */

export const contactInputSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().email("Please enter a valid email address").max(200),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(140),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(5000),
  // Honeypot field: real users never fill this in.
  company: z.string().max(200).optional().default(""),
});

export type ContactInput = z.infer<typeof contactInputSchema>;

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Database document                                                   */
/* ------------------------------------------------------------------ */

export interface Db {
  projects: Project[];
  media: MediaAsset[];
  textBlocks: TextBlock[];
  config: SiteConfig;
  pages: CustomPage[];
  messages: ContactMessage[];
}
