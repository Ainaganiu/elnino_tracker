// PostToolUse hook: after Claude runs a real `git push`, asks Claude to scan the pushed changes with Claude Security.
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const command = input.tool_input?.command ?? "";
// The start of a line or a shell separator, then git with any global options, then push.
const push = /(?:^|[\n;&|(])\s*git(?:\s+-[cC]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[\w-]+(?:=\S+)?)*\s+push\b([^\n;&|]*)/.exec(command);
const changesNothing = push && /(?:^|\s)(?:--dry-run|-n|--delete|-d)(?:\s|$)/.test(push[1]);

if (push && !changesNothing && !input.tool_response?.interrupted) {
  console.log(JSON.stringify({
    systemMessage: "git push seen: asking for a Claude Security scan of what was pushed.",
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext:
        "This project's after-push hook: the user asked for a Claude Security scan after every push to GitHub. " +
        "If the push succeeded, load the claude-security:claude-security skill with the arguments " +
        "\"scan changes: the commits just pushed\" and follow it. Report the findings to the user. " +
        "Skip this if the push failed or had nothing new to send.",
    },
  }));
}
