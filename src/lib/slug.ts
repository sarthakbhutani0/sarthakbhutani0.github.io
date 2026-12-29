/** "Why an EKS pod is stuck" becomes "why-an-eks-pod-is-stuck". */
export const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");

/** Where a job sits on the home page, by the name on its box. */
export const jobAnchor = (label: string) => `work-${slugify(label)}`;
