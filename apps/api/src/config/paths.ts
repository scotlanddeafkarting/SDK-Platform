import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** apps/api (works from src/ and dist/). */
export const PROJECT_ROOT = path.resolve(here, '..', '..');
