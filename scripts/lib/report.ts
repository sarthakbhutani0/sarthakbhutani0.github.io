import { appendFileSync } from "node:fs";

const inPipeline = process.env.GITHUB_ACTIONS === "true";

/** GitHub reads one line per note, so line breaks have to be written as codes. */
const oneLine = (text: string) => text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

/** Shows up as a yellow note on the run's page in GitHub, and as a plain line elsewhere. */
export function warn(message: string) {
  console.log(inPipeline ? `::warning::${oneLine(message)}` : `Warning: ${message}`);
}

/** Shows up in red on the run's page, and makes the script finish as failed. */
export function fail(message: string) {
  console.log(inPipeline ? `::error::${oneLine(message)}` : `Error: ${message}`);
  process.exitCode = 1;
}

/** Goes into the log, and as Markdown onto the run's summary page. */
export function summarise(markdown: string) {
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n\n`);
}

/** Hands a value to later steps and jobs. */
export function output(name: string, value: string) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  else console.log(`${name}=${value}`);
}
