export function shouldApplyUpdate(
  existingUpdatedAt: Date | string | null | undefined,
  incomingUpdatedAt: Date | string
): boolean {
  if (!existingUpdatedAt) return true;
  const existingMs = new Date(existingUpdatedAt).getTime();
  const incomingMs = new Date(incomingUpdatedAt).getTime();
  if (Number.isNaN(incomingMs)) return false;
  if (Number.isNaN(existingMs)) return true;
  return incomingMs >= existingMs;
}

export async function withRetryBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelayMs = 250
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}
