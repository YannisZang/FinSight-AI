import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config, parse } from "dotenv";

export const rootEnvPath = resolve(__dirname, "../../../../.env");

config({ path: rootEnvPath, quiet: true });

export function readRootEnvValue(key: string): string | undefined {
  try {
    const value = parse(readFileSync(rootEnvPath))[key]?.trim();
    return value ? value : undefined;
  } catch {
    return undefined;
  }
}
