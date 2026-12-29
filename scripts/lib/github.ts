/** The few GitHub calls the pipeline makes, with the token every workflow run is given. */
async function github<T>(path: string): Promise<T | null> {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      "x-github-api-version": "2022-11-28",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return (await response.json()) as T;
}

export interface PagesSite {
  /** With a trailing slash, for example https://octocat.github.io/site/ */
  html_url: string;
  build_type: "workflow" | "legacy";
}

/** Where GitHub Pages serves this repository, or null when Pages is off. */
export const pagesSite = () => github<PagesSite>("/pages");

/** The live site's address, without a trailing slash. Pages may say http until a new domain's certificate is ready. */
export function siteAddress(site: PagesSite) {
  const { host, pathname } = new URL(site.html_url);
  const basePath = pathname.replace(/\/+$/, "");
  return { url: `https://${host}${basePath}`, basePath };
}

/** Whether only main can use an environment, and with it the secrets in there. */
export async function onlyForMain(environment: string): Promise<boolean> {
  const found = await github<{ deployment_branch_policy: { custom_branch_policies: boolean } | null }>(`/environments/${environment}`);
  if (!found?.deployment_branch_policy?.custom_branch_policies) return false;
  const list = await github<{ branch_policies: { name: string }[] }>(`/environments/${environment}/deployment-branch-policies`);
  return Boolean(list?.branch_policies.every(({ name }) => name === "main"));
}

/** How many runs of a workflow have failed since a moment in time. */
export async function failuresSince(workflow: string, since: Date): Promise<number> {
  const query = new URLSearchParams({ status: "failure", created: `>=${since.toISOString().slice(0, 19)}Z`, per_page: "1" });
  return (await github<{ total_count: number }>(`/actions/workflows/${workflow}/runs?${query}`))?.total_count ?? 0;
}
