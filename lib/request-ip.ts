import { headers } from "next/headers";
import { coldLoadIp } from "./request-guard";

/**
 * The caller's IP for the cold-load limit inside a server component, or undefined outside a
 * request (tests, build) where there is no caller to limit.
 */
export async function pageCallerIp(): Promise<string | undefined> {
  try {
    return coldLoadIp(await headers());
  } catch {
    return undefined;
  }
}
