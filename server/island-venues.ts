import {
  BAZAAR_SHOPS,
  MEETUP,
  MEETUP_STALLS,
  SHOWCASE,
  atVenue,
  validSlide,
  type IslandClientMessage,
  type MeetupGroup,
  type ShowcaseSlide,
} from '../shared/island-venues.ts';
import { houseFor } from '../shared/map.ts';
import { StudioError } from './vibe-studio.ts';
import type { Player } from '../shared/types.ts';
import { cleanText, type Game } from './game.ts';

export class IslandVenues {
  private readonly claims = new Map<number, MeetupGroup>();
  private readonly memberships = new Map<string, MeetupGroup>();
  private readonly lastRequest = new Map<string, number>();
  private slides: ShowcaseSlide[] = [];
  private starts = 0;
  private nextMembershipUpdate = 0;

  constructor(private readonly game: Game) {}

  send(id?: string) {
    this.game.onEvent(
      { type: 'island-state', slides: this.slides, starts: this.starts, groups: [...this.claims.values()] },
      id,
    );
  }

  groupFor(id: string): MeetupGroup | undefined {
    const player = this.game.players.get(id);
    if (!player || player.deadUntil || !atVenue(player, MEETUP)) return;
    for (const group of this.claims.values()) if (atVenue(player, MEETUP_STALLS[group.stall])) return group;
  }

  update(now: number) {
    if (now < this.nextMembershipUpdate) return;
    this.nextMembershipUpdate = now + 200;
    for (const id of this.game.players.keys()) {
      const group = this.groupFor(id);
      if (group === this.memberships.get(id)) continue;
      if (group) this.memberships.set(id, group);
      else this.memberships.delete(id);
      this.game.onEvent({ type: 'island-group', group: group ?? null }, id);
    }
  }

  disconnect(id: string) {
    this.memberships.delete(id);
    this.lastRequest.delete(id);
    for (const [stall, group] of this.claims) {
      if (group.host !== id) continue;
      this.claims.delete(stall);
      this.send();
    }
  }

  handle(player: Player, msg: IslandClientMessage) {
    const now = this.game.now();
    if (player.deadUntil || now - (this.lastRequest.get(player.id) ?? -Infinity) < 350) return;
    this.lastRequest.set(player.id, now);
    const fail = (text: string) => this.game.onEvent({ type: 'notice', text, tone: 'error' }, player.id);
    switch (msg.action) {
      case 'state':
        this.send(player.id);
        break;
      case 'playlist':
        if (!player.admin || !atVenue(player, SHOWCASE, 2))
          return fail('The showcase playlist is managed by admins at the screen.');
        if (!Array.isArray(msg.slides) || msg.slides.length > 12 || !msg.slides.every(validSlide))
          return fail('Use up to 12 public HTTPS media links with durations of 3–120 seconds.');
        this.slides = msg.slides.map(({ kind, url, seconds }) => ({ kind, url, seconds }));
        this.starts = now;
        this.send();
        break;
      case 'claim': {
        const name = cleanText(msg.name, 38);
        if (!name || !Number.isInteger(msg.stall) || !MEETUP_STALLS[msg.stall] || !atVenue(player, MEETUP))
          return fail('Stand in Meetup Commons, name the group, and draw within an available stall.');
        if (this.claims.has(msg.stall)) return fail('That stall has already been claimed.');
        if ([...this.claims.values()].some(({ host }) => host === player.id))
          return fail('Release your current stall before claiming another.');
        this.claims.set(msg.stall, { stall: msg.stall, name, host: player.id });
        this.send();
        break;
      }
      case 'release':
        if (this.claims.get(msg.stall)?.host !== player.id)
          return fail('Only the host can release this stall.');
        this.claims.delete(msg.stall);
        this.send();
        break;
      case 'add-decor': {
        const shop = BAZAAR_SHOPS.find(({ id }) => id === 'housewares')!;
        const house = this.game.doors.find((door) => door.owner === player.id && houseFor(door.id));
        if (!atVenue(player, shop) || !this.game.economy.owns(player.id, shop.id) || !house)
          return fail('Own a house and a side table, then visit Cloud Housewares to add it.');
        try {
          const room = this.game.studio.ownedDraft(player.id, house.id);
          const draft = room.draft ?? { title: room.houseName, description: '', decor: [] };
          if (room.status === 'submitted')
            return fail('Wait for the admin’s decision before editing this room.');
          const layout = draft.layout ?? [];
          const top = { x: 2.85, y: 0.71, z: -0.9, w: 1.1, h: 0.12, d: 0.76, color: '#525d88' };
          if (
            layout.some(
              (block) =>
                Math.abs(block.x - top.x) < (block.w + top.w) / 2 &&
                Math.abs(block.z - top.z) < (block.d + top.d) / 2 &&
                block.y - block.h / 2 < 0.78,
            )
          )
            return fail('That position is occupied. Move the existing blocks in Room Studio first.');
          const legs = [-1, 1].map((side) => ({
            x: 2.85 + side * 0.43,
            y: 0.37,
            z: -0.9,
            w: 0.12,
            h: 0.58,
            d: 0.64,
            color: '#3e4255',
          }));
          this.game.studio.saveDraft(player.id, house.id, { ...draft, layout: [...layout, top, ...legs] });
          this.game.onEvent(
            { type: 'notice', text: 'Side table added to your private Room Studio draft.' },
            player.id,
          );
        } catch (error) {
          fail(error instanceof StudioError ? error.message : 'The table could not be saved.');
        }
        break;
      }
    }
  }
}
