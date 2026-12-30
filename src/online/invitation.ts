export const validCode=(s:string)=>/^[A-HJ-NP-Z2-9]{8}$/.test(s);
// An obsolete or malformed fragment can offer the plaza, never a host,
// arbitrary text, a private-room creation command or a destination.
export function invitation(hash=globalThis.location?.hash??''): string {
  if(!/^#sala=/i.test(hash))return '';
  if(hash.length>14||!/^#sala=[a-z0-9]+$/i.test(hash))return 'invalid';
  const v=hash.slice(6).toUpperCase();
  return v==='PLAZA'?'plaza':validCode(v)?v:'invalid';
}
