/** The CyberMP client runtime has no `structuredClone`; inventory data is plain JSON. */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
