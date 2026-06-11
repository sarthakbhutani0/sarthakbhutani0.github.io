import type { Db } from "./schema";

const now = () => new Date().toISOString();

export function defaultDb(): Db {
  const t = now();
  return {
    config: {
      name: "Sarthak Bhutani",
      role: "Full-Stack Engineer",
      tagline:
        "I design and build fast, delightful products for the web — from pixel-perfect interfaces to resilient backend systems.",
      email: "sarthak475@gmail.com",
      location: "India",
      availableForWork: true,
      socials: {
        github: "https://github.com/sarthakbhutani0",
        linkedin: "",
        twitter: "",
        website: "",
      },
      heroRoles: [
        "Full-Stack Engineer",
        "UI/UX Craftsman",
        "Open Source Contributor",
        "Problem Solver",
      ],
      skills: [
        { name: "TypeScript", level: 92, category: "Languages" },
        { name: "JavaScript", level: 95, category: "Languages" },
        { name: "Python", level: 80, category: "Languages" },
        { name: "SQL", level: 78, category: "Languages" },
        { name: "React", level: 93, category: "Frontend" },
        { name: "Next.js", level: 90, category: "Frontend" },
        { name: "Tailwind CSS", level: 88, category: "Frontend" },
        { name: "Framer Motion", level: 75, category: "Frontend" },
        { name: "Node.js", level: 87, category: "Backend" },
        { name: "PostgreSQL", level: 80, category: "Backend" },
        { name: "Redis", level: 70, category: "Backend" },
        { name: "REST & GraphQL APIs", level: 85, category: "Backend" },
        { name: "Docker", level: 76, category: "DevOps" },
        { name: "AWS", level: 72, category: "DevOps" },
        { name: "CI/CD", level: 78, category: "DevOps" },
      ],
      sections: [
        { key: "hero", label: "Hero", enabled: true },
        { key: "about", label: "About", enabled: true },
        { key: "skills", label: "Skills", enabled: true },
        { key: "projects", label: "Projects", enabled: true },
        { key: "contact", label: "Contact", enabled: true },
      ],
    },
    textBlocks: [
      {
        key: "hero.headline",
        label: "Hero headline",
        value: "Building digital experiences that feel **effortless**.",
        updatedAt: t,
      },
      {
        key: "hero.subheadline",
        label: "Hero subheadline",
        value:
          "I turn ambitious ideas into polished, production-grade software — obsessing over the details users feel but never see.",
        updatedAt: t,
      },
      {
        key: "about.body",
        label: "About section body",
        value:
          "I'm a full-stack engineer who loves living at the intersection of **design and engineering**. Over the years I've shipped everything from real-time dashboards to developer tools, always with the same goal: software that feels fast, honest, and a little bit magical.\n\nWhen I'm not writing code you'll find me sketching interface ideas, contributing to open source, or reading about distributed systems. I believe the best products come from teams that sweat the small stuff — and I bring that energy to everything I build.",
        updatedAt: t,
      },
      {
        key: "contact.blurb",
        label: "Contact section blurb",
        value:
          "Have a project in mind, a role to fill, or just want to talk shop? My inbox is always open — I'll get back to you within a day or two.",
        updatedAt: t,
      },
      {
        key: "footer.note",
        label: "Footer note",
        value: "Designed & built with care.",
        updatedAt: t,
      },
    ],
    projects: [
      {
        id: "seed-project-1",
        title: "Pulseboard — Realtime Analytics",
        slug: "pulseboard-realtime-analytics",
        summary:
          "A realtime analytics dashboard streaming millions of events per day into live, explorable visualizations.",
        description:
          "## Overview\n\nPulseboard is a realtime analytics platform that ingests high-volume event streams and turns them into live dashboards with sub-second latency.\n\n## Highlights\n\n- WebSocket fan-out layer that streams aggregated metrics to thousands of concurrent clients\n- Time-series rollups with configurable granularity, backed by PostgreSQL and Redis\n- Drag-and-drop dashboard builder with shareable, access-controlled views\n\n## What I learned\n\nDesigning the aggregation pipeline taught me a lot about **backpressure** and graceful degradation — the UI stays responsive even when the firehose is at full blast.",
        tags: ["Web App", "Data"],
        techStack: ["Next.js", "TypeScript", "PostgreSQL", "Redis", "WebSockets"],
        coverImage: null,
        gallery: [],
        liveUrl: "",
        repoUrl: "",
        featured: true,
        published: true,
        sortOrder: 0,
        createdAt: t,
        updatedAt: t,
      },
      {
        id: "seed-project-2",
        title: "Forge CLI — Project Scaffolding",
        slug: "forge-cli-project-scaffolding",
        summary:
          "A developer CLI that scaffolds production-ready services with batteries-included testing, CI, and observability.",
        description:
          "## Overview\n\nForge is an opinionated command-line tool that spins up new services in seconds — complete with linting, tests, Dockerfiles, and CI pipelines.\n\n## Highlights\n\n- Template engine with composable presets (API, worker, frontend)\n- Interactive prompts with sensible, overridable defaults\n- Plugin system so teams can publish their own internal templates\n\n## Impact\n\nReduced new-service setup time from half a day to **under two minutes** for every team using it.",
        tags: ["Developer Tools", "Open Source"],
        techStack: ["Node.js", "TypeScript", "Commander", "GitHub Actions"],
        coverImage: null,
        gallery: [],
        liveUrl: "",
        repoUrl: "",
        featured: true,
        published: true,
        sortOrder: 1,
        createdAt: t,
        updatedAt: t,
      },
      {
        id: "seed-project-3",
        title: "Wander — Travel Journal PWA",
        slug: "wander-travel-journal-pwa",
        summary:
          "An offline-first progressive web app for capturing trips with photos, maps, and a beautiful timeline view.",
        description:
          "## Overview\n\nWander is an offline-first travel journal. Capture moments on the go — photos, notes, locations — and everything syncs when you're back online.\n\n## Highlights\n\n- Offline-first architecture with background sync and conflict resolution\n- Map-based timeline rendered with vector tiles\n- Image pipeline with client-side compression and lazy-loaded galleries\n\n## What I learned\n\nService workers are equal parts powerful and humbling. Getting *seamless* offline UX right required rethinking every data flow in the app.",
        tags: ["Web App", "Mobile"],
        techStack: ["React", "IndexedDB", "Service Workers", "Mapbox"],
        coverImage: null,
        gallery: [],
        liveUrl: "",
        repoUrl: "",
        featured: false,
        published: true,
        sortOrder: 2,
        createdAt: t,
        updatedAt: t,
      },
    ],
    media: [],
    pages: [],
    messages: [],
  };
}
