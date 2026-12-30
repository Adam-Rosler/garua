import type { Painter } from '../../gfx/signs';

export interface ParkSign {
  pos: number[];
  yaw: number;
  w: number;
  h: number;
  kind: 'park' | 'dragon' | 'bike';
}

/** Lettering is painted once, on first approach, by the game's sign atlas. */
export function parkPainter(kind: ParkSign['kind']): Painter {
  return (g, w, h) => {
    g.fillStyle = kind === 'bike' ? '#2368a3' : '#eeeDE5';
    g.fillRect(0, 0, w, h);
    const text = (line: string, y: number, size: number, colour: string, weight = 600) => {
      g.fillStyle = colour;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = weight + ' ' + Math.round(size * h) + 'px sans-serif';
      g.fillText(line, w / 2, y * h, w * .94);
    };
    if (kind === 'park') {
      text('P A R Q U E', .236, .204, '#395143');
      text('DOMODOSSOLA', .65, .389, '#293731', 700);
    } else if (kind === 'dragon') {
      text('JARDÍN', .117, .071, '#39453c');
      text('DEL DRAGÓN', .202, .073, '#39453c');
      g.strokeStyle = '#38725e';
      g.lineWidth = .028 * w;
      // A continuous spiral meandering across the sign, with three fins.
      g.beginPath();
      g.moveTo(.18 * w, .635 * h);
      g.bezierCurveTo(-.03 * w, .38 * h, .68 * w, .657 * h, .689 * w, .359 * h);
      g.bezierCurveTo(.751 * w, .309 * h, .978 * w, .448 * h, .753 * w, .535 * h);
      g.stroke();
      g.fillStyle = '#a36339';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc((.294 + i * .115) * w, (.464 - .013 * i * i) * h, .031 * w, 0, 2 * Math.PI);
        g.fill();
      }
      text('Granito y cobre', .775, .064, '#574133');
      text('Miraflores', .894, .054, '#475c50', 500);
    } else {
      text('BICICLETAS', .383, .241, '#ffffff', 700);
      text('USO PÚBLICO', .72, .146, '#f5f5ed');
    }
  };
}
