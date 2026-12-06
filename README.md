# Vibe Tribe

A multiplayer floating district with homes, island venues, and AI-assisted room design. Explore the bridges, meet other residents, and build a space of your own in Room Studio.

![Vibe Tribe's multiplayer district](public/social-card.png)

## Run locally

Requires Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the local URL shown by Wrangler, usually `http://localhost:8787`. Sign in or enter as a guest. Use **M** for the district map, **P** for the phone, **F2** for field of view, and **E** to use nearby places.

## Room Studio

Occupy a house, then open **Room Studio**. Choose **OpenAI**, **Gemini**, or a district-configured **MCP server** to generate a private draft in the game. To connect an external agent or upload artwork, expand **Connect an agent or upload artwork**. Create a room key, copy the MCP address, and enter the key in your agent as a Bearer token. A district admin must approve drafts before they become public.

See the [Vibe Tribe guide](docs/VIBE-TRIBE.md) for the REST API, PDF and PNG workflow, and island controls.

## Development

```sh
npm run typecheck
npm test
npm run check
```

The project uses TypeScript, Three.js, and a Cloudflare Worker with a SQLite-backed Durable Object. See [hosting](docs/HOSTING.md), [observability](docs/OBSERVABILITY.md), and the [regression and release history](docs/TESTING.md).

## License

MIT. The original code and procedural assets are copyright Devan Metz. [License](LICENSE) · [Upstream source](https://github.com/DevanMetz/openrp)
