import { z } from 'zod';

// Imported first by index.ts: zod v4 otherwise compiles fast-path parsers with
// `new Function` (R7: no eval at runtime). Schemas compile lazily, on first parse.
z.config({ jitless: true });
