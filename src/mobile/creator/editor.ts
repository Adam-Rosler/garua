import {
  CLOTH, HAIR, NAME_MAX, NICK_MAX, SKIN,
  cleanName, cleanOwn, cleanProfile, ownLabel,
  type Own, type Profile as IdentityProfile,
} from '../../player/identity';
import { BODIES, OWN_ORIGINS, STEP, bodyIds, leadOf, ownOrigins, sexOf } from '../../player/own';
// Who is in the list, what the dice throw, what another body keeps, skins and heights: the same rules as on the computer.
import { BUILDS, FILTERS, FIVE, facePlace, heightOf, mixed, otherBody, randomOwn, skinsOf, suggested, type Filter } from '../../player/creator';
import { publicName } from '../../online/look';
import { STRANGER } from '../../online/names';
import { button, el, type Phone } from '../entry';
import { clothLabels } from '../wardrobe/palette';
import './editor.css';

// Shared 10x7 portrait sprite sheet of all 70 desktop/mobile bodies, loaded lazily only when the creator opens.
const FACES = new URL('../../ui/menu/creator/faces.webp', import.meta.url).href;
type Tab = 'body' | 'name' | 'origin' | 'style';
function faceStyle(node: HTMLElement, body: string) {
  const at = facePlace(body);
  node.style.backgroundImage = `url("${FACES}")`;
  node.style.backgroundSize = at.size;
  node.style.backgroundPosition = at.at;
}

export function creator(
  ui: Phone,
  back: () => void,
  save: (me: IdentityProfile) => Promise<void>,
  inGame: boolean,
) {
  const t = ui.say;
  const baseMe = cleanProfile(ui.profile.me);
  let throws = 0;
  let thrown = !baseMe.own;
  let own: Own = baseMe.own ? { ...baseMe.own } : randomOwn(bodyIds, '', throws++);
  let tab: Tab = 'body';
  let filter: Filter = 'todos';
  let saving = false;

  const list = ui.panel(t('Tu personaje', 'Your character'), back);
  list.classList.add('pc');

  // Compact live summary strip (portrait + name + origin/talent + colour chips + dice)
  const hero = el('div', 'pc-hero');
  const portrait = el('div', 'pc-portrait');
  portrait.setAttribute('aria-hidden', 'true');
  const meta = el('div', 'pc-meta');
  const nameEl = el('strong', 'pc-name');
  const subEl = el('span', 'pc-sub');
  const talentEl = el('small', 'pc-talent');
  const dots = el('div', 'pc-dots');
  meta.append(nameEl, subEl, talentEl, dots);
  const diceBtn = button(t('Al azar', 'Surprise me'), () => {
    own = randomOwn(filtered(), own.body, throws++);
    thrown = true;
    renderAll();
  }, undefined, 'pc-dice');
  diceBtn.dataset.creatorDice = 'true';
  hero.append(portrait, meta, diceBtn);

  // Four thumb-sized tabs
  const tabsBar = el('div', 'pc-tabs');
  tabsBar.setAttribute('role', 'tablist');
  const tabDefs: [Tab, string, string][] = [
    ['body', 'Cuerpo', 'Body'],
    ['name', 'Nombre', 'Name'],
    ['origin', 'Origen', 'Origin'],
    ['style', 'Estilo', 'Style'],
  ];
  const tabBtns = new Map<Tab, HTMLButtonElement>();
  for (const [id, es, en] of tabDefs) {
    const b = button(t(es, en), () => { tab = id; renderStage(); updateTabs(); }, undefined, 'pc-tab');
    b.dataset.creatorTab = id;
    b.setAttribute('role', 'tab');
    tabsBar.append(b);
    tabBtns.set(id, b);
  }

  const stage = el('div', 'pc-stage');
  const status = el('p', 'pc-status');
  status.setAttribute('role', 'status');

  const foot = el('div', 'pc-foot');
  const saveLabel = ui.invite
    ? t('Aplicar aquí', 'Apply here')
    : inGame
      ? t('Guardar y aplicar', 'Save & apply')
      : t('Usar este personaje', 'Use this character');
  const confirm = button(saveLabel, async () => {
    if (saving) return;
    saving = true;
    confirm.disabled = true;
    status.textContent = inGame ? t('Cargando cuerpo…', 'Loading body…') : '';
    const cleanedOwn = cleanOwn(own);
    if (!cleanedOwn) {
      saving = false; confirm.disabled = false;
      status.textContent = t('Elige un cuerpo válido.', 'Choose a valid body.');
      return;
    }
    const next = cleanProfile({
      ...baseMe,
      lead: leadOf(cleanedOwn.body),
      own: cleanedOwn,
      on: true,
    });
    try {
      await save(next);
    } catch {
      saving = false;
      confirm.disabled = false;
      status.textContent = t('No se pudo cargar este cuerpo. Revisa tu conexión.', 'Couldn’t load this body. Check your connection.');
    }
  }, 'check', 'ph-big pc-save');
  confirm.dataset.creatorSave = 'true';
  foot.append(status, confirm);

  if (baseMe.on) {
    const leadName = leadOf(own.body) === 'teo' ? 'Teo' : 'Maca';
    const revert = button(t(`Volver a ${leadName}`, `Switch back to ${leadName}`), async () => {
      if (saving) return;
      saving = true;
      revert.disabled = confirm.disabled = true;
      const next = cleanProfile({
        ...baseMe,
        lead: leadOf(own.body),
        own: cleanOwn(own) ?? baseMe.own,
        on: false,
      });
      try {
        await save(next);
      } catch {
        saving = false;
        revert.disabled = confirm.disabled = false;
        status.textContent = t('Sin conexión. Reintenta.', 'Offline. Try again.');
      }
    }, undefined, 'pc-revert');
    revert.dataset.creatorRevert = 'true';
    foot.append(revert);
  }

  list.append(hero, tabsBar, stage, foot);

  const filtered = () => bodyIds.filter(FILTERS[filter].f);
  function chooseBody(body: string) {
    if (!body || !Object.hasOwn(BODIES, body) || body === own.body) return;
    own = otherBody(own, body, thrown);
    updateSummary();
  }

  function updateSummary() {
    faceStyle(portrait, own.body);
    const o = OWN_ORIGINS[own.origin];
    const b = BODIES[own.body];
    nameEl.textContent = ownLabel(own);
    const sexTxt = sexOf(own.body) === 'f' ? t('Mujer', 'Woman') : t('Hombre', 'Man');
    subEl.textContent = `${sexTxt},\u00a0${b.years}\u00a0· ${heightOf(own.body, own.size).replace(' ', '\u00a0')}\u00a0· ${t(BUILDS[own.build + STEP].es, BUILDS[own.build + STEP].en)}`;
    talentEl.textContent = o.skill === 'focus' ? t('Calma al volante', 'Calm at the wheel') : t('Pies ligeros', 'Quick feet');
    dots.replaceChildren();
    const activeSwatches: [string, string][] = [];
    if (own.top) activeSwatches.push([t('Arriba', 'Top'), own.top]);
    if (own.bottom) activeSwatches.push([t('Abajo', 'Bottom'), own.bottom]);
    if (own.shoes) activeSwatches.push([t('Zapatos', 'Shoes'), own.shoes]);
    if (own.hair !== 'propio' && HAIR[own.hair]) activeSwatches.push([t('Pelo', 'Hair'), HAIR[own.hair].sw]);
    if (own.skin !== 'propio' && SKIN[own.skin]) activeSwatches.push([t('Piel', 'Skin'), SKIN[own.skin].sw]);
    for (const [label, hex] of activeSwatches) {
      const dot = el('i', 'pc-dot');
      dot.style.backgroundColor = hex;
      dot.title = label;
      dots.append(dot);
    }
  }

  function updateTabs() {
    for (const [id, b] of tabBtns) {
      const on = id === tab;
      b.setAttribute('aria-selected', String(on));
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function renderBody() {
    const items = filtered();
    const chips = el('div', 'pc-chips');
    for (const key of Object.keys(FILTERS) as Filter[]) {
      const f = FILTERS[key];
      const chip = button(t(f.t.es, f.t.en), () => {
        filter = key;
        const next = filtered();
        if (next.length && !next.includes(own.body)) chooseBody(next[0]);
        renderStage();
      }, undefined, 'pc-chip');
      chip.dataset.filter = key;
      chip.setAttribute('aria-pressed', String(key === filter));
      chips.append(chip);
    }

    const stepBar = el('div', 'pc-stepbar');
    const counter = el('b', 'pc-count');
    const syncCounter = () => {
      const idx = items.indexOf(own.body);
      counter.textContent = `${Math.max(0, idx) + 1} / ${items.length}`;
    };
    const stepBy = (d: 1 | -1) => {
      if (!items.length) return;
      const idx = items.indexOf(own.body);
      const next = items[(idx + d + items.length) % items.length];
      chooseBody(next);
      syncFaces();
    };
    const prevBtn = button('‹', () => stepBy(-1), undefined, 'pc-arrow');
    prevBtn.setAttribute('aria-label', t('Anterior', 'Previous'));
    const nextBtn = button('›', () => stepBy(1), undefined, 'pc-arrow');
    nextBtn.setAttribute('aria-label', t('Siguiente', 'Next'));
    stepBar.append(prevBtn, counter, nextBtn);

    const grid = el('div', 'pc-faces');
    const faceButtons: HTMLButtonElement[] = [];
    const syncFaces = () => {
      syncCounter();
      for (const fb of faceButtons) {
        const on = fb.dataset.body === own.body;
        fb.setAttribute('aria-pressed', String(on));
      }
      renderSizes();
    };
    for (const id of items) {
      const b = BODIES[id];
      const label = sexOf(id) === 'f' ? t(`Mujer, ${b.years} años`, `Woman, ${b.years}`) : t(`Hombre, ${b.years} años`, `Man, ${b.years}`);
      const fb = button('', () => {
        chooseBody(id);
        syncFaces();
      }, undefined, 'pc-face');
      fb.dataset.body = id;
      fb.setAttribute('aria-label', label);
      faceStyle(fb, id);
      grid.append(fb);
      faceButtons.push(fb);
    }

    const sizesBox = el('div', 'pc-sizes');
    const renderSizes = () => {
      sizesBox.replaceChildren();
      const hBlock = el('div', 'pc-scale');
      hBlock.append(el('span', 'pc-label', t('Estatura', 'Height')));
      const hRow = el('div', 'pc-seg');
      for (const v of FIVE) {
        const b = button(heightOf(own.body, v), () => {
          own.size = v;
          updateSummary();
          renderSizes();
        }, undefined, 'pc-seg-btn');
        b.dataset.size = String(v);
        b.setAttribute('aria-pressed', String(own.size === v));
        hRow.append(b);
      }
      hBlock.append(hRow);

      const bBlock = el('div', 'pc-scale');
      bBlock.append(el('span', 'pc-label', t('Contextura', 'Build')));
      const bRow = el('div', 'pc-seg');
      for (const v of FIVE) {
        const b = button(t(BUILDS[v + STEP].es, BUILDS[v + STEP].en), () => {
          own.build = v;
          updateSummary();
          renderSizes();
        }, undefined, 'pc-seg-btn');
        b.dataset.build = String(v);
        b.setAttribute('aria-pressed', String(own.build === v));
        bRow.append(b);
      }
      bBlock.append(bRow);
      sizesBox.append(hBlock, bBlock);
    };

    stage.append(chips, stepBar, grid, sizesBox);
    syncFaces();
  }

  function renderName() {
    const preview = el('p', 'pc-online-preview');
    preview.setAttribute('role', 'status');
    const syncPreview = () => {
      const shown = own.nick || own.name;
      const net = publicName(shown);
      if (net === STRANGER) {
        preview.dataset.state = 'filtered';
        preview.textContent = t(
          'En salas en línea aparecerás como Causa + número (en tu teléfono conserva el nombre).',
          'In online rooms you’ll appear as Causa + number (on your phone it stays as typed).'
        );
      } else if (!net) {
        preview.dataset.state = 'callsign';
        preview.textContent = t(
          'En salas en línea usarás el indicativo de la sala (Cóndor, Quilla, Pacífico…).',
          'In online rooms you’ll use the room callsign (Cóndor, Quilla, Pacífico…).'
        );
      } else {
        preview.dataset.state = 'ok';
        preview.textContent = t(`En salas en línea te verán como: ${net}`, `In online rooms others see: ${net}`);
      }
    };

    const makeField = (label: string, key: 'name' | 'nick', max: number, placeholder: string) => {
      const wrap = el('label', 'pc-field');
      wrap.append(el('span', 'pc-label', label));
      const input = document.createElement('input');
      input.type = 'text';
      input.value = own[key];
      input.maxLength = max * 2;
      input.placeholder = placeholder;
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.setAttribute('aria-label', label);
      input.dataset.creatorInput = key;
      let ime = false;
      const take = () => {
        if (ime) return;
        const v = cleanName(input.value, max, true);
        if (v !== input.value) {
          const at = Math.max(0, (input.selectionStart ?? v.length) - (input.value.length - v.length));
          input.value = v;
          try { input.setSelectionRange(at, at); } catch {}
        }
        own[key] = cleanName(v, max);
        updateSummary();
        syncPreview();
      };
      input.addEventListener('compositionstart', () => { ime = true; });
      input.addEventListener('compositionend', () => { ime = false; take(); });
      input.addEventListener('input', take);
      wrap.append(input);
      return { wrap, input };
    };

    const nameField = makeField(t('Nombre', 'Name'), 'name', NAME_MAX, t('Como quieras', 'Any name'));
    const nickField = makeField(t('Chapa (apodo)', 'Nickname'), 'nick', NICK_MAX, t('Opcional', 'Optional'));

    const tools = el('div', 'pc-name-tools');
    const suggest = button(t('Sugerir nombre y chapa', 'Suggest name & nickname'), () => {
      Object.assign(own, suggested(own));
      nameField.input.value = own.name;
      nickField.input.value = own.nick;
      updateSummary();
      syncPreview();
    }, undefined, 'pc-tool');
    suggest.dataset.creatorSuggest = 'true';
    const clearNames = button(t('Borrar', 'Clear'), () => {
      own.name = '';
      own.nick = '';
      nameField.input.value = '';
      nickField.input.value = '';
      updateSummary();
      syncPreview();
    }, undefined, 'pc-tool');
    tools.append(suggest, clearNames);

    const note = el('p', 'pc-note', t(
      'Sale en carteles, boxeo en Kennedy y, si entras a una sala, sobre tu personaje. Usa un nombre que puedan leer desconocidos.',
      'Appears on cards, Kennedy boxing and, when you join a room, above your character. Pick a name strangers may read.'
    ));
    const storyNote = el('p', 'pc-note', t(
      'Las historias con voces grabadas se juegan como Maca o Teo. Al terminar vuelves a tu personaje.',
      'Stories with recorded voices are played as Maca or Teo. Afterwards you return to your character.'
    ));

    syncPreview();
    stage.append(nameField.wrap, nickField.wrap, tools, preview, note, storyNote);
  }

  function renderOrigin() {
    const cards = el('div', 'pc-origins');
    for (const id of ownOrigins) {
      const o = OWN_ORIGINS[id];
      const on = own.origin === id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pc-origin';
      card.dataset.origin = id;
      card.setAttribute('aria-pressed', String(on));
      const talent = o.skill === 'focus'
        ? t('Talento: calma al volante · mejor frenado, control y temple en choques',
            'Talent: calm at the wheel · steadier braking, control and crash composure')
        : t('Talento: pies ligeros · corres más rápido y saltas más alto',
            'Talent: quick feet · faster sprint and higher jump');
      card.append(
        el('strong', '', t(o.title.es, o.title.en)),
        el('p', '', t(o.text.es, o.text.en)),
        el('p', 'pc-hook', t(o.hook.es, o.hook.en)),
        el('small', 'pc-badge', talent),
      );
      card.addEventListener('click', () => {
        own.origin = id;
        updateSummary();
        for (const c of cards.children) c.setAttribute('aria-pressed', String(c.getAttribute('data-origin') === id));
      });
      cards.append(card);
    }
    stage.append(cards);
  }

  function renderStyle() {
    const b = BODIES[own.body];
    const addRow = (
      title: string,
      key: 'top' | 'bottom' | 'shoes' | 'hair' | 'skin',
      items: { v: string; css: string; label: string }[],
    ) => {
      const block = el('div', 'pc-swatch-group');
      const head = el('div', 'pc-swatch-head');
      const current = el('span', 'pc-swatch-val');
      head.append(el('span', 'pc-label', title), current);
      const grid = el('div', 'pc-swatches');
      const sync = () => {
        const cur = own[key];
        const hit = items.find(it => it.v === cur) ?? items[0];
        current.textContent = hit.label;
        for (const btn of grid.children) {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-val') === cur));
        }
      };
      for (const it of items) {
        const btn = button('', () => {
          if (key !== 'skin') thrown = false; // chosen by hand: stays when the body changes
          own[key] = it.v;
          updateSummary();
          sync();
        }, undefined, 'pc-swatch');
        btn.dataset.part = key;
        btn.dataset.val = it.v;
        btn.title = it.label;
        btn.setAttribute('aria-label', `${title}: ${it.label}`);
        if (it.v === '' || it.v === 'propio') btn.dataset.orig = 'true';
        btn.style.setProperty('--pc-sw', it.css || '#28393e');
        grid.append(btn);
      }
      sync();
      block.append(head, grid);
      stage.append(block);
    };

    const clothItems = (part: 'top' | 'bottom' | 'shoes') => [
      { v: '', css: '', label: t('Original', 'Original') },
      ...CLOTH[part].map(hex => ({ v: hex, css: hex, label: clothLabels[hex] ? t(...clothLabels[hex]) : hex })),
    ];
    if (b.top) addRow(t('Arriba', 'Top'), 'top', clothItems('top'));
    if (b.bottom) addRow(t('Abajo', 'Bottom'), 'bottom', clothItems('bottom'));
    if (b.shoes) addRow(t('Zapatos', 'Shoes'), 'shoes', clothItems('shoes'));
    if (b.hair) {
      addRow(t('Cabello', 'Hair'), 'hair', Object.entries(HAIR).map(([v, x]) => ({
        v, css: x.sw, label: t(x.t.es, x.t.en),
      })));
    }
    const tones = skinsOf(own.body), all = Object.keys(SKIN);
    addRow(t('Piel', 'Skin'), 'skin', all.filter(k => tones.includes(k)).map(v => ({
      v, css: SKIN[v].sw, label: v === 'propio' ? t('Original', 'Original') : t(`Tono ${all.indexOf(v) + 1}`, `Tone ${all.indexOf(v) + 1}`),
    })));

    if (!b.top && !b.bottom) {
      stage.append(el('p', 'pc-note', t(
        'Este uniforme conserva sus colores. Para vestirte de otro color, escoge un cuerpo de calle o de oficina.',
        'This uniform keeps its colours. For other colours, choose a body in street or office clothes.'
      )));
    }
    stage.append(el('p', 'pc-note', t(
      'El corte de pelo viene con cada persona: si quieres otro, escoge otra cara.',
      'Each person comes with their haircut: for another one, choose another face.'
    )));

    const tools = el('div', 'pc-style-tools');
    const mix = button(t('Mezclar colores', 'Shuffle colours'), () => {
      Object.assign(own, mixed(own.body));
      updateSummary();
      renderStage();
    }, undefined, 'pc-tool');
    const orig = button(t('Colores originales', 'Original colours'), () => {
      thrown = false;
      own.top = own.bottom = own.shoes = '';
      own.hair = 'propio';
      own.skin = 'propio';
      updateSummary();
      renderStage();
    }, undefined, 'pc-tool');
    tools.append(mix, orig);
    stage.append(tools);
  }

  function renderStage() {
    stage.replaceChildren();
    stage.scrollTop = 0;
    if (tab === 'body') renderBody();
    else if (tab === 'name') renderName();
    else if (tab === 'origin') renderOrigin();
    else renderStyle();
  }

  function renderAll() {
    updateSummary();
    updateTabs();
    renderStage();
  }

  renderAll();
}
