import { STUDIO_COLORS, STUDIO_DECOR, STUDIO_SLOTS, type StudioDecor, type StudioDecorKind, type StudioSlot } from '../shared/vibe-studio.ts';

type Escape = (text: unknown) => string;
const names: Record<StudioDecorKind, string> = {
  sofa: 'Sofa', armchair: 'Armchair', bed: 'Bed', 'dining-table': 'Dining set', desk: 'Writing desk',
  lamp: 'Floor lamp', plant: 'Potted plant', shelf: 'Bookcase', sign: 'Sign', terminal: 'Terminal',
};
const positions: Record<StudioSlot, string> = {
  'front-left': 'Front left', 'front-right': 'Front right', 'left-wall': 'Left wall', 'right-wall': 'Right wall',
};
const palette = ['Amber', 'Lagoon', 'Slate blue', 'Orchid', 'Linen', 'Sage'];
const iconPaths: Record<StudioDecorKind | 'empty', string> = {
  empty: 'M12 6v12 M6 12h12',
  sofa: 'M4 12V9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3 M3 11a2 2 0 0 1 2 2v1h14v-1a2 2 0 0 1 2-2v6H3z M5 17v2m14-2v2 M12 7v6',
  armchair: 'M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3 M4 10a2 2 0 0 1 2 2v2h12v-2a2 2 0 0 1 2-2v7H4z M7 17v3m10-3v3',
  bed: 'M3 18V8m0 6h18v6m-18-4h18 M4 10h5v4H4z M10 9h8a3 3 0 0 1 3 3v2H10z',
  'dining-table': 'M6 10h12m-6 0v8m-3 0h6 M3 8v7h4m-4 0v4m4-4v4m14-11v7h-4m4 0v4m-4-4v4 M10 6h4l-1 4h-2z',
  desk: 'M2 13h20 M4 13v7m16-7v7 M6 4h10v6H6z M11 10v3m5 3h3',
  plant: 'M7 15h10l-2 6H9z M12 15v-4m0 2C6 13 5 9 5 7c5 0 7 3 7 6zm0-3c0-5 3-7 7-7 0 4-2 7-7 7z',
  lamp: 'M9 4h6l3 8H6z M12 12v7m-4 1h8',
  shelf: 'M5 4v16m14-16v16M5 5h14M5 12h14M5 19h14 M8 8v3m3-4v4m4 3 1 4m-6-3v3',
  sign: 'M4 5h16v9H4z M12 14v6m-4 0h8 M7 9h10',
  terminal: 'M4 4h16v11H4z M7 19h10l2 2H5z M12 15v4m-5-9 2 2-2 2m5-1h3',
};

function glyph(kind: StudioDecorKind | 'empty') {
  return `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[kind]}"/></svg>`;
}
function tileContent(slot: StudioSlot, kind?: StudioDecorKind, color?: string) {
  const finish = kind && STUDIO_COLORS.find((candidate) => candidate === color);
  return `<span class="studio-furniture-icon"${finish ? ' style="color:' + finish + '"' : ''}>${glyph(kind ?? 'empty')}</span><span><small>${positions[slot]}</small><strong>${kind ? names[kind] : 'Add furniture'}</strong></span>`;
}
const tileOrder: readonly StudioSlot[] = ['left-wall', 'right-wall', 'front-left', 'front-right'];

export function roomPalette(decor: readonly StudioDecor[], selected: StudioSlot, escape: Escape) {
  const itemFor = (slot: StudioSlot) => decor.find((item) => item.slot === slot);
  const tiles = tileOrder.map((slot) => {
    const item = itemFor(slot);
    return `<button type="button" data-studio-action="choose-slot" data-target="${slot}" aria-pressed="${selected === slot}" aria-controls="studio-field-${slot}">${tileContent(slot, item?.kind, item?.color)}</button>`;
  }).join('');
  const fields = STUDIO_SLOTS.map((slot) => {
    const item = itemFor(slot), app = item?.app, term = item?.kind === 'terminal';
    return `<fieldset id="studio-field-${slot}" class="studio-slot-fields" data-studio-slot="${slot}" ${selected === slot ? '' : 'hidden'}>
      <legend>${positions[slot]}</legend>
      <div class="studio-form-grid"><label>Furniture<select name="${slot}" data-furniture-select>
        <option value="">Empty space</option>${STUDIO_DECOR.map((kind) => `<option value="${kind}"${item?.kind === kind ? ' selected' : ''}>${names[kind]}</option>`).join('')}</select></label>
        <label>Finish<select name="${slot}-color" data-furniture-finish>${STUDIO_COLORS.map((color, i) => `<option value="${color}"${item?.color === color ? ' selected' : ''}>${palette[i]}</option>`).join('')}</select></label></div>
      <label data-slot-label ${item?.kind === 'sign' || term ? '' : 'hidden'}>Display label<input name="${slot}-label" maxlength="36" value="${escape(item?.label)}"></label>
      <div data-slot-app ${term ? '' : 'hidden'} class="studio-form-grid">
        <label>Terminal app<select name="${slot}-app" data-furniture-app><option value="">None</option>${(['note','counter','poll'] as const).map((kind) => `<option value="${kind}"${app?.kind === kind ? ' selected' : ''}>${kind}</option>`).join('')}</select></label>
        <label data-slot-text ${app ? '' : 'hidden'}>App text<input name="${slot}-text" value="${escape(app?.text)}" maxlength="180"${term && app ? ' required' : ''}></label>
        <label data-slot-poll ${app?.kind === 'poll' ? '' : 'hidden'}>Poll option A<input name="${slot}-a" value="${escape(app?.kind === 'poll' ? app.options[0] : '')}" maxlength="30"${term && app?.kind === 'poll' ? ' required' : ''}></label>
        <label data-slot-poll ${app?.kind === 'poll' ? '' : 'hidden'}>Poll option B<input name="${slot}-b" value="${escape(app?.kind === 'poll' ? app.options[1] : '')}" maxlength="30"${term && app?.kind === 'poll' ? ' required' : ''}></label>
      </div></fieldset>`;
  }).join('');
  return `<div class="studio-floor-plan" role="group" aria-label="Furniture positions">${tiles}<span class="studio-entry-mark" aria-hidden="true">Entrance</span></div>${fields}`;
}

export function selectFurnitureSlot(form: HTMLFormElement, selected: StudioSlot) {
  for (const tile of form.querySelectorAll<HTMLButtonElement>('[data-studio-action="choose-slot"]'))
    tile.setAttribute('aria-pressed', String(tile.dataset.target === selected));
  for (const fields of form.querySelectorAll<HTMLElement>('[data-studio-slot]')) fields.hidden = fields.dataset.studioSlot !== selected;
}

export function refreshFurnitureSlot(form: HTMLFormElement, selected: StudioSlot) {
  const group = form.querySelector<HTMLElement>(`[data-studio-slot="${selected}"]`);
  if (!group) return;
  const kind = (form.elements.namedItem(selected) as HTMLSelectElement).value as StudioDecorKind | '';
  const tile = form.querySelector<HTMLElement>(`[data-studio-action="choose-slot"][data-target="${selected}"]`)!;
  tile.innerHTML = tileContent(selected, kind || undefined, (form.elements.namedItem(selected + '-color') as HTMLSelectElement).value);
  const app = (form.elements.namedItem(selected + '-app') as HTMLSelectElement).value;
  group.querySelector<HTMLElement>('[data-slot-label]')!.hidden = kind !== 'sign' && kind !== 'terminal';
  group.querySelector<HTMLElement>('[data-slot-app]')!.hidden = kind !== 'terminal';
  for (const field of group.querySelectorAll<HTMLElement>('[data-slot-text], [data-slot-poll]')) {
    field.hidden = kind !== 'terminal' || (field.hasAttribute('data-slot-poll') ? app !== 'poll' : !app);
    field.querySelector('input')!.required = !field.hidden;
  }
}
