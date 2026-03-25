export async function apiFetch(url: string, options?: RequestInit): Promise<any> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText} — ${url}`);
        return await res.json();
    } finally {
        clearTimeout(timeout);
    }
}

export function ok(data: unknown): string {
    return JSON.stringify(data, null, 2);
}

export function err(message: string): string {
    return JSON.stringify({ error: message });
}
