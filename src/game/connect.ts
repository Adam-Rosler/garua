import type { Game } from './game';
import type { Ui } from '../ui';
import { roomLayer } from '../online/layer';
import { getLang } from '../ui/core/lang';
import { desktopOnline } from './online';
import { createOnline } from '../online/session';

export function connectCity(g: Game) {
  const ui = g.ctx.ui as Ui;
  return createOnline(desktopOnline(g), getLang(), false, {
    ...roomLayer(ui),
    visible: () => g.free && !ui.busy && !!ui.hud_?.want && g.ctx.settings.user.hud && !ui.hud_.photo,
    allowKey: (automatic = false) => g.free && !g.hud.black && !ui.busy && !ui.hud_?.photo &&
      (automatic || !ui.binds.owner('KeyU')),
  });
}
