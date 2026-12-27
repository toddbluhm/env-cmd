import type { SetEnvVarOptions } from './types.js';
/** Load environment variables into the current process, e.g. in a test setup hook. */
export declare function SetEnvVars({ envFile, rc, verbose, noOverride }?: SetEnvVarOptions): Promise<void>;
