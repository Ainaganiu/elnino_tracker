// Runs public/sw.js against small stand-ins for the browser's cache and network.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const code = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const pathOf = (key: string | { url: string }) => new URL(typeof key === "string" ? key : key.url, "https://site.test").pathname;

class Store {
  items = new Map<string, Response>();
  async match(key: string) { return this.items.get(pathOf(key))?.clone(); }
  async put(key: string, value: Response) { this.items.set(pathOf(key), value); }
  async delete(key: string) { return this.items.delete(pathOf(key)); }
  async keys() { return [...this.items.keys()].map((path) => ({ url: `https://site.test${path}` })); }
}

/** Installs and activates the worker. `online` says which paths the network answers, with version `v`. */
async function update(stores: Map<string, Store>, v: string, online: (path: string) => boolean) {
  const listeners: Record<string, (event: object) => void> = {};
  const caches = {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new Store()).get(name)!,
    keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name),
  };
  const fetch = async (path: string) => {
    if (!online(path)) throw new TypeError("offline");
    return new Response(path.startsWith("/_next/") ? "file" : `<script src="/_next/static/${v}${path.replaceAll("/", "-")}.js"></script>`);
  };
  runInNewContext(code, { self: { addEventListener: (name: string, run: (event: object) => void) => { listeners[name] = run; }, skipWaiting() {}, clients: { claim: async () => {} } }, caches, fetch, URL, Response, Set, Promise, setTimeout, location: { origin: "https://site.test" } });
  for (const name of ["install", "activate"]) {
    let work: Promise<unknown> = Promise.resolve();
    listeners[name]({ waitUntil: (p: Promise<unknown>) => { work = p; } });
    await work;
  }
  return stores.get([...stores.keys()].at(-1)!)!;
}
const versionOf = async (store: Store, page: string) => /static\/(\w+)/.exec(await (await store.match(page))?.text() ?? "")?.[1];

test("an update without a connection keeps the pages saved before it", async () => {
  const stores = new Map([["heatwave-old", new Store()]]);
  const old = stores.get("heatwave-old")!;
  await old.put("/first-aid", new Response('<script src="/_next/static/one-first-aid.js"></script>'));
  await old.put("/_next/static/one-first-aid.js", new Response("file"));
  const now = await update(stores, "two", () => false);
  assert.equal(await versionOf(now, "/first-aid"), "one");
  assert.ok(await now.match("/_next/static/one-first-aid.js"), "with its script");
  assert.equal(stores.size, 1, "and the old store is gone");
});
test("a page whose script did not arrive never replaces one that works", async () => {
  const stores = new Map([["heatwave-old", new Store()]]);
  const old = stores.get("heatwave-old")!;
  await old.put("/first-aid", new Response('<script src="/_next/static/one-first-aid.js"></script>'));
  await old.put("/_next/static/one-first-aid.js", new Response("file"));
  const now = await update(stores, "two", (path) => path !== "/_next/static/two-first-aid.js");
  assert.deepEqual([await versionOf(now, "/first-aid"), await versionOf(now, "/map")], ["one", "two"]);
});
