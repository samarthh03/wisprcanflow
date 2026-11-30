export async function api(path, options = {}) {
  const r = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers:
      options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
  });
  if (!r.ok) {
    let body;
    try {
      body = await r.json();
    } catch {}
    const error = new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `Request failed (${r.status})`,
    );
    error.status = r.status;
    throw error;
  }
  return r.json();
}
const DB = "our-solution-outbox";
function database() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("attempts", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function queue(op, value) {
  const d = await database();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(
      "attempts",
      ["getAll", "get"].includes(op) ? "readonly" : "readwrite",
    );
    const r = tx.objectStore("attempts")[op](value);
    let result;
    r.onsuccess = () => (result = r.result);
    tx.oncomplete = () => {
      d.close();
      resolve(result);
    };
    tx.onerror = () => {
      d.close();
      reject(tx.error);
    };
  });
}
export function formFor(item) {
  const f = new FormData();
  f.append("audio", item.blob, "attempt.wav");
  for (const [k, v] of Object.entries(item.fields))
    f.append(k, typeof v === "object" ? JSON.stringify(v) : v);
  return f;
}
let syncing = false;
export async function syncQueue(uid) {
  if (syncing || !navigator.onLine) return 0;
  syncing = true;
  let count = 0;
  try {
    for (const item of (await queue("getAll")).sort(
      (a, b) => (a.created || 0) - (b.created || 0),
    )) {
      if (item.uid !== uid) continue;
      const latest = await queue("get", item.id);
      if (!latest) continue;
      item.fields = latest.fields;
      if (item.fields.session_id.startsWith("offline:")) {
        const old = item.fields.session_id;
        const s = await api("/api/sessions", { method: "POST" });
        for (const other of await queue("getAll")) {
          if (other.uid === uid && other.fields.session_id === old) {
            other.fields.session_id = s.id;
            await queue("put", other);
          }
        }
        item.fields.session_id = s.id;
        await queue("put", item);
      }
      await api("/score", { method: "POST", body: formFor(item) });
      await queue("delete", item.id);
      count++;
    }
  } finally {
    syncing = false;
  }
  return count;
}

export async function dictateAudio(blob, language, clientTranscript = "") {
  const f = new FormData();
  f.append("audio", blob, "dictate.wav");
  f.append("language", language || "en-IN");
  if (clientTranscript) f.append("client_transcript", clientTranscript);
  return api("/api/dictate", { method: "POST", body: f });
}
