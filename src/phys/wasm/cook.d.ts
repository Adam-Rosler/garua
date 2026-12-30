/** shape cooker for workers (tools/phys/cook.cpp), built by tools/phys/build_jolt.sh */
declare const init: (o?: { locateFile?: (f: string) => string; wasmBinary?: ArrayBuffer | Uint8Array }) => Promise<any>;
export default init;
