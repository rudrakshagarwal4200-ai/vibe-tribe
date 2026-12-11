# Vibe Tribe

A multiplayer floating district with homes, island venues, and AI-assisted room design. Explore the bridges, meet other residents, and build a space of your own in Room Studio.

[Run the game](#run-locally) · [Hackathon walkthrough](docs/JUDGING.md)

![Vibe Tribe's multiplayer district](public/social-card.png)

## Run locally

Requires Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the local URL shown by Wrangler, usually `http://localhost:8787`. Sign in or enter as a guest. Use **M** for the district map, **P** for the phone, **F2** for field of view, and **E** to use nearby places.

The twelve resident houses come furnished. Step onto a house’s entrance ring, choose **Occupy house**, then **Enter house**. Walk forward to see the kitchen, living room, bedroom and workspace. If you’ve already closed the panel, press **E** on the ring to open your front door.

Press **E** at a bicycle stand to borrow a bike. Cars and bicycles use **↑** to accelerate, **↓** to slow down and reverse, and **← / →** to steer. **WASD** also works; **Space** brakes and **G** dismounts once stopped.

![The furnished living room, kitchen and bedroom, and a resident riding a bicycle](docs/media/homes-and-riding.jpg)

## Room Studio

Occupy a house, then open **Configure room** at its entrance or mainframe. Under **Decorate your room**, choose a spot, select furniture and a finish, then **Save furniture to my house**. Your saved draft appears in your house immediately. Use **Room profile & project** to attach a website. You can also connect **OpenAI**, **Gemini**, or a district-configured **MCP server** to design in chat. Use **View draft in house** to inspect the result.

To connect an external agent or upload artwork, open **API & MCP**. Create a room key, copy the MCP or REST API address, and enter the key as a Bearer token. A district admin approves new public versions.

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
