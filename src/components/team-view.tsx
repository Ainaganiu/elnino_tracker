"use client";

import { createClient } from "@aws-amplifygen3/backend-client-js";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import type { ReportCategory } from "@/lib/report-input";
import { ago, REPORT_LABELS } from "./labels";

// Both are public values, built into the page. Row level security decides what a signed-in moderator may do.
const url = process.env.AMPLIFY_BACKEND_URL;
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
// The session ends with the tab, so a shared computer does not stay signed in.
const backend = url && key ? createClient(url, key, { auth: { sessionStore: "sessionStorage" } }) : null;

interface Row { id: string; category: ReportCategory; note: string; lat: string; lon: string; created_at: string }

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return <section className="wrap enter max-w-[760px]! pt-10 pb-24"><h1>{title}</h1><div className="mt-8 flex flex-col items-start gap-6">{children}</div></section>;
}
const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "");

function NewPassword({ token }: { token: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { error } = await backend!.auth.resetPassword({ token, newPassword: field(event.currentTarget, "password") });
    if (error) return setMessage("That did not work. The link may be old, so ask for a new one.");
    router.replace("/team");
  }
  return (
    <Frame title="Choose a password">
      <form onSubmit={save} className="flex w-full flex-col items-start gap-6">
        <label className="w-full font-semibold">New password, at least 12 characters
          <input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" className="field block" />
        </label>
        <button type="submit" className="button button-main">Save password</button>
        <p role="status">{message}</p>
      </form>
    </Frame>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { error } = await backend!.auth.signIn.email({ email, password: field(event.currentTarget, "password") });
    if (!error) return onDone();
    setMessage(error.status === 401 ? "The email or password is wrong." : "Sign-in is not available right now. Try again in a minute.");
  }
  async function reset() {
    if (!email.includes("@")) return setMessage("Type your email first.");
    const { error } = await backend!.auth.requestPasswordReset({ email, redirectTo: `${location.origin}/team` });
    setMessage(error ? "The email was not sent. Try again in a minute." : "If this email has an account, a link is on its way.");
  }
  return (
    <Frame title="Moderate reports">
      <p>For the Heatwave team. Visitors never need to sign in.</p>
      <form onSubmit={signIn} className="flex w-full flex-col items-start gap-6">
        <label className="w-full font-semibold">Email
          <input type="email" required autoComplete="username" className="field block" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="w-full font-semibold">Password
          <input name="password" type="password" required autoComplete="current-password" className="field block" />
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="button button-main">Sign in</button>
          <button type="button" className="button button-line" onClick={reset}>Set or reset password</button>
        </div>
        <p role="status">{message}</p>
      </form>
    </Frame>
  );
}

const PAGE = 100;
/** The newest reports, or those older than the last one shown. */
function page(last?: Row) {
  const query = backend!.from("reports").select("id, category, note, lat, lon, created_at").order("created_at", { ascending: false }).order("id").limit(PAGE);
  return last ? query.or(`created_at.lt."${last.created_at}",and(created_at.eq."${last.created_at}",id.gt.${last.id})`) : query;
}

function Reports({ onSignedOut }: { onSignedOut: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let current = true;
    void page().then(({ data, error }) => {
      if (!current) return;
      setRows((data ?? []) as Row[]);
      setMore(data?.length === PAGE);
      if (error) setMessage("Reports did not load. Reload the page to try again.");
    });
    return () => { current = false; };
  }, []);

  async function loadMore() {
    setLoading(true);
    const { data, error } = await page(rows?.at(-1));
    setLoading(false);
    if (error) return setMessage("Older reports did not load. Try again.");
    setRows((all) => [...(all ?? []), ...((data ?? []) as Row[])]);
    setMore(data?.length === PAGE);
  }
  async function remove(id: string) {
    const { data, error } = await backend!.from("reports").delete().eq("id", id).select("id");
    setAsking(null);
    if (error || !data?.length) return setMessage("The report was not removed. Sign in again and retry.");
    setRows((all) => all?.filter((r) => r.id !== id) ?? null);
    setMessage("Report removed.");
  }
  return (
    <Frame title="Moderate reports">
      <button type="button" className="button button-line" onClick={async () => { await backend!.auth.signOut(); onSignedOut(); }}>Sign out</button>
      <p role="status">{message}</p>
      {!rows && <p>Loading reports…</p>}
      {rows?.length === 0 && <p>There are no reports from the last 24 hours.</p>}
      <ul className="w-full">
        {rows?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-4 border-t-[1.5px] border-black py-5">
            <div className="min-w-0 flex-[1_1_320px]">
              <strong className="font-semibold">{REPORT_LABELS[r.category]}</strong>
              {r.note && <p className="break-words">{r.note}</p>}
              <span className="text-[15px]">{ago(r.created_at)}, near {r.lat}, {r.lon}</span>
            </div>
            {asking === r.id
              ? <div className="flex gap-2.5"><button type="button" className="chip border-danger bg-danger text-white" onClick={() => remove(r.id)}>Remove for good</button><button type="button" className="chip" onClick={() => setAsking(null)}>Keep</button></div>
              : <button type="button" className="chip" onClick={() => setAsking(r.id)}>Remove<span className="sr-only"> report: {REPORT_LABELS[r.category]} {r.note}</span></button>}
          </li>
        ))}
      </ul>
      {more && <button type="button" className="button button-line" disabled={loading} onClick={loadMore}>Show older reports</button>}
    </Frame>
  );
}

export function TeamView() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"checking" | "out" | "in">("checking");
  const check = useCallback(() => backend?.auth.getSession().then(({ data }) => setState(data?.session ? "in" : "out")), []);
  useEffect(() => { void check(); }, [check]);

  if (!backend) return <Frame title="Moderate reports"><p>This page works once the app is online.</p></Frame>;
  if (token) return <NewPassword token={token} />;
  if (state === "checking") return <Frame title="Moderate reports"><p>Checking your sign-in…</p></Frame>;
  return state === "in" ? <Reports onSignedOut={() => setState("out")} /> : <SignIn onDone={() => setState("in")} />;
}
