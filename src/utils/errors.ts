/** Extract a safe, user friendly message from an unknown error. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.';
}
