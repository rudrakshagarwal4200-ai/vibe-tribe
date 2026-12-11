# Vibe Tribe hackathon walkthrough

[Start Vibe Tribe locally](../README.md#run-locally), then open the address printed by Wrangler in Chrome (usually [localhost:8787](http://localhost:8787)). For the separate district preview, run `npm run preview:district` and open [localhost:8841](http://127.0.0.1:8841/). Leave the selected preview’s terminal running while you play.

Choose **Guest** to look around or **Create account** to keep your resident and possessions when you sign in again. Click the resident handbook that appears when you join. Its seven pages teach the controls, quests, money, islands, Room Studio, and the space and sea expeditions.

## Explore and earn

- Walk with **WASD**, turn with the mouse, and use **E** to interact. Press **M** for the map or **K** for Drone View. Drag the drone camera to orbit the mainland, the four surrounding islands, and Brand Showcase Island above them.
- Speak with a mainland quest giver using **E**, then choose **Phone → Quests** to track the contact and reward. Cross Lantern Bridge to Quest Island to meet the contact. Return to the quest giver for Meme Coins. Other town jobs can reward district dollars.
- Open **Market** for district goods and **Bank** for gifts and loans. A resident with a permanent account and an occupied house can apply for a seller pass at City Hall.
- Ride the public shuttle south of Union Square to Brand Showcase Island. Visit the cinema and ring on Tournament Island, Meetup Commons on Quest Island, or the shops at Southwatch Bazaar.

## Admin and expeditions

Expeditions and room approvals require a district admin. For a world you run, [set up a local owner account](../README.md#local-owner-account). If an operator supplied a reviewer account, sign in on that account’s world. The [pavilion guide](SHOWCASE-ARCHITECTURE.md#how-to-design-one-of-these-rooms-with-an-ai) also explains how to configure a curator for the separate district preview. Press **F3** to open the Admin panel.

- **Space.** Walk to Mission Control in Union Square and use **E** on the console. Choose the space trip and follow the launch and boarding prompts. At the controls, **WASD** steers, **Space** rises, and **Ctrl** descends. The seated admin can press **H** to return.
- **Sea.** Choose the sea trip at the console. Once the district comes to rest on the water, close the console and use **E** at the submarine hatch. The seated admin can start the dive, steer with the same controls, and press **H** to surface. After docking, use **Return home** at Mission Control.

## Room Studio

1. Claim a house and open **Configure room** at the entrance ring or the mainframe. Admins can also select a project house under **Room workspace** in Room Studio.
2. Under **AI chat**, enter an OpenAI or Gemini API key and select **Open AI chat**. Describe a room, then ask for a change to the saved design. Choose **View draft in house** for a private tour. Drag to look around, use **Next view** to inspect each piece, and choose **Back to Room Studio** to edit again. You can also enter your home from the street to see your saved furniture. Visitors and collisions use the approved design.
3. Under **Decorate your room**, choose a floor-plan position and a piece of furniture. Add a full HTTPS address under **Room profile & project → Project website** to attach a project. Select **Save furniture to my house**, then **Submit for review**. The furniture and **Visit project** link become public after approval.
4. In **API & MCP**, select **Create room key** and copy the key and the address you need. For MCP, choose Streamable HTTP and use the key as the Bearer token. Call `room_template`, `save_room_draft`, and `get_room_draft`. The same key works with the REST API and unlocks **PDF art brief and PNG upload**. Revoke the room key when finished.
5. Open **Admin panel → Room reviews** as the reviewer. Approve the submitted revision and open the public room profile to check the approved design and project link. AI chat, MCP, REST and artwork saves go directly into this queue.

For details and the endpoints used by each submission method, see the [Room Studio guide](VIBE-TRIBE.md#connect-an-ai-to-room-studio).
