// Shortcut for the AI and for the terminal: the tool lives in the engine.
import { principal } from '../resources/motor/fuentes.mjs';

await principal(process.argv.slice(2));
