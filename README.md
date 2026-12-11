# Vibe Tribe

A multiplayer floating district with homes, island venues, and AI-assisted room design. Explore the bridges, meet other residents, and build a space of your own in Room Studio.

[Run locally](#run-locally) · [Shuttle, houses and performance](docs/DISTRICT-PREVIEW.md) · [Hackathon walkthrough](docs/JUDGING.md)

![Vibe Tribe's multiplayer district](public/social-card.png)

## Run locally

Requires Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the local URL shown by Wrangler, usually `http://localhost:8787`. Sign in or enter as a guest. Use **M** for the district map, **B** to switch camera, **F2** for field of view, and **E** to use nearby places. Click the phone in the lower right for calls, messages, roadside help and quests. If the game is holding the mouse, press **Esc** first.

The Vibe Coast edition adds a coastal world, animated human characters, and seven [outdoor advertising placements](docs/VIBE-TRIBE.md#outdoor-advertising). See [asset credits](docs/COASTAL-ASSETS.md) for source and license information.

To explore the coast in a separate local world, run `npm run preview:coast` and open [localhost:8808](http://127.0.0.1:8808/).

The twelve resident houses come furnished. Step onto a house’s entrance ring, choose **Occupy house**, then **Enter house**. Walk forward to see the kitchen, living room, bedroom and workspace. If you’ve closed the panel, press **E** on the ring to open your front door or **C** to reopen the options.

Press **E** at a bicycle stand to borrow a bike. Cars and bicycles use **↑** to accelerate, **↓** to slow down and reverse, and **← / →** to steer. **WASD** also works; **Space** brakes and **G** dismounts once stopped.

![The furnished living room, kitchen and bedroom, and a resident riding a bicycle](docs/media/homes-and-riding.jpg)

### District preview

Run `npm run preview:district` for a separate local world, then open [localhost:8841](http://127.0.0.1:8841/). Choose **M → Showcase shuttle**, walk to the landing south of Union Square and press **E**. The eight-seat shuttle rises 72 metres to the [ten project houses](docs/SHOWCASE-ARCHITECTURE.md). Press **E** at the upper landing to return.

Inside a project house, walk up to its exhibit. **E** turns the wall display, and clicking a named tab selects that example. Try logging a glass of water in VITAL or opening a storefront catalog in YipLabs. Approved project descriptions and artwork appear on the walls.

In **Settings → Graphics quality**, **Adaptive** adjusts the 3D resolution as frame times change. **Native** uses the display resolution up to 3840 × 2160 with efficient lighting; **Cinematic** adds soft shadows. **Performance** caps the scene at 1080p. Settings shows the actual 3D resolution. Menus and the shuttle display stay at screen resolution.

### Local owner account

To run a world you can administer, build the game and create an owner:

```sh
npm run build
node --import tsx scripts/local-owner-preview.mjs --setup-owner "Your username"
```

Enter your password at the hidden prompt, open [localhost:8786](http://127.0.0.1:8786/) and sign in with that account. Press **F3** for the admin panel. On later runs, use `node --import tsx scripts/local-owner-preview.mjs` without setup. The world stays in `.wrangler/owner-preview/state`; the adjacent `owner.json` stores only the owner’s profile ID. Use `--port NUMBER` to change the port. Ctrl+C stops the preview.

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
