"use client";
// Draws this browser hosts. There are no accounts: the host key *is* the right to manage a draw.
const KEY = "spinonce:hosted";

export type Hosted = { id: string; key: string; title?: string; addedAt: number };

export function hostedDraws(): Hosted[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function hostKeyFor(id: string): string | null {
  return hostedDraws().find((d) => d.id === id)?.key ?? null;
}

export function rememberHost(id: string, key: string, title?: string) {
  const list = hostedDraws().filter((d) => d.id !== id);
  list.unshift({ id, key, title, addedAt: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200)));
}

export function forgetHost(id: string) {
  localStorage.setItem(KEY, JSON.stringify(hostedDraws().filter((d) => d.id !== id)));
}

/** The private link that lets anyone holding it manage the draw. The key sits in the #fragment, so it never reaches a server log. */
export const hostLink = (id: string, key: string) => `${window.location.origin}/host/d/${id}#key=${key}`;

export async function hostFetch(id: string, path: string, init: RequestInit = {}) {
  const key = hostKeyFor(id);
  const res = await fetch(`/api/draws/${id}${path}`, {
    ...init,
    headers: { "content-type": "application/json", "x-host-key": key ?? "", ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
  return body;
}

/** Like hostFetch, for binary bodies or responses (cover upload, preview image). */
export async function hostFetchRaw(id: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`/api/draws/${id}${path}`, {
    ...init,
    headers: { "x-host-key": hostKeyFor(id) ?? "", ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? "Something went wrong.");
  }
  return res;
}
