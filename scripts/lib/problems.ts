import type { ZodError } from "zod";

/** One line per problem, with the place it was found. */
export function problems(error: ZodError): string {
  const lines = error.issues.slice(0, 20).map((issue) => `  ${issue.path.join(".") || "(top level)"}: ${issue.message}`);
  if (error.issues.length > 20) lines.push(`  and ${error.issues.length - 20} more`);
  return lines.join("\n");
}
