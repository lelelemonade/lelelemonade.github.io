const listeners = new Set<(message: string | null) => void>();
let current: string | null = null;

export function showSpeechFailure(message: string): void {
  current = message;
  listeners.forEach((listener) => listener(current));
}

export function clearSpeechFailure(): void {
  current = null;
  listeners.forEach((listener) => listener(current));
}

export function subscribeSpeechFailure(
  listener: (message: string | null) => void,
): () => void {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}
