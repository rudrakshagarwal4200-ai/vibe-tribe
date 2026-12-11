import './field-book.css';

const chapters = [
  {
    id: 'arrive',
    title: 'Find your way',
    image: 'district',
    alt: 'Union District seen from the drone camera, with bridges to the surrounding islands',
    steps: [
      'Walk with <kbd>WASD</kbd>, look with the mouse, and hold <kbd>Shift</kbd> to sprint.',
      'On a bicycle or in a car, use the arrow keys or <kbd>WASD</kbd>. Press <kbd>Space</kbd> to brake and <kbd>G</kbd> to get off when stopped.',
      'Face a door, resident, or boarding ring and press <kbd>E</kbd> to interact. Press <kbd>Esc</kbd> to free your mouse.',
      'Press <kbd>M</kbd> for the district map or <kbd>K</kbd> for Drone View. Drag the drone view to turn it.',
    ],
  },
  {
    id: 'quests',
    title: 'Take a quest',
    image: 'quests',
    alt: 'Union District with the phone open beside a resident',
    steps: [
      'Speak to a quest giver in Union District with <kbd>E</kbd>. Read their request and the named destination.',
      'Select the <strong>Phone</strong> icon in the lower right, then <strong>Quests</strong>. Choose a guide or event to see its location on the district map.',
      'For a Lantern Reach delivery, talk to the named contact on Quest Island to collect your Meme Coins. Mainland errands may ask you to return to the giver.',
    ],
  },
  {
    id: 'money',
    title: 'Earn and spend',
    image: 'market',
    alt: 'The district market with its weekly stock',
    steps: [
      'Finish town quests to earn rewards. The quest journal shows the amount and your Meme Coin balance.',
      'Use <strong>Market</strong> for district stock and <strong>Bank</strong> for gifts and loans. Your wallet shows your district dollars.',
      'Residents with an account and an occupied house can apply for a seller pass at City Hall and list goods for other residents.',
    ],
  },
  {
    id: 'islands',
    title: 'Explore the islands',
    image: 'islands',
    alt: 'The archipelago with the elevated Brand Showcase Island above Union District',
    steps: [
      'Board the public shuttle south of Union Square with <kbd>E</kbd>. On <strong>Brand Showcase Island</strong>, walk into a project house and face its exhibition wall. Press <kbd>E</kbd> or click to turn the display.',
      'Visit Tournament Island for the ring and cinema, Meetup Commons for group stalls, and Southwatch Bazaar for shops and decor.',
      'Select the <strong>Phone</strong> icon for calls and messages, <kbd>Y</kbd> for nearby text chat, or hold <kbd>V</kbd> to speak after enabling your microphone.',
    ],
  },
  {
    id: 'rooms',
    title: 'Make a room yours',
    image: 'room',
    alt: 'The Configure room button at an occupied home',
    steps: [
      'Use an open house’s entrance ring to claim it. Open <strong>Configure room</strong> at the entrance or the mainframe inside.',
      'In <strong>Decorate your room</strong>, pick a spot, furniture and finish. Add your website under <strong>Room profile &amp; project</strong>, then save. After approval, visitors see your furniture and can choose <strong>Visit project</strong>.',
      'Enter an AI provider key to open the chat. Describe a change, then choose <strong>View draft in house</strong> to see the new decor.',
      'Connect an external agent with a room key. MCP, REST, and transparent PNG uploads save private revisions for <strong>Admin panel → Room reviews</strong>.',
    ],
  },
  {
    id: 'space',
    title: 'Launch into space',
    image: 'space',
    alt: 'The district flying through orbit past a planet',
    steps: [
      'Meet at <strong>Mission Control</strong> in Union Square. Follow the boarding prompts and let the district admin start the space launch.',
      'Watch the dome close and the islands climb into orbit. The seated pilot steers with <kbd>WASD</kbd>, rises with <kbd>Space</kbd>, and descends with <kbd>Ctrl</kbd>.',
      'The pilot presses <kbd>H</kbd> to start the return to Union District. Wait for docking before stepping out.',
    ],
  },
  {
    id: 'sea',
    title: 'Dive below the islands',
    image: 'sea',
    alt: 'The submarine beside kelp and a sunlit reef',
    steps: [
      'At <strong>Mission Control</strong>, the admin sends the islands down to sea level. Close the console and press <kbd>E</kbd> at the hatch to board the submarine.',
      'The seated admin starts the dive. Use <kbd>WASD</kbd> to steer, <kbd>Space</kbd> to rise, and <kbd>Ctrl</kbd> to descend.',
      'Press <kbd>H</kbd> as pilot to surface. After docking, use <strong>Return home</strong> at Mission Control to return to the sky.',
    ],
  },
] as const;

export class FieldBook {
  private readonly dialog = document.createElement('dialog');
  private readonly cover: HTMLElement;
  private readonly reader: HTMLElement;
  private readonly image: HTMLImageElement;
  private readonly heading: HTMLElement;
  private readonly steps: HTMLOListElement;
  private readonly progress: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly exit: HTMLButtonElement;
  private readonly seen = new Set<string>();
  private welcome?: { key: string; resume: () => void };
  private page = -1;

  constructor() {
    this.dialog.className = 'field-book';
    this.dialog.setAttribute('aria-label', 'Resident handbook');
    this.dialog.innerHTML = `
      <section class="field-book-cover">
        <button class="field-book-hardback" type="button" data-book-action="open" autofocus>
          <span>Vibe Tribe</span>
          <img src="/guide/district.webp" alt="" width="720" height="480">
          <strong>Resident<br>handbook</strong>
          <span class="field-book-open">Open book <span aria-hidden="true">→</span></span>
        </button>
      </section>
      <section class="field-book-reader" hidden>
        <figure><img alt="" width="720" height="480"></figure>
        <article class="field-book-page" tabindex="0">
          <h2 tabindex="-1"></h2><ol></ol>
        </article>
        <nav class="field-book-turns" aria-label="Turn pages">
          <button type="button" data-book-action="previous">‹ Previous</button>
          <span role="status"></span>
          <button type="button" data-book-action="next">Next ›</button>
        </nav>
      </section>
      <button type="button" class="field-book-exit" data-book-action="exit">Skip tutorial</button>`;
    this.cover = this.dialog.querySelector('.field-book-cover')!;
    this.reader = this.dialog.querySelector('.field-book-reader')!;
    this.image = this.reader.querySelector('img')!;
    this.heading = this.reader.querySelector('h2')!;
    this.steps = this.reader.querySelector('ol')!;
    this.progress = this.reader.querySelector('[role="status"]')!;
    this.next = this.dialog.querySelector('[data-book-action="next"]')!;
    this.exit = this.dialog.querySelector('[data-book-action="exit"]')!;
    this.dialog.addEventListener('click', (event) => {
      const action = (event.target as Element).closest<HTMLButtonElement>('[data-book-action]')?.dataset.bookAction;
      if (action === 'open') this.go(0, true);
      if (action === 'previous') this.go(this.page - 1);
      if (action === 'next') this.go(this.page + 1);
      if (action === 'exit') this.finish();
    });
    this.dialog.addEventListener('keydown', (event) => {
      if (this.page < 0 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const next = this.page + (event.key === 'ArrowRight' ? 1 : -1);
      if (next < chapters.length) this.go(next);
    });
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.finish();
    });
    document.body.append(this.dialog);
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  welcomeResident(id: string, resume: () => void): void {
    const key = 'vibe-tribe-field-book-v1-' + id;
    if (this.seen.has(key) || this.hasRead(key)) return;
    this.welcome = { key, resume };
    this.show();
  }

  show(): void {
    if (this.isOpen) return;
    this.exit.textContent = this.welcome ? 'Skip tutorial' : 'Close book';
    this.page = -1;
    this.cover.hidden = false;
    this.reader.hidden = true;
    this.dialog.showModal();
  }

  reset(): void {
    this.welcome = undefined;
    if (this.isOpen) this.dialog.close();
  }

  private hasRead(key: string): boolean {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }

  private go(page: number, focusHeading = false): void {
    if (page === chapters.length) {
      this.finish();
      return;
    }
    this.page = page;
    this.cover.hidden = page >= 0;
    this.reader.hidden = page < 0;
    if (page < 0) {
      this.cover.querySelector('button')!.focus();
      return;
    }
    const chapter = chapters[page];
    this.reader.dataset.chapter = chapter.id;
    this.heading.textContent = chapter.title;
    this.image.src = '/guide/' + chapter.image + '.webp';
    this.image.alt = chapter.alt;
    this.steps.innerHTML = chapter.steps.map((text) => '<li>' + text + '</li>').join('');
    this.progress.textContent = (page + 1) + ' / ' + chapters.length;
    this.next.textContent = page === chapters.length - 1 ? (this.welcome ? 'Enter district' : 'Finish') : 'Next ›';
    this.dialog.scrollTop = 0;
    this.heading.parentElement!.scrollTop = 0;
    if (focusHeading) this.heading.focus({ preventScroll: true });
  }

  private finish(): void {
    const welcome = this.welcome;
    this.reset();
    if (!welcome) return;
    this.seen.add(welcome.key);
    try {
      localStorage.setItem(welcome.key, '1');
    } catch {
      // The in-memory record still covers this visit.
    }
    welcome.resume();
  }
}
