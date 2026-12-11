import {
  ECONOMY_LOAN_LIMIT, ECONOMY_TRANSFER_LIMIT, NPC_STOCK_PER_WEEK,
  type EconomyClientMessage, type EconomyProductId, type EconomyServerMessage, type EconomyView,
} from '../shared/vibe-economy.ts';
import { districtDollars } from './district-insights.ts';
import { BAZAAR_SHOPS } from '../shared/island-venues.ts';

export class DistrictServices {
  view?: EconomyView;
  send: (message: EconomyClientMessage) => void = () => {};
  drive: (target: string) => void = () => {};
  private status = '';
  private mayorRequest = false;

  constructor(private readonly root: HTMLElement, private readonly escape: (value: unknown) => string) {
    root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-economy-action]');
      if (!button || !this.view) return;
      const { economyAction: action, value } = button.dataset;
      const revision = this.view.revision;
      if (action === 'drive' && value) this.drive(value);
      if (action === 'buy-npc' && value) this.send({ type: 'economy', action, revision, product: value as EconomyProductId });
      if (action === 'install-pad' || action === 'apply-seller-pass') this.send({ type: 'economy', action, revision });
    });
    root.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.dataset.economyForm) return;
      event.preventDefault();
      if (!form.reportValidity()) return;
      const fields = new FormData(form);
      const action = form.dataset.economyForm;
      if (action === 'mayor') {
        this.askMayor(String(fields.get('question') ?? ''));
        form.reset();
        return;
      }
      if (!this.view) return;
      const revision = this.view.revision;
      const amount = Number(fields.get('amount'));
      if (action === 'gift' || action === 'admin-gift')
        this.send({ type: 'economy', action, revision, recipient: String(fields.get('recipient') ?? '').trim(), amount });
      if (action === 'loan' || action === 'repay' || action === 'set-starter-grant')
        this.send({ type: 'economy', action, revision, amount });
    });
  }

  receive(message: EconomyServerMessage): void {
    if (message.type === 'economy-state') {
      if (JSON.stringify(message.economy) === JSON.stringify(this.view)) return;
      this.view = message.economy;
      this.render();
    } else { this.status = message.message; this.feedback(); }
  }

  reset(): void { this.view = undefined; this.status = ''; this.mayorRequest = false; }

  mayor(): string {
    return `<section class="studio-box"><h3>Talk to Mayor Sable</h3><p id="mayor-answer" role="status">Ask about a seller’s pass, the bank, or the bridges.</p>
      <form class="studio-actions" data-economy-form="mayor"><label>Your question<input name="question" required maxlength="280" autocomplete="off"></label><button>Ask the mayor</button></form>
      <div data-mayor-permit></div><p data-economy-status role="status"></p></section>`;
  }

  private askMayor(text: string): void {
    const question = text.trim().toLocaleLowerCase('en-US');
    const answer = this.root.querySelector('#mayor-answer');
    if (!answer || !question) return;
    this.mayorRequest = /\b(sell|seller|seller’s|selling|permit|license|licence|business|vendor|list a|shop)\b/.test(question);
    answer.textContent = this.mayorRequest
      ? this.view?.sellerPass.held
        ? 'You already have your seller’s pass. Open Market to list your work and set a price.'
        : 'Bring a permanent resident account and occupy a house. You can apply here at my desk. There’s no fee.'
      : /\b(bank|loan|borrow|repay)\b/.test(question)
        ? 'The district bank offers one loan at a time to permanent residents. Find the Bank from your game menu.'
        : /\b(shuttle|travel|airport|island|bridge|fly|pad)\b/.test(question)
          ? 'The bridges are open. If you own a home pad and a shuttle, call the craft down and choose an outdoor stop.'
          : /\b(quest|mission|help|dispatch)\b/.test(question)
            ? 'Ask me in person to check on the hospital dispatch. Ari and Anika have other work across the bridges.'
            : 'I can help with seller permits, town quests, the bank, or finding your way around the district.';
    this.renderPermit();
  }

  private renderPermit(): void {
    const panel = this.root.querySelector('[data-mayor-permit]');
    if (!panel) return;
    if (!this.mayorRequest || !this.view) { panel.replaceChildren(); return; }
    panel.innerHTML = this.view.sellerPass.held ? '<strong>Seller’s pass active</strong>'
      : `<button class="primary" data-economy-action="apply-seller-pass"${this.view.sellerPass.eligible ? '' : ' disabled'}>Apply for seller’s pass</button>`;
  }

  private feedback(): void {
    for (const element of this.root.querySelectorAll('[data-economy-status]')) element.textContent = this.status;
  }

  render(): void {
    const market = this.root.querySelector<HTMLElement>('[data-economy-market]');
    const bank = this.root.querySelector<HTMLElement>('[data-economy-bank]');
    const view = this.view;
    if (market) market.innerHTML = view ? this.store(view) : '<p>Loading district stock…</p>';
    if (bank) {
      // Stock broadcasts and incoming payments should not interrupt a transfer in progress.
      const key = view ? JSON.stringify([view.revision, view.registered, view.loan, view.starterGrant]) : 'loading';
      if (bank.dataset.renderKey !== key) {
        bank.innerHTML = view ? this.bank(view) : '<p>Loading your account…</p>';
        bank.dataset.renderKey = key;
      }
      const balance = bank.querySelector('[data-bank-balance]');
      if (view && balance) {
        const displayed = districtDollars(view.balance);
        if (balance.textContent !== displayed) balance.textContent = displayed;
      }
    }
    this.renderPermit();
    this.feedback();
  }

  private store(view: EconomyView): string {
    const reset = new Date(view.stockResetsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' });
    return `<section class="economy-hero"><div><h2>Market</h2><p>District stock, resident listings and your workshop.</p></div><div><span>Wallet</span><strong>${districtDollars(view.balance)}</strong></div></section>
      <p data-economy-status role="status"></p><section class="studio-box"><h3>District stock</h3><p>Restocks ${this.escape(reset)} · ${NPC_STOCK_PER_WEEK} of each item per week</p>
      <ul class="studio-list">${view.products.filter((product) => !BAZAAR_SHOPS.some(({ id }) => id === product.id)).map((product) => `<li><div><strong>${this.escape(product.name)}</strong><p>${districtDollars(product.price)} · ${product.remaining ? product.remaining + ' in stock' : 'Sold out · see resident listings'}</p></div>
        ${product.owned ? product.vehicle ? `<button data-economy-action="drive" data-value="${product.vehicle}">Drive</button>`
          : product.id === 'launch-pad' && !view.padHouse && view.house ? '<button data-economy-action="install-pad">Install at home</button>' : '<span>Owned</span>'
          : `<button data-economy-action="buy-npc" data-value="${product.id}"${!product.remaining || (product.id === 'launch-pad' && !view.house) ? ' disabled' : ''}>Buy</button>`}</li>`).join('')}</ul>
      <p>${view.launchHouse ? 'Shuttle ready. Use the call button on the right or press J.' : 'A home launch pad and a shuttle unlock air travel.'}</p>
      <p>${view.sellerPass.held ? 'Seller’s pass active.' : 'Speak with the mayor at City Hall to apply for a seller’s pass.'}</p></section>`;
  }

  private bank(view: EconomyView): string {
    const max = view.loan ? Math.min(view.loan.remaining, ECONOMY_TRANSFER_LIMIT) : ECONOMY_LOAN_LIMIT;
    const transfer = (action: 'gift' | 'admin-gift', name: string) => `<form data-economy-form="${action}" class="studio-actions"><label>Resident username<input name="recipient" required maxlength="80"></label><label>Amount ($)<input type="number" name="amount" min="1" max="${ECONOMY_TRANSFER_LIMIT}" step="1" required></label><button>${name}</button></form>`;
    return `<section class="economy-hero"><div><h2>District bank</h2><p>Loans and transfers in district dollars.</p></div><div><span>Wallet</span><strong data-bank-balance>${districtDollars(view.balance)}</strong></div></section>
      <p data-economy-status role="status"></p><section class="studio-box"><h3>Loan desk</h3><p>${view.loan ? `${districtDollars(view.loan.remaining)} remaining on your ${districtDollars(view.loan.principal)} loan.` : `Borrow up to ${districtDollars(ECONOMY_LOAN_LIMIT)} with a one-time 10% fee.`}</p>
      ${view.registered ? `<form data-economy-form="${view.loan ? 'repay' : 'loan'}" class="studio-actions"><label>Amount ($)<input type="number" name="amount" min="1" max="${max}" step="1" required></label><button>${view.loan ? 'Repay loan' : 'Take out loan'}</button></form>` : '<p>Sign in with a permanent account to take out a loan.</p>'}</section>
      <section class="studio-box"><h3>Send a gift</h3>${transfer('gift', 'Send dollars')}</section>
      ${view.starterGrant === undefined ? '' : `<section class="studio-box"><h3>Admin grants</h3>${transfer('admin-gift', 'Grant dollars')}<form data-economy-form="set-starter-grant" class="studio-actions"><label>New-account bonus ($)<input type="number" name="amount" min="0" max="${ECONOMY_TRANSFER_LIMIT}" step="1" value="${view.starterGrant}" required></label><button>Save bonus</button></form></section>`}`;
  }
}
