# Brand Showcase Island

The two rows of public houses face one shared promenade on an island 104 metres across, 72 metres above Union District. Board the shuttle south of Union Square with **E**, then follow **Project Houses** from the upper landing. Each building keeps the project ID, website, dimensions and open doorway used by its Room Studio workspace.

### Visiting a project

Walk into a house and look at the framed display on the rear wall. From a few steps away, press **E** or **click** to change the exhibit on the wall. Looking away or walking back toward the door clears the prompt. Each visitor can browse at their own pace.

In **VITAL**, walk between the weight bench and the hydration station to flip through the training, water and food journal. Click the illustration, or press **Shift+E**, to log a practice entry. In **YipLabs.be**, use the same action to open the bake list, flower list or pottery collection inside a sample storefront. Click a named tab at the bottom of either board to go straight to that example. The other houses present a map-making canvas, a sample deployment, a broadcast desk, a community noticeboard, focus sessions, a freelancer’s portfolio, a call desk and an illustrated archive. These are local exhibit examples, available without opening the project websites.

A curator’s approved title, description and PNG go on the wall. Longer descriptions have multiple pages; artwork also gets a full page. If an approved cabinet or backdrop would cover the display, the frame can hang on a clearer side wall. Where a project has a terminal, look at its screen and use the action shown there. For a two-choice poll, **E** votes for the first option and **Shift+E** for the second. Opening a room or reading the question does not cast a vote.

| Inside the VITAL gym | Inside the YipLabs design workshop |
| --- | --- |
| ![A barbell rack and hydration station flank VITAL’s illustrated training journal.](images/showcase-vital-room.webp) | ![A computer, phone and miniature storefront sit beside the YipLabs display.](images/showcase-yiplabs-room.webp) |
| [Water journal close-up](images/showcase-vital-journal.webp) | [Storefront catalog close-up](images/showcase-yiplabs-storefront.webp) |

| Project | Architecture | Interior detail |
| --- | --- | --- |
| [CoLateral](https://colateralai.com) | North-light atelier: three sawtooth roof bays, timber frames and steel sash | A shared drafting surface and scale model |
| [breezedeploy](https://breezedeploy.dev) | Tapered metal shed with a climbing roofline, tension stays and vertical fins | A three-stage deployment rack |
| [TOMMYYIPXYZ](https://www.youtube.com/@TOMMYYIPXYZ) | Picture house: rounded projecting marquee, horizontal brightwork and a stepped crown | A mixing desk with preview and program monitors |
| [VITAL](https://vital-web-sigma.vercel.app) | A barrel-roofed training hall with exposed diagonal timber bracing | A recovery bench beside the hydration station |
| [DollarVibeClub](https://www.dollarvibeclub.com) | A shaded community loggia with repeated masonry arches | Conversation banquettes and a shared table |
| [B2G Pomodoro](https://b2gpomodoro.me) | A low asymmetric study house with a slatted cedar screen | A shaded reading task light and notebooks |
| [NovaFront](https://novafront.cc) | A gallery with a butterfly roof, deep display reveal and sun fins | A stepped material sample display |
| [Hey Quad](https://heyquad.com) | A stepped telephone exchange with fluted metal piers | A felt-lined listening alcove |
| [YipLabs.be](https://yiplabs.be) | A brick workshop with three gables, steel tie plates and sash windows | A two-device test bench and shop-front swatches |
| [Vestige](https://learnvestige.app) | A vaulted archive with arched lights and a stone portico | An open facsimile beside the archive shelves |

The ten program identities come from the recorded event roster in `shared/showcase.ts` and the original approved Studio drafts. A December 10, 2026 source check confirmed the published descriptions for breezedeploy, VITAL, B2G Pomodoro and Vestige. CoLateral’s current page describes a consultancy tool, and NovaFront’s current page describes restaurant QR menus; the game preserves the original event entries. The YouTube channel served a page without a usable description; three other project domains could not be revalidated. These are original architectural interpretations of the projects.

## How the buildings work

The facade is constructed from sills, lintels, piers and mullions, with one thin, see-through pane in each opening. Shared procedural masonry, timber and metal, vertex tint and a single sign atlas keep all ten shells to seven material batches. There is no extra per-frame update for the buildings.

The roof render mesh and physical surface both use the section in `shared/showcase-architecture.ts`. On a slope, physics follows strips with at most 0.30 m rise per strip. The underlying room ceiling still defines the original Studio volume. Both the production movement code and the visible transit deck use the four floor panels around the upper shuttle shaft.

## How to design one of these rooms with an AI

1. In **Room Studio**, the district curator selects a project house. Under **API & MCP**, choose **Create room key**. The key grants access to that house's design workspace.
2. In an MCP client that supports **Streamable HTTP**, use the URL copied from Studio (locally, `http://127.0.0.1:8841/api/studio/mcp`) and set the room key as the Bearer token. The agent calls `room_template` to get the project brief, available finishes and furniture, and the buildable dimensions.
3. Ask for a concrete change, for example: “Give Hey Quad a quiet listening booth along a side wall, with a clear view of the exhibit.” The published starter layout includes three furniture footprints. Keeping a footprint keeps its modeled furniture; replacing it changes that station. The agent submits the design through `save_room_draft`. Studio validates the dimensions and keeps that revision private. The agent can call `get_room_draft` to check what was saved.
4. A curator inspects the draft in the house and approves that revision in **Admin panel → Room reviews**. Visitors then see the furnishings, project notes and artwork in the house. The public profile remains available for sharing. Revoke the room key in **API & MCP** to end the agent's access.

The room key is separate from a model provider key. **AI chat** in Studio can send a request directly to the selected provider; an external agent can instead use its own model and talk to the house through MCP. Both workflows produce a reviewable room interior. The island, roof shapes, and shuttle are built into the game.

The local preview supports ordinary resident accounts immediately. To review the public project houses in that persistent world, start the preview with its own `VIBE_PREVIEW_ADMIN_PROFILE` (UUID), `VIBE_PREVIEW_ADMIN_USERNAME` and `VIBE_PREVIEW_ADMIN_PASSWORD_HASH` (the application's scrypt format). To offer an outbound MCP design provider, set `VIBE_PREVIEW_MCP_ENDPOINTS` in the same format as the game's `STUDIO_MCP_ENDPOINTS`. Neither setting is required for the ten-room verification below.

To exercise all ten room scopes locally, build the project, then run:

```sh
node --import tsx scripts/showcase-room-mcp.ts
```

This verifier creates its own temporary Worker and curator. It negotiates MCP, reads each template, submits a draft, compares the private read-back, approves its exact revision, compares the public room, and checks that a revoked key is rejected. An optional `--input <proposals.json>` replaces the input proposals and `--export <new-file.json>` writes back the ten verified proposals. The script has no remote target.
