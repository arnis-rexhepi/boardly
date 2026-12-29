import { afterEach, vi } from "vitest";

/** A small in-memory localStorage, so code that saves the offline outbox runs the same as in a browser. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

vi.stubGlobal("localStorage", memoryStorage());

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});
