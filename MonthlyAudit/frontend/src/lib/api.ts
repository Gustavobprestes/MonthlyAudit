const API_BASE = "/api/v1";

function resolveUrl(path: string): string {
  if (path.startsWith("http") || path.startsWith("/api/")) {
    return path;
  }
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = resolveUrl(path);
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    let detail = `Erro HTTP ${res.status}`;
    try {
      const errData = await res.json();
      if (errData?.detail) {
        detail =
          typeof errData.detail === "string"
            ? errData.detail
            : JSON.stringify(errData.detail);
      }
    } catch {
      // ignora erro de parse
    }
    const err: any = new Error(detail);
    err.response = { status: res.status, data: { detail } };
    throw err;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function apiDownloadPdf(
  path: string,
  payload: unknown,
  filename: string
): Promise<void> {
  const url = resolveUrl(path);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let detail = `Falha ao gerar PDF (HTTP ${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.detail) detail = String(errData.detail);
    } catch {
      // ignora
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export const apiRequest = apiFetch;

export const api = {
  get: async <T = any>(path: string): Promise<{ data: T }> => {
    const data = await apiFetch<T>(path, { method: "GET" });
    return { data };
  },
  post: async <T = any>(path: string, body?: unknown): Promise<{ data: T }> => {
    const data = await apiFetch<T>(path, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { data };
  },
  put: async <T = any>(path: string, body?: unknown): Promise<{ data: T }> => {
    const data = await apiFetch<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { data };
  },
  patch: async <T = any>(path: string, body?: unknown): Promise<{ data: T }> => {
    const data = await apiFetch<T>(path, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { data };
  },
  delete: async <T = any>(path: string): Promise<{ data: T }> => {
    const data = await apiFetch<T>(path, { method: "DELETE" });
    return { data };
  },
};

export default api;