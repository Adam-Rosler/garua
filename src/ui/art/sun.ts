/** path of n rays around a point */
export function rays22(x: number, y: number, n: number, R: number, t = .1) { let d = ''; for (let i = 0; i < n; i++) { const a = t + Math.PI * 2 * i / n, b = a + Math.PI / n; d += `M${x} ${y}L${(x + Math.cos(a) * R).toFixed(1)} ${(y + Math.sin(a) * R).toFixed(1)}L${(x + Math.cos(b) * R).toFixed(1)} ${(y + Math.sin(b) * R).toFixed(1)}z`; } return d; }
