# Vibe Tribe · Phase II

The live M atlas and circular minimap use the current district's building footprints and heights. The map opens fitted to the viewport, offers zoom and pan, and highlights selected places in the directory. Player location comes from the predicted multiplayer position. There is no map teleportation. The graphite palette and orange direction marker follow the supplied navigation reference.

## Existing district survey

The playable district measures 240 × 240 metres and contains 17 building shells. The shortest gap between footprints is 4.5 m between Union Café and Marlow Arms. From the central spawn, exterior approach points range from 19.1 m at Union Café to 107.6 m at Union Foundry in straight-line distance. Actual paths are longer. The map work preserves the existing architecture and roads. The planned 24-office transformation requires additional building shells or a later layout revision.

## Phase II

- The client retains the existing Three.js scene, account flow, text and voice, doors, and fixed-step multiplayer. Vibe Tribe blocks combat, jobs, shop, crime and other roleplay actions on the server. Upstream fixtures still exercise legacy internals.
- The existing apartment tests cover all 24 units, including bedroom and bathroom routes. Individual home pod design and custom interiors are a separate milestone.
- The remaining district work includes 24 independent offices, owner nameboards, wayfinding kiosks, and the outdoor hoverboard.
- The challenge submission rules call for private drafts and admin approval, stable public profile links, touch and keyboard map navigation, and the MCP, API key, PDF and transparent PNG submission paths. Billing is outside the product scope.
- The low-end frame target is a 10 ms budget for 100 FPS. Measure it on the target graphics hardware with several players before claiming it.

## Local play

- **Drone view** opens from the gameplay shortcuts, the district map, or **K**. The angled camera frames all the islands. Drag or use the arrow keys to orbit. Select **Return to district** or press **K** or **Esc** to exit.
- **Sign in** with your username and password when opening a new tab. Usernames can be 3–40 characters and support letters, numbers, spaces, dots, underscores, and hyphens.
- **Admin panel** appears in the upper-right HUD for the signed-in district admin. Press **F3** to open daylight controls, Room Studio reviews, and Bank grants.
- **Town life** includes 20 hosts and NPCs on the main island. Brand Showcase and Southwatch Bazaar have nine each, Tournament Island has seven, and Meetup Island has ten. Union Hospital has reception, a hospital guide, and the dental clinic quest.
- **Mission Control** is in the center plaza. Walk up to the console as admin and press **E** to open its controls. Use **Close controls**, **E**, or **Esc** to step away. At sea, close the controls and board through the hatch. The admin starts the dive and pilots with **WASD**, **Space** and **Ctrl**. **H** surfaces the sub or starts the spacecraft return. After surfacing, use **Return home** at the console to lift the islands back to sky level. Up to 50 people can board a vessel. A server restart returns the district to its home position.
- **Union Cinema** is on Tournament Island, west of the district. Press **E** facing the screen. The admin chooses **Share screen** and picks a tab, window or display in the browser. Viewers in the cinema can watch on the projection screen and open fullscreen. The host supports up to eight direct WebRTC viewers. Networks that require a TURN relay need additional deployment configuration.
- **Market** is in the upper-right HUD. District stock resets weekly. Buy a pad for an occupied home and obtain a shuttle, then use **J** or **Call shuttle** to summon it. **E** boards when it has landed. Use the Bank menu for gifts, loans and admin grants. A permanent account with an occupied house can apply for a seller pass at the mayor’s desk.
- **Brand Showcase Island** floats 72 metres above Union District. Use **M** to find the Showcase shuttle south of Union Square. Press **E** at either landing to call or board the public shuttle. Each ride travels vertically to the opposite landing. The atlas and minimap show the island’s ten project houses on their own level. Press **E** in a house for its project link and public room profile.
- The showcase billboard rotates through the ten projects. Admins can schedule up to 12 direct HTTPS image, video or audio clips. Visitors choose **Play shared playlist** to load the media. Image and video hosts must permit cross-origin access.
- **Tournament Island** hosts the cinema and the separate Tournament Ring. Press **E** near the ring, select a style and wait for a second player. Matches use Arena Clash’s rules with the two players’ Vibe Tribe avatars and independent match health. **F2** opens the field-of-view controls for both cameras.
- **Quest Island** is across Lantern Bridge to the east. Five guides roam the mainland with deliveries for contacts on the island. The phone’s Quests app lists them and shows the district event schedule. Each completed island quest awards Meme Coins once. Meetup Commons still has six first-come stalls with group text and voice. Use **E** at the commons and draw around an open stall to claim one.
- **Phone** opens from the lower-right icon. Press **Esc** from the street if the browser is holding the mouse. Use a connected resident’s district number for calls and messages. Message threads last for the current connection. Click the microphone in the HUD or on the phone to enable it. **V** is push-to-talk in the street. Accepted calls use the microphone while the window is in focus.
- **Gas and bicycles.** Select **Drive** on an owned car in Market. Stop in a marked Gas bay and press **E** or click **Fill gas**. Shut off the pump at full to prevent a spill. If the car stalls on the road, stay seated and choose **Roadside → Call tow truck** on the phone. A short tow brings the car to a clear bay. Borrow a bicycle with **E** at one of the three marked stands.
- **Southwatch Bazaar** has clothing, accessory, food and home decor shops. Visit the shop and press **E** to browse. Purchased homewares can be added to the owner’s private Room Studio draft. The public profile changes after admin approval.

## Connect an AI to Room Studio

1. Occupy a house. At its entrance ring, choose **Configure room**. Inside, face the mainframe and press **E** to find the same button. **Room Studio** is also in the district menu. District admins can choose any of the ten project houses under **Room workspace**.
2. Open **Connect an agent or upload artwork** and select **Create room key**. Grant the key only to agents you trust with this house’s private drafts. Replacing or revoking the key immediately cuts off the old connection.
3. **MCP.** Use the copied `/api/studio/mcp` address with a Streamable HTTP client. Send the room key as an `Authorization: Bearer …` header. Call `room_template` for the measurements and supported room elements, then `save_room_draft`. Call `get_room_draft` to check the result.
4. **API key.** Use the same Bearer header for `GET /api/studio` and `POST /api/studio` with `{"action":"save-draft","proposal":{…}}`. The proposal follows the same room template.
5. **PDF and PNG.** Download the art brief for the agent and upload its transparent RGBA PNG. The limits are 512 × 512 pixels and 160 KB, with at least one transparent pixel. Agents can use an authenticated `GET /vibe-tribe-room-template.pdf` and send the raw PNG to `POST /api/studio/image` with `Content-Type: image/png`.

An agent can list the build’s application source with MCP `list_project_files` and read it with `read_project_file`. The equivalent GET-only API uses `/api/studio/source` and `/api/studio/source/<path>`. The room key permits source reads and private decoration proposals for its house. The source snapshot contains the application code and entry pages.

MCP and API saves, **Build with AI**, and PNG uploads automatically put a private revision in the admin’s review queue. The admin gets an in-game notice and can use **Admin panel → Room reviews** to accept the revision or return it with a note. The last approved room stays public until a new revision is accepted. Use **Submit for review** for manually saved drafts.

For Codex CLI, set `VIBE_ROOM_KEY` in its environment and run:

```powershell
codex mcp add vibe-tribe --url http://localhost:8788/api/studio/mcp --bearer-token-env-var VIBE_ROOM_KEY
```

**Build with AI** uses a separate provider credential. Enter an OpenAI or Gemini API key for one request, or choose an outbound Streamable HTTP provider listed in the Worker’s `STUDIO_MCP_ENDPOINTS` configuration. External agents can use the room MCP address without an outbound provider. Generated room layouts go straight to private review.

The Room Studio template includes the selected building’s interior dimensions and entrance clearance. Use **Build with AI** or **Edit manually → Custom 3D layout** to place up to 32 colored solid blocks inside that volume. Walls, platforms, and other blocks become visible and collidable after approval. The project houses start with curated interiors approved through Room Studio. Their current public design stays visible while a new draft awaits review.
