interface Scheduler {
  yield?(): Promise<void>;
}

/**
 * Devuelve el control al navegador entre dos pasos pesados de la carga.
 * Así la página sigue respondiendo al dedo y al teclado mientras se prepara la escena.
 */
export function breathe(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: Scheduler };
  return scheduler?.yield ? scheduler.yield() : new Promise((next) => setTimeout(next));
}
