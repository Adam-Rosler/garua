// Which room? Asked in the title menu while the city is still loading, so that a code from a friend can be typed at once.
// The connection itself is made by the room sheet when the street is open (session.ts).
import type { Ui } from '../ui';
import { getLang } from '../ui/core/lang';
import { roomLayer } from './layer';
import { validCode } from './protocol';
import './room.css';

/** 'plaza', 'new', a room code, or null when the player goes back */
export function askRoom(ui: Ui): Promise<string | null> {
  const t = (es: string, en: string) => getLang() === 'es' ? es : en, layer = roomLayer(ui);
  const el = <K extends keyof HTMLElementTagNameMap>(k: K, cls = '', s = '') => { const e = document.createElement(k); if (cls) e.className = 'rs-' + cls; if (s) e.textContent = s; return e; };
  const button = (label: string, run: () => void, cls = '') => { const b = el('button', cls, label); b.type = 'button'; b.setAttribute('data-nav', ''); b.onclick = run; return b; };
  return new Promise(done => {
    const sheet = el('dialog'), bar = el('div', 'bar'), title = el('div'), body = el('div', 'body'), pair = el('div', 'actions'), form = el('form', 'code'), code = el('input'), line = el('div', 'cloud');
    let open = true; const end = (r: string | null) => { if (!open) return; open = false; sheet.close(); layer.hide(); sheet.remove(); done(r); };
    sheet.id = 'sala'; sheet.lang = getLang(); sheet.setAttribute('aria-label', t('Multijugador', 'Multiplayer')); line.setAttribute('role', 'status');
    sheet.addEventListener('cancel', e => { e.preventDefault(); end(null); }); sheet.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); end(null); } });
    for (const k of ['mousedown', 'mouseup', 'wheel', 'touchstart', 'touchend', 'pointerdown', 'pointerup']) sheet.addEventListener(k, e => e.stopPropagation(), { passive: true });
    const back = button('×', () => end(null), 'close'); back.setAttribute('aria-label', t('Volver al menú', 'Back to the menu'));
    title.append(el('div', 'sup', 'GARÚA   /   LIMA'), el('h2', '', t('Con tus causas', 'Play together'))); bar.append(title, back);
    code.placeholder = t('Código', 'Room code'); code.setAttribute('aria-label', code.placeholder); code.autocomplete = 'off'; code.autocapitalize = 'characters'; code.spellcheck = false; code.maxLength = 12;
    const send = button(t('Entrar', 'Join'), () => { }); send.type = 'submit'; form.append(code, send);
    form.onsubmit = e => { e.preventDefault(); const v = code.value.toUpperCase().replace(/[\s-]/g, ''); if (validCode(v)) end(v); else line.textContent = t('El código tiene ocho caracteres.', 'Enter the eight-character code.'); };
    pair.append(button(t('Entrar a la plaza', 'Join public room'), () => end('plaza'), 'hot'), button(t('Crear sala privada', 'Create private room'), () => end('new'), 'alt'));
    body.append(el('p', '', t('Elige tu sala ahora. Entras solo cuando la ciudad esté lista.', 'Choose your room now. You join by yourself when the city is ready.')), pair, form,
      el('small', 'private', t('Compartes el personaje con su ropa, el nombre que le pusiste a uno propio, el vehículo y tu posición en el juego. Las salas privadas se abren con el enlace o el código.', 'Your in-game avatar and clothes, the name you gave a character of your own, your vehicle and position are shared. Anyone with the link or code can join a private room.')), line);
    sheet.append(bar, body); document.body.append(sheet); layer.show(sheet, () => end(null)); sheet.showModal();
  });
}
