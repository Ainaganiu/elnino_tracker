import "server-only";
import { AllowanceError } from "./allowance";
import { DatabaseError } from "./db";

export const problem = (status: number, error: string) => Response.json({ error }, { status });

/** Runs a route and turns failures into a plain sentence. Details go to the log only. */
export async function answer(run: () => Promise<Response>, whenDown: string): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AllowanceError) return problem(429, "Too many new places were looked up today. Choose a state capital in Nigeria, or try again tomorrow.");
    console.error(error instanceof DatabaseError ? "Database:" : "Route:", error instanceof Error ? error.message : error);
    return problem(503, whenDown);
  }
}
