/** Punto de cada sección en el que se lee, en fracciones de su alto. Ahí llevan el índice y los enlaces. */
export const READING = [0, 0.78, 0.76, 0.76, 0.76, 0.76, 0.76, 0.5];
export const readingX = (section: number) => section - 1 + READING[section - 1];
