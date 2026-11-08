// Un sitio nuevo: el escenario genérico del estilo (cielo, luz, niebla, cámara, cartas) con la escena de Pisa.
import { Escenario } from "./escenario";
import { escena } from "./escena";
import type { Kit } from "./build";
export { loadKit } from "./escenario";
export class World extends Escenario { constructor(kit: Kit) { super(kit, escena); } }
