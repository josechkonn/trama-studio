#!/usr/bin/env node
// Atajo: node scripts/comprobar-dinamismo.mjs <proyecto|video.mp4> [--recorte x,y,w,h]
// La lógica vive en resources/motor/comprobar-dinamismo.mjs (la misma que usa la revisión visual de la IA).
await import('../resources/motor/comprobar-dinamismo.mjs');
