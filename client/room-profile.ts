import '@fontsource-variable/space-grotesk';
import './room-profile.css';
import type { StudioRoom } from '../shared/vibe-studio.ts';

const room = new URLSearchParams(location.search).get('room') ?? '';
const status = document.querySelector<HTMLParagraphElement>('#portfolio-status')!;
const content = document.querySelector<HTMLElement>('#portfolio-content')!;
const copy = document.querySelector<HTMLButtonElement>('#copy-profile')!;

function add(parent: HTMLElement, tag: string, text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); status.textContent = 'Profile link copied.'; }
  catch { status.textContent = 'Copy the address from your browser.'; }
});

try {
  if (!/^[a-z0-9-]{1,80}$/.test(room)) throw new Error('This room is unavailable.');
  const response = await fetch(gameUrl('/api/studio/profiles/' + encodeURIComponent(room)));
  if (!response.ok) throw new Error(response.status === 404 ? 'This room has no published profile yet.' : 'Could not load this room.');
  const profile: StudioRoom = await response.json();
  document.title = `${profile.proposal.title} · Vibe Tribe`;
  const details = add(content, 'header', '');
  add(details, 'p', `${profile.houseName} · ${profile.ownerName}`).className = 'profile-overline';
  add(details, 'h1', profile.proposal.title);
  add(details, 'p', profile.proposal.description).className = 'profile-description';
  if (profile.imageUrl) {
    const artwork = document.createElement('img');
    artwork.src = profile.imageUrl;
    artwork.alt = profile.proposal.title + ' room artwork';
    content.append(artwork);
  }
  const work = document.createElement('section');
  const notable = profile.proposal.decor.filter((object) => object.label);
  if (notable.length) {
    content.append(work);
    add(work, 'h2', 'In the room');
    const items = add(work, 'ul', '');
    for (const object of notable) add(items, 'li', object.label);
  }
  status.textContent = '';
  content.hidden = false;
  copy.hidden = false;
} catch (error) { status.textContent = error instanceof Error ? error.message : 'This room is unavailable.'; }
import { gameUrl } from './game-origin.ts';
