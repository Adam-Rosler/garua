// Layout of the vehicle storage buffer (in vec4 words) shared by render.ts, mesh.jobs.ts and shaders/vehicle.wgsl.
export const STRIDE = 28;
export const MODELS = 160, MODW = 22, REC0 = MODELS * MODW, RECW = 16, MAXREC = 6144, MAT0 = REC0 + MAXREC * RECW, MATS = 72, MATW = 64 * 6, LAT0 = MAT0 + MATS * MATW, LATS = 64, LATW = 448, WORDS = LAT0 + LATS * LATW;
export const LX = 9, LY = 5, LZ = 17, PANES = 384, DENTS = 400;
