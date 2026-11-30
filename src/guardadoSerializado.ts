/**
 * Wraps an async save so that two saves never run at once (the server writes one temporary file, and an older
 * save landing after a newer one would lose work). While one runs, later calls collapse into a single save of the
 * newest value; every caller's promise settles when that value, or a newer one, has been written.
 */
export function crearGuardadoSerializado<T>(guardar: (valor: T) => Promise<void>) {
  let enCurso: Promise<void> | null = null;
  let pendiente: { valor: T; promesa: Promise<void> } | null = null;

  const ejecutar = (valor: T): Promise<void> => {
    const p = guardar(valor).finally(() => {
      enCurso = null;
      if (pendiente) {
        const siguiente = pendiente;
        pendiente = null;
        enCurso = siguiente.promesa;
      }
    });
    enCurso = p;
    return p;
  };

  return (valor: T): Promise<void> => {
    if (!enCurso) return ejecutar(valor);
    if (pendiente) {
      pendiente.valor = valor;
      return pendiente.promesa;
    }
    const actual = enCurso;
    const entrada = { valor, promesa: Promise.resolve() };
    entrada.promesa = actual.catch(() => {}).then(() => ejecutar(entrada.valor));
    pendiente = entrada;
    return entrada.promesa;
  };
}
