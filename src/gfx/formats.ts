/** render target formats shared by every pass: albedo+ao, normal+roughness, metal/shading/p1/sky, velocity, emission+baked light (see shaders/gout.wgsl) */
export const GB: GPUTextureFormat[] = ['rgba8unorm-srgb', 'rgb10a2unorm', 'rgba8unorm', 'rg16float', 'rgba16float'];
export const HDR: GPUTextureFormat = 'rgba16float';
export const DEPTH: GPUTextureFormat = 'depth32float';
