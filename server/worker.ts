import { maybeMarkdown } from './markdown-negotiation.ts';
import { DurableObject } from 'cloudflare:workers';
import { Game, cleanText } from './game.ts';
import { parseWorld, serializeWorld } from './persistence.ts';
import { clientIP, JoinRate } from './network.ts';
import { Accounts, profileForToken } from './accounts.ts';
import { Moderation } from './moderation.ts';
import { VoiceRelay } from './voice.ts';
import { Observability } from './observability.ts';
import { SqlFiles } from './sql-files.ts';
import { handleHttp } from './http.ts';
import { secretMatches } from './security.ts';
import { studioHttp } from './studio-http.ts';
import { generateStudioPart, generateStudioProposal } from './studio-integrations.ts';
import { StudioError } from './vibe-studio.ts';
import { PROTOCOL, VERSION, TICK_RATE, SNAPSHOT_RATE } from '../shared/catalog.ts';
import { makeDelta } from '../shared/replication.ts';
import type { ClientMessage, Snapshot } from '../shared/types.ts';
import { STUDIO_ART_SHEET, type StudioClientMessage, type StudioServerMessage } from '../shared/vibe-studio.ts';

// Bindings are generated; secret presence is optional at runtime and always checked.
type WorldEnv = Env & {
  ADMIN_TOKEN?: string;
  DISTRICT_ADMIN_PROFILE?: string;
  DISTRICT_ADMIN_USERNAME?: string;
  DISTRICT_ADMIN_PASSWORD_HASH?: string;
  ANALYTICS_READ_TOKEN?: string;
  SERVER_PASSWORD?: string;
  VIBE_TRIBE?: string;
  STUDIO_MCP_ENDPOINTS?: string;
};
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const numeric = (value: string | undefined, fallback: number, min: number, max: number) =>
  value && Number.isFinite(Number(value))
    ? Math.round(Math.max(min, Math.min(max, Number(value))))
    : fallback;
function allowedOrigin(request: Request, origins: string): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      ['https:', 'http:'].includes(url.protocol) &&
      url.origin === origin &&
      (url.host === new URL(request.url).host ||
        origins
          .split(',')
          .map((s) => s.trim())
          .includes(origin))
    );
  } catch {
    return false;
  }
}
interface Session {
  id?: string;
  tokenHash?: string;
  ip: string;
  count: number;
  window: number;
  lastSeen: number;
  background?: boolean;
  needsFull: boolean;
  outbound: number;
  outboundAt: number;
  timeout: ReturnType<typeof setTimeout>;
}

type StudioResult = Extract<StudioServerMessage, { type: 'studio-result' }>;
interface StudioRun {
  tokenHash: string;
  started: number;
  controller?: AbortController;
  outcome?: StudioResult;
}

export class World extends DurableObject<WorldEnv> {
  private game!: Game;
  private files: SqlFiles;
  private observations!: Observability;
  private moderation!: Moderation;
  private accounts!: Accounts;
  private voice!: VoiceRelay;
  private restoring = false;
  private accountRequests = 0;
  private moderationRequests = 0;
  private studioRequests = 0;
  private studioGeneration = 0;
  private studioRuns = new Map<string, StudioRun>();
  private sessions = new Map<WebSocket, Session>();
  private joinRate = new JoinRate();
  private voiceRate = new JoinRate();
  private tick?: ReturnType<typeof setInterval>;
  private broadcast?: ReturnType<typeof setInterval>;
  private maintenance?: ReturnType<typeof setInterval>;
  private previous?: Snapshot;
  private lastFull = 0;
  private tickCount = 0;
  private tickTotal = 0;
  private tickMax = 0;
  private tickLagMax = 0;
  private bytesOut = 0;
  private bytesIn = 0;
  private lastSample = Date.now();

  constructor(ctx: DurableObjectState, env: WorldEnv) {
    super(ctx, env);
    this.files = new SqlFiles(this.ctx.storage);
    this.ctx.blockConcurrencyWhile(async () => {
      const names = await this.files.list();
      let world;
      if (names.includes('world')) {
        world = parseWorld(await this.files.read('world'));
      }
      this.game = new Game({
        startingMoney: numeric(this.env.STARTING_MONEY, 1500, 0, 1e7),
        salarySeconds: numeric(this.env.SALARY_SECONDS, 60, 5, 3600),
        jailSeconds: numeric(this.env.JAIL_SECONDS, 60, 5, 600),
        vibeTribe: this.env.VIBE_TRIBE === '1',
        requireSellerPass: this.env.VIBE_TRIBE === '1',
        adminProfileId: this.env.DISTRICT_ADMIN_PROFILE,
        studioMcpEndpoints: this.env.STUDIO_MCP_ENDPOINTS,
        world,
      });
      const bans = names.includes('bans') ? JSON.parse(await this.files.read('bans')) : [];
      if (
        !Array.isArray(bans) ||
        bans.some((b) => !Array.isArray(b) || b.length !== 2 || b.some((v) => typeof v !== 'string'))
      )
        throw new Error('Invalid saved bans; restore a backup.');
      this.moderation = new Moderation(this.env.ADMIN_TOKEN, this.env.ANALYTICS_READ_TOKEN, bans, (saved) =>
        this.files.checkpoint('bans', JSON.stringify(saved)),
      );
      this.observations = await Observability.create({
        persist: true,
        files: this.files,
        maintenance: false,
        retentionDays: numeric(this.env.LOG_RETENTION_DAYS, 30, 1, 90),
      });
      this.voice = new VoiceRelay(this.game);
      this.accounts = new Accounts(
        this.game,
        () => this.checkpoint(),
        (id) => this.disconnect(id, 'Account session changed', false),
        (id) => this.moderation.banned(id),
      );
      const { DISTRICT_ADMIN_PROFILE: adminId, DISTRICT_ADMIN_USERNAME: adminName, DISTRICT_ADMIN_PASSWORD_HASH: adminHash } = this.env;
      if (adminId && adminName && adminHash) this.accounts.seedConfiguredAdmin(adminId, adminName, adminHash);
      this.game.onHouseClaim = () => this.checkpoint();
      this.game.onChat = (message) => this.observations.chat(message);
      this.game.onActivity = (activity) => this.observations.activity(activity);
      this.game.onEvent = (event, recipient) => {
        if (event.type === 'chat' && event.channel === 'system') this.observations.chat(event);
        for (const [ws, session] of this.sessions)
          if (session.id && (!recipient || recipient === session.id)) this.send(ws, event);
      };
      await this.observations.flush();
      await this.ctx.storage.setAlarm((Math.floor(Date.now() / 86_400_000) + 1) * 86_400_000 + 1000);
    });
  }
  private checkpoint() {
    this.files.checkpoint('world', serializeWorld(this.game.exportWorld()));
  }
  async alarm() {
    await this.observations.prune();
    await this.observations.flush();
    await this.ctx.storage.setAlarm((Math.floor(Date.now() / 86_400_000) + 1) * 86_400_000 + 1000);
  }
  private release(ws: WebSocket, reason = 'socket_closed', removeOwned = false) {
    const session = this.sessions.get(ws);
    if (!session) return;
    this.sessions.delete(ws);
    clearTimeout(session.timeout);
    if (session.id) {
      this.observations.left(session.id, reason);
      this.voice.remove(session.id);
      this.game.disconnect(session.id, removeOwned);
      session.id = undefined;
      this.checkpoint();
    }
    this.stopIfEmpty();
    this.ctx.waitUntil(this.observations.flush());
  }
  private closeGame(ws: WebSocket, code: number, reason: string) {
    // Release immediately: an unresponsive peer may never acknowledge the close handshake.
    this.release(ws);
    try {
      ws.close(code, reason);
    } catch {
      /* Transport already gone. */
    }
  }
  private disconnect(id: string, reason: string, removeOwned = true) {
    this.studioRuns.get(id)?.controller?.abort();
    this.studioRuns.delete(id);
    for (const [ws, session] of this.sessions)
      if (session.id === id) {
        this.send(ws, { type: 'notice', text: reason, tone: 'error' });
        this.release(ws, 'operator_or_account_removal', removeOwned);
        // The full operator reason is in the notice; WebSocket reasons are limited to 123 bytes.
        this.closeGame(ws, 1008, 'Session ended');
      }
  }
  private allowDelivery(session: Session, bytes: number): boolean {
    const now = Date.now();
    session.outbound = Math.min(1_000_000, session.outbound + (now - session.outboundAt) * 1000);
    session.outboundAt = now;
    if (bytes > session.outbound) {
      session.needsFull = true;
      return false;
    }
    session.outbound -= bytes;
    return true;
  }
  private send(ws: WebSocket, value: unknown) {
    if (ws.readyState !== 1) return;
    try {
      const text = JSON.stringify(value);
      const bytes = new TextEncoder().encode(text).byteLength,
        session = this.sessions.get(ws);
      if (session && !this.allowDelivery(session, bytes)) {
        this.closeGame(ws, 1008, 'Outbound rate exceeded');
        return;
      }
      this.bytesOut += bytes;
      ws.send(text);
    } catch {
      this.closeGame(ws, 1011, 'Send failed');
    }
  }
  private start() {
    if (this.tick) return;
    // Standard accept(), not hibernation: the authoritative 30 Hz simulation needs a live instance.
    // Timers run only while residents are joined. Durable storage checkpoints bound replay loss.
    let lastTick = Date.now();
    this.tick = setInterval(() => {
      const now = Date.now();
      this.tickLagMax = Math.max(this.tickLagMax, Math.max(0, now - lastTick - 1000 / TICK_RATE));
      lastTick = now;
      const begin = performance.now();
      this.game.step();
      const elapsed = performance.now() - begin;
      this.tickCount++;
      this.tickTotal += elapsed;
      this.tickMax = Math.max(this.tickMax, elapsed);
    }, 1000 / TICK_RATE);
    this.broadcast = setInterval(() => this.snapshot(), 1000 / SNAPSHOT_RATE);
    this.lastSample = Date.now();
    this.maintenance = setInterval(() => {
      this.checkpoint();
      this.joinRate.prune();
      this.voiceRate.prune();
      const now = Date.now();
      for (const [ws, s] of this.sessions) {
        // A hidden browser tab may only run its timer once a minute.
        const idleLimit = this.game.options.vibeTribe && s.background ? 95_000 : 30_000;
        if (now - s.lastSeen > idleLimit) this.closeGame(ws, 1008, 'Heartbeat timed out');
      }
      for (const [resident, run] of this.studioRuns)
        if (!run.controller && now - run.started > 120_000) this.studioRuns.delete(resident);
      this.sample();
      this.ctx.waitUntil(this.observations.flush());
    }, 3000);
  }
  private sample() {
    const seconds = Math.max(0.001, (Date.now() - this.lastSample) / 1000);
    this.observations.sample(this.game.players.values(), {
      tickMeanMs: this.tickTotal / Math.max(1, this.tickCount),
      tickMaxMs: this.tickMax,
      tickLagMaxMs: this.tickLagMax,
      ticksPerSecond: this.tickCount / seconds,
      gameBytesOut: this.bytesOut,
      gameBytesIn: this.bytesIn,
      sampleSeconds: seconds,
      ...this.voice.metrics(true),
    });
    this.lastSample = Date.now();
    this.tickCount = this.tickTotal = this.tickMax = this.tickLagMax = this.bytesOut = this.bytesIn = 0;
  }
  private stopIfEmpty() {
    if (this.game.players.size || !this.tick) return;
    clearInterval(this.tick);
    clearInterval(this.broadcast);
    clearInterval(this.maintenance);
    this.tick = this.broadcast = this.maintenance = undefined;
    this.previous = undefined;
    this.sample();
    this.checkpoint();
    this.ctx.waitUntil(this.observations.flush());
  }
  private snapshot() {
    if (!this.game.players.size) return;
    const full = JSON.stringify(this.game.snapshot(), (_key, value) =>
      typeof value === 'number' ? Math.round(value * 1000) / 1000 : value,
    );
    const current: Snapshot = JSON.parse(full);
    const resync = !this.previous || current.time - this.lastFull >= 5000;
    const delta = resync ? full : JSON.stringify(makeDelta(this.previous!, current));
    const encoder = new TextEncoder();
    const fullBytes = encoder.encode(full).byteLength,
      deltaBytes = encoder.encode(delta).byteLength;
    if (resync) this.lastFull = current.time;
    for (const [ws, session] of this.sessions)
      if (session.id && ws.readyState === 1) {
        // Workers exposes no bufferedAmount. Bound unacknowledged delivery using the existing
        // Stop replication while the client is quiet. Allow throttled background timers to send heartbeats.
        // This is a liveness bound, not a measurement of the network's outbound queue.
        if (Date.now() - session.lastSeen > 5000) {
          session.needsFull = true;
          continue;
        }
        const payload = session.needsFull ? full : delta;
        const bytes = session.needsFull ? fullBytes : deltaBytes;
        if (!this.allowDelivery(session, bytes)) continue;
        try {
          ws.send(payload);
          this.bytesOut += bytes;
          session.needsFull = false;
        } catch {
          this.closeGame(ws, 1011, 'Snapshot send failed');
        }
      }
    this.previous = current;
  }
  private connectGame(ws: WebSocket, ip: string) {
    const session: Session = {
      ip,
      count: 0,
      window: Date.now(),
      lastSeen: Date.now(),
      needsFull: true,
      outbound: 1_000_000,
      outboundAt: Date.now(),
      timeout: setTimeout(() => {
        if (!session.id) this.closeGame(ws, 1008, 'Join timed out');
      }, 10_000),
    };
    this.sessions.set(ws, session);
    ws.addEventListener('message', (event) => {
      if (!this.sessions.has(ws)) return;
      if (typeof event.data !== 'string') {
        this.closeGame(ws, 1003, 'Text JSON required');
        return;
      }
      const bytes = new TextEncoder().encode(event.data).byteLength;
      if (bytes > 8192) {
        this.closeGame(ws, 1009, 'Message too large');
        return;
      }
      this.bytesIn += bytes;
      const now = Date.now();
      if (now - session.window >= 1000) {
        session.window = now;
        session.count = 0;
      }
      if (++session.count > 120) {
        this.observations.count('messageRateRejections');
        this.closeGame(ws, 1008, 'Message rate exceeded');
        return;
      }
      let msg: ClientMessage;
      try {
        msg = JSON.parse(event.data);
        if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') throw new Error();
      } catch {
        this.closeGame(ws, 1007, 'Invalid JSON message');
        return;
      }
      session.lastSeen = now;
      if (msg.type === 'join' && !session.id) {
        this.observations.count('joinAttempts');
        if (
          this.env.SERVER_PASSWORD &&
          !secretMatches(typeof msg.password === 'string' ? msg.password : '', this.env.SERVER_PASSWORD)
        ) {
          this.observations.count('joinRejections');
          this.send(ws, { type: 'notice', text: 'Incorrect server password.', tone: 'error' });
          this.closeGame(ws, 1008, 'Incorrect server password');
          return;
        }
        try {
          if (msg.account && !profileForToken(this.game, msg.token)?.account)
            throw new Error('Your account session expired. Sign in with your username and password.');
          const joined = this.game.join(msg.name, msg.token);
          if (this.moderation.banned(joined.player.id)) {
            this.game.disconnect(joined.player.id);
            throw new Error('This identity is banned from the server.');
          }
          session.id = joined.player.id;
          session.tokenHash = profileForToken(this.game, joined.token)?.tokenHash;
          const previousRun = this.studioRuns.get(session.id);
          const run = previousRun?.tokenHash === session.tokenHash ? previousRun : undefined;
          const phoneNumber = this.game.options.vibeTribe ? this.game.phone.connect(session.id) : undefined;
          clearTimeout(session.timeout);
          this.observations.joined(joined.player, joined.returning);
          this.checkpoint();
          this.start();
          this.send(ws, {
            type: 'welcome',
            id: session.id,
            token: joined.token,
            name: joined.player.name,
            serverName: cleanText(this.env.SERVER_NAME, 80),
            protocol: PROTOCOL,
            phoneNumber,
            voiceTicket: this.voice.register(session.id),
            username: profileForToken(this.game, joined.token)?.account?.username,
            ...(run?.controller ? { studioGenerating: true } : {}),
            ...(joined.player.admin ? { admin: true } : {}),
          });
          this.game.sendHouseRequests(session.id);
          if (this.game.options.vibeTribe) {
            this.game.studio.send(session.id);
            if (run?.outcome && Date.now() - run.started < 120_000) {
              this.send(ws, run.outcome);
              run.outcome = undefined;
            }
            this.game.economy.send(session.id);
            this.game.sendQuestJournal(session.id);
            this.game.sendBillboards(session.id);
          }
          this.send(ws, {
            type: 'notice',
            text: `Text chat is logged for ${this.observations.retentionDays} days for moderation. Details: community rules / privacy.`,
          });
        } catch (error) {
          this.observations.count('joinRejections');
          this.send(ws, { type: 'notice', text: (error as Error).message, tone: 'error' });
          this.closeGame(ws, 1008, 'Join rejected');
        }
        return;
      }
      if (!session.id) return;
      if (msg.type === 'ping' && Number.isFinite(msg.time)) {
        session.background = msg.background === true;
        this.send(ws, { type: 'pong', time: msg.time });
        return;
      }
      if (msg.type === 'studio' && (msg.action === 'generate' || msg.action === 'generate-part')) {
        if (this.game.options.vibeTribe) this.ctx.waitUntil(this.generateStudio(session, msg));
        return;
      }
      this.game.handle(session.id, msg);
    });
    ws.addEventListener('close', () => this.closeGame(ws, 1000, 'Connection closed'));
    ws.addEventListener('error', () => this.closeGame(ws, 1011, 'Connection failed'));
  }

  private async generateStudio(session: Session, msg: Extract<StudioClientMessage, { action: 'generate' | 'generate-part' }>) {
    const { id: resident, tokenHash } = session;
    if (!resident || !tokenHash) return;
    const now = Date.now();
    const game = this.game;
    const studio = game.studio;
    const previous = this.studioRuns.get(resident);
    if (previous?.controller || this.studioGeneration >= 4 || (previous?.started ?? 0) > now - 15_000) {
      studio.result(resident, msg.action, false, 'Wait before requesting another generation.');
      return;
    }
    let ticket;
    let partTicket: ReturnType<typeof studio.partGenerationTicket> | undefined;
    try {
      ticket = studio.generationTicket(resident, msg.house);
      if (msg.action === 'generate-part') partTicket = studio.partGenerationTicket(resident, msg.house, msg.part, msg.category);
    } catch (error) {
      studio.result(resident, msg.action, false, error instanceof StudioError ? error.message : 'Select your studio first.');
      return;
    }
    const controller = new AbortController();
    const run: StudioRun = { tokenHash, started: now, controller };
    this.studioRuns.set(resident, run);
    const stillAuthorized = () => this.game === game && this.studioRuns.get(resident) === run &&
      game.profiles.get(tokenHash)?.id === resident && !this.moderation.banned(resident);
    const report = (ok: boolean, message: string, partDesign?: StudioResult['partDesign']) => {
      const outcome: StudioResult = { type: 'studio-result', action: msg.action, ok, message, house: ticket.house, partDesign };
      for (const [socket, connection] of this.sessions) {
        if (connection.id !== resident || connection.tokenHash !== tokenHash) continue;
        this.send(socket, outcome);
        return;
      }
      run.outcome = outcome;
    };
    this.studioGeneration++;
    try {
      const args = [msg.integration, msg.prompt, this.env.STUDIO_MCP_ENDPOINTS ?? '', fetch, controller.signal] as const;
      if (partTicket) {
        const { part, category } = partTicket;
        const design = await generateStudioPart(part, ...args, category);
        if (!stillAuthorized()) return;
        const partDesign = studio.savePartDesign(resident, ticket.house, part, design, category);
        report(true, 'Component design saved to your workshop.', partDesign);
      } else {
        const proposal = await generateStudioProposal(...args, ticket.house, ticket.current);
        if (!stillAuthorized()) return;
        const { projectUrl: _, ...decoration } = proposal;
        const projectUrl = ticket.current?.projectUrl;
        studio.saveDraft(resident, ticket.house, { ...decoration, ...(projectUrl && { projectUrl }) }, {
          expectedVersion: ticket.version,
          forReview: true,
        });
        report(true, 'Private draft sent for administrator review.');
      }
    } catch (error) {
      if (stillAuthorized()) report(false, error instanceof StudioError ? error.message : 'Studio generation failed.');
    } finally {
      run.controller = undefined;
      this.studioGeneration--;
    }
  }

  async fetch(request: Request): Promise<Response> {
    try {
      return await this.route(request);
    } catch {
      console.error(JSON.stringify({ event: 'request_failed', path: new URL(request.url).pathname }));
      return json({ error: 'World request failed' }, 500);
    } finally {
      if (request.body && !request.body.locked) await request.body.cancel().catch(() => {});
    }
  }
  private async route(request: Request): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname,
      ip = clientIP(request);
    if (
      this.restoring &&
      (path === '/ws' ||
        path === '/voice' ||
        path === '/api/account' ||
        path.startsWith('/api/studio') || path === STUDIO_ART_SHEET ||
        (path.startsWith('/api/admin') && request.method !== 'GET'))
    )
      return json({ error: 'World restore in progress' }, 503);
    if (path === '/health') return new Response('ok');
    if (path === '/api/status')
      return json({
        name: cleanText(this.env.SERVER_NAME, 80),
        map: 'Union District',
        version: VERSION,
        protocol: PROTOCOL,
        players: this.game.players.size,
        maxPlayers: null,
        password: !!this.env.SERVER_PASSWORD,
        accounts: true,
      });
    if (path === '/api/account') {
      if (!allowedOrigin(request, this.env.ALLOWED_ORIGINS) || url.search)
        return json({ error: 'Account requests must use this server’s page.' }, 403);
      this.accountRequests++;
      try {
        const response = await handleHttp(request, (req, res) =>
          this.accounts.handle(req, res, ip, () => !request.signal.aborted),
        );
        this.ctx.waitUntil(this.observations.flush());
        return response;
      } finally {
        this.accountRequests--;
      }
    }
    if ((path === '/api/studio' || path.startsWith('/api/studio/') || path === STUDIO_ART_SHEET) && this.game.options.vibeTribe) {
      if (this.studioRequests >= 8) return json({ error: 'The studio is busy. Try again shortly.' }, 429);
      this.studioRequests++;
      try {
        return await studioHttp(this.game, request, allowedOrigin(request, this.env.ALLOWED_ORIGINS), (id) => !this.moderation.banned(id), async () => {
          const asset = await this.env.ASSETS.fetch(new Request(url.origin + STUDIO_ART_SHEET));
          if (!asset.ok) return json({ error: 'The art brief is unavailable.' }, 503);
          return new Response(asset.body, { headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="vibe-tribe-room-template.pdf"',
            'Cache-Control': 'private, no-store',
          } });
        });
      } finally {
        this.studioRequests--;
      }
    }
    if (path === '/api/admin' || path.startsWith('/api/admin/')) {
      const read = path !== '/api/admin' && !['/api/admin/world'].includes(path);
      if (!this.env.ADMIN_TOKEN && !(read && this.env.ANALYTICS_READ_TOKEN))
        return json(
          {
            error:
              'Operator access is not configured. Set ADMIN_TOKEN or ANALYTICS_READ_TOKEN for read-only logs.',
          },
          503,
        );
      const candidate = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
      if (!(
        secretMatches(candidate, this.env.ADMIN_TOKEN) ||
        (read && secretMatches(candidate, this.env.ANALYTICS_READ_TOKEN))
      ))
        return json({ error: 'Unauthorized' }, 401);
      if (path === '/api/admin/world') {
        if (request.method === 'GET') return json(this.game.exportWorld());
        if (request.method !== 'POST') return json({ error: 'Use GET or POST' }, 405);
        if (this.game.players.size || this.sessions.size || this.accountRequests || this.moderationRequests || this.studioRequests || this.studioGeneration)
          return json(
            {
              error: 'Restore requires no connected gameplay sockets or pending account/moderation requests.',
            },
            409,
          );
        // Bounded streaming body, including saves larger than the per-value storage limit.
        const reader = request.body?.getReader();
        if (!reader) return json({ error: 'Send a world.json backup' }, 400);
        this.restoring = true;
        let expired = false;
        const deadline = setTimeout(() => {
          expired = true;
          void reader.cancel().catch(() => {});
        }, 10_000);
        const parts: Uint8Array[] = [];
        let length = 0;
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            length += part.value.length;
            if (length > 32 * 1024 * 1024) {
              await reader.cancel();
              return json({ error: 'Backup exceeds 32 MiB restore limit' }, 413);
            }
            parts.push(part.value);
          }
          if (expired) return json({ error: 'Backup upload timed out' }, 408);
          const bytes = new Uint8Array(length);
          let offset = 0;
          for (const part of parts) {
            bytes.set(part, offset);
            offset += part.length;
          }
          const world = parseWorld(new TextDecoder().decode(bytes));
          // Validate and construct before touching the durable checkpoint.
          const replacement = new Game({ ...this.game.options, world });
          replacement.onHouseClaim = () => this.checkpoint();
          this.files.checkpoint('world', JSON.stringify(world));
          const onChat = this.game.onChat,
            onEvent = this.game.onEvent,
            onActivity = this.game.onActivity;
          this.game = replacement;
          this.studioRuns.clear();
          this.game.onChat = onChat;
          this.game.onEvent = onEvent;
          this.game.onActivity = onActivity;
          this.voice.close();
          this.voice = new VoiceRelay(this.game);
          this.accounts = new Accounts(
            this.game,
            () => this.checkpoint(),
            (id) => this.disconnect(id, 'Account session changed', false),
            (id) => this.moderation.banned(id),
          );
          this.observations.event('world_restore', {
            profiles: world.profiles.length,
            entities: world.entities.length,
          });
          this.ctx.waitUntil(this.observations.flush());
          return json({ ok: true });
        } catch (error) {
          return json({ error: (error as Error).message }, 400);
        } finally {
          clearTimeout(deadline);
          reader.releaseLock();
          this.restoring = false;
        }
      }
      this.moderationRequests++;
      try {
        const response = await handleHttp(request, (req, res) =>
          path === '/api/admin'
            ? this.moderation.handle(
                req,
                res,
                this.game,
                (id, reason) => this.disconnect(id, reason),
                () => this.checkpoint(),
              )
            : this.observations.handle(req, res),
        );
        this.ctx.waitUntil(this.observations.flush());
        return response;
      } finally {
        this.moderationRequests--;
      }
    }
    if (path === '/ws' || path === '/voice') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return json({ error: 'WebSocket upgrade required' }, 426);
      if (!allowedOrigin(request, this.env.ALLOWED_ORIGINS)) {
        this.observations.count('originRejections');
        return json({ error: 'Origin rejected' }, 403);
      }
      const voice = path === '/voice';
      const pending = voice
        ? this.voice.pending(ip)
        : [...this.sessions.values()].filter((s) => !s.id && s.ip === ip).length;
      this.joinRate.prune();
      this.voiceRate.prune();
      if (pending >= 8 || !(voice ? this.voiceRate : this.joinRate).allow(ip)) {
        this.observations.count('connectionRateRejections');
        return json({ error: 'Connection rate exceeded' }, 429);
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.binaryType = 'arraybuffer';
      server.accept();
      if (voice) {
        this.voice.connect(server, ip);
      } else this.connectGame(server, ip);
      return new Response(null, { status: 101, webSocket: client });
    }
    // These pages run Worker-first to retain page/referrer analytics (not for SPA routing).
    if (path === '/' || path === '/index.html') {
      const response = await this.env.ASSETS.fetch(request);
      if (request.method === 'GET' && response.ok) {
        this.observations.page(request.headers.get('Referer') ?? undefined);
        this.ctx.waitUntil(this.observations.flush());
      }
      return maybeMarkdown(request, response);
    }
    return json({ error: 'Not found' }, 404);
  }
}

export default {
  async fetch(request: Request, env: WorldEnv, ctx: ExecutionContext): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
      const origin = request.headers.get('Origin');
      const playerApi = path === '/api/status' || path === '/api/account' || path === STUDIO_ART_SHEET ||
        path === '/api/studio' || path.startsWith('/api/studio/');
      const cors = playerApi && origin && env.ALLOWED_ORIGINS.split(',').some((value) => value.trim() === origin);
      const corsHeaders = cors ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, MCP-Protocol-Version',
        Vary: 'Origin',
      } : undefined;
      if (playerApi && request.method === 'OPTIONS')
        return new Response(null, { status: cors ? 204 : 403, headers: corsHeaders });
      // Keep the ingress upload alive until forwarding settles, even when the object
      // rejects authorization before consuming the body. Cancellation stops the pump.
      if (request.body) {
        const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
        ctx.waitUntil(request.body.pipeTo(writable).catch(() => {}));
        request = new Request(request, { body: readable });
      }
      const response =
        ['/', '/index.html', '/ws', '/voice', '/health', STUDIO_ART_SHEET].includes(path) || path.startsWith('/api/')
          ? await env.WORLD.get(env.WORLD.idFromName('official')).fetch(request)
          : await maybeMarkdown(request, await env.ASSETS.fetch(request));
      if (response.status === 101) return response;
      const secured = new Response(response.body, response);
      if (corsHeaders) {
        secured.headers.append('Vary', 'Origin');
        secured.headers.set('Access-Control-Allow-Origin', corsHeaders['Access-Control-Allow-Origin']);
      }
      secured.headers.set('X-Content-Type-Options', 'nosniff');
      secured.headers.set('Referrer-Policy', 'same-origin');
      secured.headers.set('X-Frame-Options', 'SAMEORIGIN');
      secured.headers.set('Permissions-Policy', 'microphone=(self), camera=()');
      return secured;
    } catch {
      console.error(JSON.stringify({ event: 'worker_request_failed' }));
      return json({ error: 'World unavailable' }, 503);
    }
  },
} satisfies ExportedHandler<WorldEnv>;
