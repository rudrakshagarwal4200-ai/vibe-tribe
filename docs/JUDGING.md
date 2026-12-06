# Vibe Tribe hackathon walkthrough

Open the [hosted hackathon build](https://vibe-tribe-hackathon.apps.breezedeploy.dev/) in Chrome to explore the district. BreezeDeploy locked event uploads at the deadline on December 6, 2026. For the AI chat, private 3D room preview, and project links described below, [run this checkout locally](../README.md#run-locally).

Choose **Guest** to look around or **Create account** to keep your resident and possessions when you sign in again. Click the resident handbook that appears when you join. Its seven pages teach the controls, quests, money, islands, Room Studio, and the space and sea expeditions.

## Explore and earn

- Walk with **WASD**, turn with the mouse, and use **E** to interact. Press **M** for the map or **K** for Drone View. Drag the drone camera to orbit the mainland, the four surrounding islands, and Brand Showcase Island above them.
- Speak with a mainland quest giver using **E**, then choose **Phone → Quests** to track the contact and reward. Cross Lantern Bridge to Quest Island to meet the contact. Return to the quest giver for Meme Coins. Other town jobs can reward district dollars.
- Open **Market** for district goods and **Bank** for gifts and loans. A resident with a permanent account and an occupied house can apply for a seller pass at City Hall.
- Ride the public shuttle south of Union Square to Brand Showcase Island. Visit the cinema and ring on Tournament Island, Meetup Commons on Quest Island, or the shops at Southwatch Bazaar.

## Admin and expeditions

Sign in with the reviewer account supplied privately. Please use this to get admin privileges and explore everything. **F3** opens the Admin panel.

- **Space.** Walk to Mission Control in Union Square and use **E** on the console. Choose the space trip and follow the launch and boarding prompts. At the controls, **WASD** steers, **Space** rises, and **Ctrl** descends. The seated admin can press **H** to return.
- **Sea.** Choose the sea trip at the console. Once the district comes to rest on the water, close the console and use **E** at the submarine hatch. The seated admin can start the dive, steer with the same controls, and press **H** to surface. After docking, use **Return home** at Mission Control.

## Room Studio

1. Claim a house and open **Configure room** at the entrance ring or the mainframe. Admins can also select a project house under **Room workspace** in Room Studio.
2. In **Build with AI**, enter an OpenAI or Gemini API key and select **Open AI chat**. Describe a room, then ask for a change to the saved design. To inspect the result, select **View draft in house** and walk into the room. The preview is private. Visitors and collisions use the approved design.
3. Add a full HTTPS address under **Edit manually → Project website** to attach a project. Save the draft and select **Submit for review**. The link appears as **Visit project** on the public room profile after approval.
4. In **Connect an agent or upload artwork**, select **Create room key** and copy the MCP address shown in Room Studio. Use the key as a Bearer credential in a Streamable HTTP client. Call `room_template`, `save_room_draft`, and `get_room_draft`. The same key works with `/api/studio` and unlocks the PDF art brief and transparent PNG upload. Revoke the room key when finished.
5. Open **Admin panel → Room reviews** as the reviewer. Approve the submitted revision and open the public room profile to check the approved design and project link. AI chat, MCP, REST and artwork saves go directly into this queue.

For details and the endpoints used by each submission method, see the [Room Studio guide](VIBE-TRIBE.md#connect-an-ai-to-room-studio).
