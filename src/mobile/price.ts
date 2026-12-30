/** Keeps "S/" and its amount on one line. */
export const whole=(s:string)=>s.replace(/S\/ (?=\d)/g,'S/\u00a0');
