/** Room-scoped composer text survives a failed request or closing the Studio panel. */
export class RoomChatInput {
  private drafts = new Map<string, string>();
  pending?: { house: string; prompt: string };

  value(house?: string): string {
    return house ? this.drafts.get(house) ?? '' : '';
  }

  edit(house: string, text: string): void {
    if (text) this.drafts.set(house, text);
    else this.drafts.delete(house);
  }

  sent(house: string, prompt: string): void {
    this.pending = { house, prompt };
    if (this.value(house).trim() !== prompt) this.edit(house, prompt);
  }

  finish(ok: boolean, house?: string): string | undefined {
    const pending = this.pending;
    if (!pending || (house && house !== pending.house)) return;
    if (ok && this.value(pending.house).trim() === pending.prompt) this.drafts.delete(pending.house);
    this.pending = undefined;
    return pending.house;
  }

  clear(): void {
    this.drafts.clear();
    this.pending = undefined;
  }
}
