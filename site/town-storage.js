// Shared by the installer, saved viewer and service worker.
export const savedPath = "/saved/nakazaki/";
const workerPath = "/town-sw.js?entry=5";
const control = "gemihub-nakazaki-state";
const prefix = "gemihub-nakazaki-pack-";
const pointer = savedPath + "active";
const required = ["index.html", "viewer.js", "viewer.css", "nakazaki.pmtiles", "shops.json", "licenses.txt"];
const types = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", json: "application/json", txt: "text/plain; charset=utf-8" };

function validate(pack) {
  if (pack?.areaId !== "nakazaki" || pack.formatVersion !== 1 || pack.timeZone !== "Asia/Tokyo" ||
      !Number.isFinite(Date.parse(pack.asOf)) || !/^[a-f0-9]{64}$/.test(pack.version) ||
      !Array.isArray(pack.bounds) || pack.bounds.length !== 4 || !pack.bounds.every(Number.isFinite) ||
      !Array.isArray(pack.files) || pack.files.length !== required.length ||
      !required.every(name => pack.files.some(f => f.name === name)) ||
      !pack.files.every(f => Number.isSafeInteger(f.size) && f.size > 0 && /^[a-f0-9]{64}$/.test(f.sha256)) ||
      pack.files.reduce((n, f) => n + f.size, 0) !== pack.totalBytes || pack.totalBytes > 10_000_000)
    throw new Error("街データの配信形式を確認できません。");
  return pack;
}

export async function checkPack(signal) {
  const response = await fetch("/town-pack/manifest.json", { cache: "no-store", signal });
  if (!response.ok) throw new Error("配信情報を取得できません。");
  return validate(await response.json());
}

export async function activePack() {
  if (!await caches.has(control)) return null;
  const response = await (await caches.open(control)).match(pointer);
  if (!response) return null;
  const { name, pack } = await response.json();
  validate(pack);
  if (!name.startsWith(prefix) || !await caches.has(name)) return null;
  const cache = await caches.open(name);
  const keys = new Set((await cache.keys()).map(key => new URL(key.url).pathname));
  return required.every(file => keys.has(savedPath + file)) ? { name, pack, cache } : null;
}

export async function readSavedTown() {
  if (!globalThis.caches) return null;
  const active = await activePack();
  if (!active) return null;
  const response = await active.cache.match(savedPath + "shops.json");
  return response && { asOf: active.pack.asOf, shops: await response.json() };
}

async function clean(keep) {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== keep) await caches.delete(name);
  }
}

export async function hasTownWorker() {
  const reg = await navigator.serviceWorker?.getRegistration("/");
  return reg?.active?.state === "activated" && reg.active.scriptURL === new URL(workerPath, location.origin).href;
}

export async function workerReady() {
  if (await hasTownWorker()) return;
  const reg = await navigator.serviceWorker.register(workerPath, { scope: "/" });
  const worker = reg.installing || reg.waiting || reg.active;
  if (!worker) throw new Error("保存画面を準備できません。");
  await new Promise((resolve, reject) => {
    function changed() {
      if (worker.state === "activated") resolve();
      else if (worker.state === "redundant") reject(new Error("保存画面を準備できません。"));
      else return;
      worker.removeEventListener("statechange", changed);
    }
    worker.addEventListener("statechange", changed);
    changed();
  });
}

async function downloadFile(file, signal, progress) {
  const response = await fetch("/town-pack/" + file.name + "?v=" + file.sha256,
    { signal, cache: "no-store", redirect: "error" });
  if (!response.ok || !response.body) throw new Error("ファイルを取得できません。");
  const reader = response.body.getReader();
  const bytes = new Uint8Array(file.size);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      throw new Error("ダウンロードサイズが一致しません。");
    }
    bytes.set(value, offset);
    offset += value.length;
    progress(value.length);
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (offset !== file.size || Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== file.sha256)
    throw new Error("保存ファイルの照合に失敗しました。");
  const type = types[file.name.split(".").pop()] || "application/octet-stream";
  return new Response(bytes, { headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff" } });
}

export async function installPack(pack, previousVersion, signal, progress) {
  validate(pack);
  return navigator.locks.request(control, { signal }, async () => {
    const previous = await activePack();
    if (previous?.pack.version === pack.version) { await workerReady(); return; }
    if (previous?.pack.version !== previousVersion) throw new Error("保存版が別のタブで変更されました。");
    await clean(previous?.name); // Recover partial staging caches after a browser shutdown.
    const name = prefix + crypto.randomUUID();
    try {
      await workerReady();
      const cache = await caches.open(name);
      for (const file of pack.files) {
        const response = await downloadFile(file, signal, progress);
        await cache.put(savedPath + file.name, response);
      }
      const state = await caches.open(control);
      signal.throwIfAborted();
      await state.put(pointer, Response.json({ name, pack }));
    } catch (error) {
      await caches.delete(name);
      throw error;
    }
    await clean(name);
  });
}

export async function deletePack() {
  await navigator.locks.request(control, async () => {
    await caches.delete(control);
    await clean();
  });
}
