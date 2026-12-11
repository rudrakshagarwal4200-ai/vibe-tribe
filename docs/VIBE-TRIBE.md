# Vibe Tribe · Phase II

The live M atlas and circular minimap use the current district's building footprints and heights. The map opens fitted to the viewport, offers zoom and pan, and highlights selected places in the directory. Player location comes from the predicted multiplayer position. There is no map teleportation. The graphite palette and orange direction marker follow the supplied navigation reference.

## District layout

Union District sits on a circular deck 270 m across. Four bridges connect it to Airport Island, Quest Island, Tournament Island and Southwatch Bazaar. The Brand Showcase is a separate deck 72 m above the district, reached by shuttle. There are 12 claimable mainland houses, five mainland civic frontages and ten project pavilions on the upper deck. The entrance on a project pavilion does not count as a claimable house.

The original survey covered the 240 × 240 m city before the islands were added. Its 17 building shells and 4.5 m minimum footprint gap describe that starting layout. See the [district walkthrough](DISTRICT-WALKTHROUGH-QA.md) for the routes exercised on the current streets.

## Phase II

- The client retains the existing Three.js scene, account flow, text and voice, doors, and fixed-step multiplayer. Vibe Tribe blocks combat, jobs, shop, crime and other roleplay actions on the server. Upstream fixtures still exercise legacy internals.
- The existing apartment tests cover all 24 units, including bedroom and bathroom routes. Individual home pod design and custom interiors are a separate milestone.
- The remaining district work includes 24 independent offices, owner nameboards, wayfinding kiosks, and the outdoor hoverboard.
- The challenge submission rules call for private drafts and admin approval, stable public profile links, touch and keyboard map navigation, and the MCP, API key, PDF and transparent PNG submission paths. Billing is outside the product scope.
- The low-end frame target is a 10 ms budget for 100 FPS. Measure it on the target graphics hardware with several players before claiming it.

## Local play

- **Resident handbook.** The illustrated book appears when a resident first joins on a browser. Click the cover and turn the pages. Choose **Enter district** when done or **Skip tutorial** to go straight into the game. Reopen it from **Controls → Open resident handbook**.
- [Hackathon walkthrough](JUDGING.md) covers local play, admin access, expeditions and the Room Studio demo.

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
- **Quest Island** is across Lantern Bridge to the east. Five guides roam the mainland with deliveries for contacts on the island. The phone’s Quests app shows the five guides, active delivery contacts and the district event schedule. Select a destination to highlight it on the atlas. Each completed island quest awards Meme Coins once. Meetup Commons still has six first-come stalls with group text and voice. Use **E** at the commons and draw around an open stall to claim one.
- **Phone** opens from the lower-right icon. Press **Esc** from the street if the browser is holding the mouse. Use a connected resident’s district number for calls and messages. Message threads last for the current connection. Click the microphone in the HUD or on the phone to enable it. **V** is push-to-talk in the street. Accepted calls use the microphone while the window is in focus.
- **Gas and bicycles.** Select **Drive** on an owned car in Market, or press **E** to borrow a bicycle at a marked stand. Use **↑** to accelerate, **↓** to brake and reverse, and **← / →** to steer. **WASD** also works. **Space** brakes; press **G** once stopped to get out or dismount. Stop a car in a marked Gas bay and press **E** or click **Fill gas**. Shut off the pump at full to prevent a spill. If a car stalls, stay seated and choose **Roadside → Call tow truck** on the phone.
- **Southwatch Bazaar** has clothing, accessory, food and home decor shops. Visit the shop and press **E** to browse. Purchased homewares can be added to the owner’s private Room Studio draft. The public profile changes after admin approval.

## Connect an AI to Room Studio

[Start the game locally](../README.md#run-locally), step onto a numbered house’s entrance ring, and choose **Occupy house**. Choose **Enter house** and walk forward to see the furnishings, or choose **Configure room** to change them. Press **C** on the ring to reopen the entrance panel. Inside, face the mainframe and press **E** for the same editor; you can also choose **Room Studio** from the district menu. District admins can select any of the ten project houses under **Room workspace**.

[See House 02 from the doorway and the owner’s saved sofa in Room Studio.](media/house-02-walkthrough.jpg)

### Design in the game

1. Open **AI chat**, choose OpenAI or Gemini, and paste your provider’s API key. Use the provider link if you need to create a key, then select **Open AI chat**. The provider list also includes MCP when the district configures servers through `STUDIO_MCP_ENDPOINTS`. Room Studio keeps the credential in memory for your sign-in and clears it when you select **Disconnect AI** or sign out.
2. Describe a design, then ask for follow-up changes in the same chat. The AI receives the room’s latest saved design, the furniture catalog, four placement spots and the actual room dimensions. For hands-on decorating, use **Decorate your room**: choose a spot, a furnishing and a finish, then **Save furniture to my house**. The catalog includes sofas, beds, dining sets and desks. **Advanced: custom 3D layout** supports up to 32 additional blocks for architecture.
3. Select **View draft in house** for a private 3D tour. Drag to look around, use **Next view** to inspect the furnishings, and select **Back to Room Studio** to keep editing. You can also walk into your own house from the street to see the draft. Visitors and collisions use the approved design. Select **Show published room** to compare with it.
4. To attach a project to your room, add its full HTTPS address under **Room profile & project → Project website**, save the draft, and select **Submit for review**. Agents can supply the same optional field as `projectUrl`. The approved public room profile shows a **Visit project** link.

### Connect an external agent

1. Open **API & MCP** and select **Create room key**. Copy the room key and the **MCP server URL** or **REST API URL** into your client. Use **Use a saved room key** if you already have the key and want to use it in this browser session. Replacing or revoking the key disconnects clients that use it.
2. In a Streamable HTTP client, call `room_template` for the dimensions and supported elements, `save_room_draft` to send a private revision for review, and `get_room_draft` to check it. The `list_project_files` and `read_project_file` tools provide read-only application source. The equivalent REST endpoints are `GET /api/studio/source` and `GET /api/studio/source/<path>`.
3. The same key authorizes `GET /api/studio` and `POST /api/studio` with `{"action":"save-draft","proposal":{…}}`. Use `Authorization: Bearer …` with each request.
4. Open **PDF art brief and PNG upload** and select **Download the PDF art brief**, or fetch it with `GET /vibe-tribe-room-template.pdf` and the room key. Upload an RGBA PNG up to 512 × 512 pixels and 160 KB with at least one transparent pixel. For REST, send the raw PNG to `POST /api/studio/image` with `Content-Type: image/png` and the same key.

**Setup instructions** includes a Codex CLI command for the current server and a REST example. For Codex CLI, set `VIBE_ROOM_KEY` in the terminal environment.

You can connect from another device over HTTPS. A mobile MCP client needs Streamable HTTP and Bearer token support. A mobile HTTP client can call the REST API using the same room key.

### Review and publish

AI chat, MCP and REST saves, and PNG uploads automatically queue a private revision. Select **Submit for review** after editing manually. The admin gets an in-game notice and can accept the submitted revision or return it with a note under **Admin panel → Room reviews**. The last approved room remains public until a new revision is approved. Showcase project houses start with a curated public interior.

## Outdoor advertising

Choose **Billboards** in the HUD to see seven permanent placements around the coast, including the upper Showcase terrace. Each has a placement code, dimensions, availability, and a link to its position on the district map. Available boards rotate fictional house ads.

A district admin can publish, renew, or end a sponsor campaign from **Billboards**. Pick a placement, enter the approved company name and copy, choose a theme, and set the number of days. Residents see sponsored copy on both sides of the sign. At expiration the board returns to house ads. Arrange sponsorship and payment with the district operator outside the game.
