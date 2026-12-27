import "server-only";
import { DatabaseError } from "./db";

export const problem = (status: number, error: string) => Response.json({ error }, { status });

/** Runs a route and turns failures into a plain sentence. Details go to the log only. */
export async function answer(run: () => Promise<Response>, whenDown: string): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    console.error(error instanceof DatabaseError ? "Database:" : "Route:", error instanceof Error ? error.message : error);
    return problem(503, whenDown);
  }
}
