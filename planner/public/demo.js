import {
  frameFor, blocksFor, canRemove, dueLabel, energies, label, place, planDay, strategies, when
} from './js/gravity-core.js';
import { deskCanvas, attachCanvas } from './js/gravity-dial.js';
import { button, iconButton, dot, icon, mark, esc } from './js/gravity-ui.js';
import { focusOptions, outsideLabel } from './dayfold/focus-options.js';
import { pickFocus } from './dayfold/reviewed/pickFocus.js';

// Freeze the example at 8 am so the same openings work in every time zone.
const day = new Date(2027, 0, 5);
const at = (hour, min = 0) => new Date(2027, 0, 5, hour, min).toISOString();
const meetings = [
  { summary: 'Design review', start: at(9,30), end: at(10,15) },
  { summary: 'Lunch', start: at(12), end: at(13) },
  { summary: 'Project check-in', start: at(15), end: at(15,30) }
];
let serial = 0;
const id = () => 'local-' + ++serial;
const task = (text, est, priority, due = null) => ({ id: id(), text, est, priority, due });
function sampleBoard() {
  return {
    settings: { workStart: 7, workEnd: 23, capacity: 7 },
    cards: [
      { kind:'list', id:'studio', title:'Studio', color:'#308777', items:[
        task('Outline the demo',30,3,at(11)), task('Record a walkthrough',60,2,at(18)),
        task('Check the final mix',45,2,at(19)), task('Export stills',20,1)
      ] },
      { kind:'list', id:'research', title:'Research', color:'#b77d36', items:[
        task('Read the paper',20,2,at(14)), task('Compare models',90,3,at(17)),
        task('Collect links',15,1,at(20)), task('Draft a summary',45,1)
      ] },
      { kind:'list', id:'inbox', title:'Inbox', color:'#7665a8', items:[] }
    ],
    blocks: [{ id:id(), title:'Reading group', start:at(17,30), end:at(18,30) }]
  };
}
const $ = selector => document.querySelector(selector);
const side = $('#plan');
const desk = $('#desk');
const view = { x:0, y:0, scale:1, positions:{} };
const undo = [];
let board = sampleBoard(), energy = 'usual', minutes = 45, pane = 'tasks';
let draft, canvas, first = 0, notice;
const frame = () => frameFor(board, meetings, day, { now:+new Date(at(8)), energy });
const stamp = (f, row) => when(f, row.start) + ' – ' + when(f, row.end);
function say(message) {
  clearTimeout(notice);
  $('#status').textContent = message;
  notice = setTimeout(() => { $('#status').textContent = ''; }, 2400);
}
function tabs(name, action, options, selected) {
  return '<div class="nav" role="group" aria-label="' + name + '">' +
    Object.entries(options).map(([value, title]) =>
      '<button data-action="' + action + '" data-value="' + value + '" aria-pressed="' +
      (value === String(selected)) + '">' + title + '</button>').join('') + '</div>';
}
function controls() {
  return '<section class="section"><div class="top"><h2>' + icon('cal',18) +
    'Tuesday, Jan 5</h2><small>08:00 · Sample day</small></div>' +
    '<div class="controls">Energy' + tabs('Energy','energy', {light:'Low',usual:'Steady',high:'High'},energy) + '</div>' +
    '<div class="controls">Up to' + tabs('Available time','minutes',{15:'15m',30:'30m',45:'45m',60:'1h',90:'1½h'},minutes) + '</div>' +
    '<div class="action">' + button('pick','Find a task',{symbol:'lens',cls:'gd-bright'}) +
    button('plan','Plan day',{symbol:'list',cls:'gd-soft'}) + '</div></section>';
}
function timelineRow(f, row) {
  const title = row.task ? row.task.title : row.title;
  const color = row.task ? '#217462' : row.event ? '#4384ae' : row.desk ? '#338575' : '#755fac';
  return '<div class="list-item">' + dot(color) + '<span class="copy"><strong>' + esc(title) +
    '</strong><small>' + stamp(f,row) + '</small></span>' +
    (row.desk ? iconButton('remove','close','Remove ' + title,row.id) : '') + '</div>';
}
function list(f) {
  const tabsHtml = tabs('View','pane',{ tasks:'Tasks',timeline:'Timeline' },pane);
  let rows;
  if (pane === 'tasks') {
    rows = f.pool.map(t =>
      '<button class="list-item" data-action="select" data-value="' + esc(t.id) +
      '" aria-pressed="' + (draft?.selected?.id === t.id) + '" data-throw="' + esc(t.id) + '">' +
      dot(t.color) + '<span class="copy"><strong>' + esc(t.title) + '</strong><small>' +
      esc(t.list + (t.due ? ' · ' + dueLabel(t, f) : '')) + '</small></span><span class="num">' +
      label(t.minutes) + '</span></button>').join('') || '<p class="note">All tasks are scheduled.</p>';
  } else rows = f.entries.map(row => timelineRow(f,row)).join('');
  return '<section class="section"><div class="top">' + tabsHtml +
    button('add','Add task',{symbol:'plus',cls:'gd-textsmall'}) + '</div><div class="list">' + rows + '</div></section>';
}
function preview(f) {
  if (!draft) return '';
  const { slots, reason, mode, outside } = draft;
  let body = '<div class="top"><span class="gd-label">Preview</span>' + iconButton('cancel','close','Cancel preview') + '</div>';
  if (mode) {
    body += '<select aria-label="Planning strategy" id="mode">' + strategies.map(s =>
      '<option value="' + s.id + '"' + (mode === s.id ? ' selected' : '') + '>' + s.title + '</option>').join('') +
      '</select><p class="note">' + esc(reason) + '</p>';
  } else if (slots.length) {
    const slot = slots[0];
    body += '<h3>' + esc(slot.task.title) + '</h3><div class="time">' + stamp(f,slot) + '</div>';
    if (draft.manual) body += '<label>Preferred start <input id="time" type="time" value="' +
      when(f,slot.start) + '" min="08:00" max="23:00"></label>';
  }
  if (!mode) body += '<p class="note">' + esc(reason) + '</p>';
  if (outside?.length) body += '<small class="warning">' + esc(outsideLabel(outside[0],f)) + '</small>';
  if (slots.length) body += '<div class="action">' + button('save', slots.length > 1 ?
      'Add ' + slots.length + ' blocks' : 'Add block', {symbol:'check',cls:'gd-bright'}) +
      button('cancel','Not now',{cls:'gd-soft'}) + '</div>';
  if (mode) body += slots.map(row => timelineRow(f,row)).join('');
  return '<section class="section preview">' + body + '</section>';
}
function render(focusPreview = false) {
  const f = frame();
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#bar').innerHTML = '<div class="brand">' + mark + 'Dayfold<span>Gravity Desk</span></div>' +
    '<div class="tools"><small>' + icon('lock',15) + 'In memory only</small>' +
    button('undo','Undo',{symbol:'undo',disabled:!undo.length}) +
    button('reset','Reset',{symbol:'loop'}) + iconButton('theme',dark ? 'energy' : 'tonight',
      dark ? 'Use light theme' : 'Use dark theme') + '</div>';
  canvas?.dispose();
  first = first >= f.pool.length ? 0 : first;
  const slots = draft?.slots ?? [];
  desk.innerHTML = deskCanvas(f,f.pool.length,slots,'Sample day');
  side.innerHTML = controls() + preview(f) + list(f);
  canvas = attachCanvas($('#gravity'), {
    frame:f, view, candidates:[...f.pool.slice(first),...f.pool.slice(0,first)],
    slots, selected:draft?.selected, move:() => {}, drop:select, announce:say
  });
  if (focusPreview && matchMedia('(max-width:990px)').matches) {
    side.scrollIntoView({block:'start'});
  }
}
function select(value, target) {
  const f = frame();
  const selected = f.pool.find(t => t.id === value);
  if (!selected) return;
  const slot = place(f,selected,target);
  draft = {selected, manual:true, slots:slot.why ? [] : [slot],
    reason:slot.why ?? (slot.start === slot.target ? 'This time is open.' : 'Closest available opening.')};
  render(true);
}
function pick() {
  const result = focusOptions(frame(),minutes,pickFocus);
  const { slot, why, outside } = result;
  draft = { slots:slot ? [slot] : [], selected:slot?.task, outside,
    reason:why ?? 'Nothing fits this window. Try more time or a different energy level.' };
  render(true);
}
function plan(mode = 'deadline') {
  const f = frame(), result = planDay(f,f.pool,mode);
  draft = {mode,slots:result.planned,reason:label(result.total) + ' planned · ' + result.missed.length + ' left out'};
  render(true);
}
function changeSetting() {
  if (draft?.mode) return plan(draft.mode);
  pick();
}
function save() {
  if (!draft?.slots.length) return;
  const blocks = blocksFor(frame(),draft.slots,id);
  board.blocks.push(...blocks);
  undo.push(blocks);
  draft = null;
  pane = 'timeline';
  side.scrollTop = 0;
  render();
  say(blocks.length === 1 ? 'Added one block.' : 'Added ' + blocks.length + ' blocks.');
}
function remove(blocks) {
  if (!canRemove(board.blocks,blocks)) return;
  const ids = new Set(blocks.map(b => b.id));
  board.blocks = board.blocks.filter(b => !ids.has(b.id));
  for (let i = undo.length - 1; i >= 0; i--) {
    undo[i] = undo[i].filter(b => !ids.has(b.id));
    if (!undo[i].length) undo.splice(i,1);
  }
  draft = null;
  render();
}
const actions = {
  select: value => select(value),
  prevSet: () => { first = first ? Math.max(0,first - view.count) : Math.floor((frame().pool.length - 1) / view.count) * view.count; render(); },
  nextSet: () => { first += view.count; render(); },
  in: () => canvas.zoom(1.2), out: () => canvas.zoom(1 / 1.2),
  fit: () => canvas.fit(false), tidy: () => canvas.fit(true),
  pick, plan: () => plan(), save,
  pane: value => { pane=value; draft=null; render(true); side.scrollTop=0; },
  minutes: value => { minutes=Number(value); pick(); },
  energy: value => { if (Object.hasOwn(energies,value)) energy=value; changeSetting(); },
  cancel: () => { draft=null; render(); },
  undo: () => { if (undo.length) remove(undo.at(-1)); },
  remove: value => remove(board.blocks.filter(b => b.id === value)),
  theme: () => {
    const el = document.documentElement;
    el.dataset.theme = el.dataset.theme === 'light' ? 'dark' : 'light';
    render();
  },
  reset: () => {
    board = sampleBoard();
    draft=null; first=0; undo.length=0; energy='usual'; minutes=45; pane='tasks';
    canvas.fit(true);
    render();
    say('Sample day restored.');
  },
  add: () => $('#add').showModal(),
  close: () => $('#add').close()
};
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button && Object.hasOwn(actions,button.dataset.action)) actions[button.dataset.action](button.dataset.value);
});
side.addEventListener('change', event => {
  if (event.target.id === 'mode') plan(event.target.value);
  if (event.target.id === 'time' && event.target.value) {
    const [h,m] = event.target.value.split(':').map(Number);
    select(draft.selected.id,h * 60 + m);
  }
});
$('#task').addEventListener('submit', event => {
  event.preventDefault();
  const input = new FormData(event.target);
  const name = input.get('title').trim();
  if (!name) return event.target.elements.title.focus();
  const deadline = input.get('deadline');
  const item = task(name, Number(input.get('minutes')), Number(input.get('priority')),
    deadline ? at(...deadline.split(':').map(Number)) : null);
  board.cards.at(-1).items.push(item);
  $('#add').close();
  event.target.reset();
  pane='tasks';
  side.scrollTop=0;
  select(item.id);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#add').open && !canvas.cancel() && draft) actions.cancel();
});
render();
