/**
 * Why a clip did not come out, and so what the queue may do next:
 * saldo (try another account) · limite (this account rests until `hasta`) · sesion (the user signs in again) ·
 * inusual (all Flow stops) · rechazo / pedido (the request itself: nobody else gets it) · red / interfaz (nothing was
 * spent, another source may do it) · incierto (it may have been charged: never repeated by itself).
 * `dejarAbierta`: Flow is asking the user something, so its window stays open and comes to the front.
 */
export class ErrorOmni extends Error {
  constructor(motivo, mensaje, { hasta = null, dejarAbierta = false } = {}) {
    super(mensaje);
    this.name = 'ErrorOmni';
    this.motivo = motivo;
    this.hasta = hasta;
    this.dejarAbierta = dejarAbierta;
  }
}
