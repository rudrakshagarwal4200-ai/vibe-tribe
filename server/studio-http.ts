import { profileForToken } from './accounts.ts';
import type { Game } from './game.ts';
import { IMAGE_BYTES, record } from './studio-data.ts';
import { studioImage } from './studio-image.ts';
import { boundedBytes, MCP_VERSION, studioTemplate } from './studio-integrations.ts';
import { sourceFiles, sourceLines, sourceText } from './studio-source.ts';
import { StudioError } from './vibe-studio.ts';
import { STUDIO_ART_SHEET, STUDIO_PROJECT_URL_LIMIT } from '../shared/vibe-studio.ts';

const json = (value: unknown, status = 200, headers?: Record<string, string>) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const png = (image?: string) =>
  image
    ? new Response(Uint8Array.from(Buffer.from(image, 'base64')), {
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      })
    : json({ error: 'Room art is unavailable.' }, 404);
const body = async (request: Request) => {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    throw new StudioError('Send application/json.');
  const bytes = await boundedBytes(
    request.body,
    16 * 1024,
    AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
  );
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!record(parsed)) throw new Error();
    return parsed;
  } catch {
    throw new StudioError('Send a JSON object.');
  }
};

const sourceRoute = '/api/studio/source';
const agentRules =
  'Use application source as read-only reference. Draft decorations, layout blocks and supported room apps for the house linked to this key. ' +
  'Include projectUrl when the resident supplies an absolute HTTPS project link. ' +
  'Each agent save creates a private review request. A district administrator decides what gets published.';
const readOnly = { readOnlyHint: true };
const tools = [
  {
    name: 'list_project_files',
    description: 'List the read-only Vibe Tribe application source paths.',
    annotations: readOnly,
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'read_project_file',
    description: 'Read a line range from a source path returned by list_project_files.',
    annotations: readOnly,
    inputSchema: {
      type: 'object',
      required: ['path'],
      additionalProperties: false,
      properties: {
        path: { type: 'string' },
        startLine: { type: 'integer', minimum: 1 },
        lineCount: { type: 'integer', minimum: 1, maximum: 160 },
      },
    },
  },
  {
    name: 'room_template',
    description: 'Get the Vibe Tribe room footprint, asset and app template.',
    annotations: readOnly,
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'get_room_draft',
    description: 'Read your private room workspace.',
    annotations: readOnly,
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'save_room_draft',
    description: 'Save private decorations and automatically send the revision for administrator review. Call room_template first.',
    inputSchema: {
      type: 'object',
      required: ['title', 'description', 'decor'],
      additionalProperties: false,
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        projectUrl: {
          type: 'string',
          maxLength: STUDIO_PROJECT_URL_LIMIT,
          pattern: '^[Hh][Tt][Tt][Pp][Ss]://[^/?#@]+(?:[/?#]|$)',
          description: 'Optional absolute HTTPS project link without embedded credentials or whitespace.',
        },
        decor: { type: 'array', items: { type: 'object' } },
        layout: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'submit_room_draft',
    description: 'Send an existing private draft to the district administrator for approval. Agent saves already do this.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
];

async function mcp(
  game: Game,
  request: Request,
  auth: { resident: string; house: string },
  check: () => void,
) {
  if (request.method !== 'POST')
    return json({ error: 'Use POST for Streamable HTTP.' }, 405, { Allow: 'POST' });
  let msg: Record<string, unknown>;
  try {
    msg = await body(request);
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid RPC body.' } }, 400);
  }
  const id =
    (typeof msg.id === 'string' && msg.id.length <= 96) || typeof msg.id === 'number' ? msg.id : null;
  const rpc = (result: unknown) => json({ jsonrpc: '2.0', id, result });
  const error = (code: number, message: string, status = 200) =>
    json({ jsonrpc: '2.0', id, error: { code, message } }, status);
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string')
    return error(-32600, 'Invalid JSON-RPC message.', 400);
  if (id === null && msg.id === undefined && msg.method.startsWith('notifications/'))
    return new Response(null, { status: 202 });
  if (id === null) return error(-32600, 'Provide a valid JSON-RPC ID.', 400);
  if (msg.method === 'initialize') {
    const requested = record(msg.params) ? msg.params.protocolVersion : undefined;
    return rpc({
      protocolVersion: ['2025-11-25', '2025-06-18', MCP_VERSION].some((v) => v === requested)
        ? requested
        : MCP_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: 'Vibe Tribe Room Studio', version: '1.1.0' },
      instructions: agentRules,
    });
  }
  if (msg.method === 'ping') return rpc({});
  if (msg.method === 'tools/list') return rpc({ tools });
  if (msg.method !== 'tools/call') return error(-32601, 'Method not supported.');
  if (!record(msg.params)) return error(-32602, 'Send a tool name and arguments.');
  const { resident, house } = auth;
  const tool = (value: object, isError = false) =>
    rpc({
      content: [{ type: 'text', text: JSON.stringify(value) }],
      ...(isError ? { isError } : { structuredContent: value }),
    });
  try {
    check();
    switch (msg.params.name) {
      case 'list_project_files':
        return tool({ files: sourceFiles() });
      case 'read_project_file': {
        const args = msg.params.arguments;
        if (!record(args)) throw new StudioError('Provide a project path.');
        return tool(sourceLines(args.path, args.startLine, args.lineCount));
      }
      case 'room_template':
        return tool({ house, template: studioTemplate(house), rules: agentRules });
      case 'get_room_draft':
        return tool(game.studio.ownedDraft(resident, house));
      case 'save_room_draft':
        game.studio.saveDraft(resident, house, msg.params.arguments, { forReview: true });
        return tool({ house, status: 'submitted', message: 'Private draft sent for administrator review.' });
      case 'submit_room_draft':
        game.studio.submit(resident, house);
        return tool({ house, status: 'submitted' });
      default:
        return error(-32602, 'Unknown room tool.');
    }
  } catch (problem) {
    return tool(
      {
        error:
          problem instanceof StudioError
            ? problem.message
            : 'The room studio failed to process the tool call.',
      },
      true,
    );
  }
}

export async function studioHttp(
  game: Game,
  request: Request,
  originAllowed: boolean,
  authorized: (resident: string) => boolean,
  artSheet: () => Promise<Response>,
): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const publicProfile = /^\/api\/studio\/profiles\/([a-z0-9-]{1,64})(\/image)?$/.exec(pathname);
  if (publicProfile) {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405, { Allow: 'GET' });
    const profile = game.studio.published(publicProfile[1]);
    if (publicProfile[2]) {
      const revision = new URLSearchParams(search).get('revision');
      if (revision !== null && revision !== profile?.revision) return json({ error: 'Artwork revision unavailable.' }, 404);
      return png(game.studio.image(publicProfile[1]));
    }
    return profile ? json(profile) : json({ error: 'No approved studio room.' }, 404);
  }
  if (!originAllowed || search) return json({ error: 'Studio requests must use this server.' }, 403);
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-z0-9_]{1,80})$/i)?.[1] ?? '';
  const privateImage = /^\/api\/studio\/image\/([a-z0-9-]{1,64})$/.exec(pathname);
  if (privateImage && request.method === 'GET') {
    const profile = profileForToken(game, token);
    const house = privateImage[1];
    const owner = profile && game.studio.canEditRoom(profile.id, house);
    if (
      !profile ||
      !authorized(profile.id) ||
      !(owner || (profile.account && game.options.adminProfileId === profile.id))
    )
      return json({ error: 'Room art is unavailable.' }, 404);
    return png(game.studio.draftImage(house, Boolean(owner)));
  }
  const auth = game.studio.keyOwner(token);
  const check = () => {
    const live = game.studio.keyOwner(token);
    if (!auth || live?.resident !== auth.resident || live.house !== auth.house || !authorized(auth.resident))
      throw new StudioError('Studio key is no longer active.');
  };
  if (!auth || !authorized(auth.resident))
    return json({ error: 'Use an active Vibe Tribe studio key.' }, 401, {
      'WWW-Authenticate': 'Bearer realm="Vibe Tribe studio"',
    });
  if (pathname === '/api/studio/mcp') return mcp(game, request, auth, check);
  if (pathname === sourceRoute || pathname.startsWith(sourceRoute + '/')) {
    if (request.method !== 'GET') return json({ error: 'Project source is read-only.' }, 405, { Allow: 'GET' });
    if (pathname === sourceRoute) return json({ files: sourceFiles() });
    let path: string;
    try {
      path = decodeURIComponent(pathname.slice(sourceRoute.length + 1));
    } catch {
      return json({ error: 'Invalid source path.' }, 400);
    }
    const text = sourceText(path);
    return text === undefined ? json({ error: 'Source file unavailable.' }, 404) : new Response(text, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }
  if (pathname === STUDIO_ART_SHEET) {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405, { Allow: 'GET' });
    return artSheet();
  }
  const { resident, house } = auth;
  try {
    if (pathname === '/api/studio/image') {
      if (request.method === 'GET') return png(game.studio.draftImage(house, true));
      if (request.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405, { Allow: 'GET, POST' });
      if (request.headers.get('Content-Type') !== 'image/png')
        return json({ error: 'Upload an image/png request body.' }, 415);
      const data = await boundedBytes(
        request.body,
        IMAGE_BYTES,
        AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
      );
      const image = studioImage(data);
      check();
      const current = game.studio.ownedDraft(resident, house);
      game.studio.saveDraft(
        resident,
        house,
        current.draft ?? { title: current.houseName, description: '', decor: [] },
        { image, forReview: true },
      );
      return json({ house, status: 'submitted', hasImage: true });
    }
    if (pathname !== '/api/studio') return json({ error: 'Not found.' }, 404);
    if (request.method === 'GET')
      return json({ house, template: studioTemplate(house), rules: agentRules, workspace: game.studio.ownedDraft(resident, house) });
    if (request.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405, { Allow: 'GET, POST' });
    const msg = await body(request);
    check();
    if (msg.action === 'save-draft') game.studio.saveDraft(resident, house, msg.proposal, { forReview: true });
    else if (msg.action === 'submit') game.studio.submit(resident, house);
    else throw new StudioError('Choose save-draft or submit.');
    return json({ house, workspace: game.studio.ownedDraft(resident, house) });
  } catch (error) {
    return json(
      { error: error instanceof StudioError ? error.message : 'Could not complete the studio request.' },
      error instanceof StudioError ? 400 : 503,
    );
  }
}
