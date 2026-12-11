# District preview · December 11, 2026

Run `npm run preview:district` and [enter the local world](http://127.0.0.1:8841/). Open **M → Showcase shuttle**, walk to the landing south of Union Square and press **E**. The public lift carries up to eight riders. At the top, follow the path to the [ten project houses](SHOWCASE-ARCHITECTURE.md).

![View down the project promenade](images/showcase-promenade.webp)

## Movement and flight

The public shuttle rises 72 m on one vertical line. The cabin, passenger and camera follow the same timed flight as it eases off the pad and slows for landing. The boarding display shows the destination, free places, altitude and arrival time. Telescoping ramps, sliding doors and ducted fans show what the vehicle is doing. Reduced motion suppresses decorative movement.

Road cars now coast when the accelerator is released, brake before reversing and steer through tighter arcs at parking speeds. The front wheels turn at different angles in a corner; wheel rotation follows distance travelled. The chase camera follows the rendered car. Walking, running and crouching use different stride lengths, and residents vary in pace and arm movement.

![Showcase shuttle and boarding display](images/showcase-shuttle.webp)

## What was exercised locally

| Check | Observed result |
| --- | --- |
| Flight | A guest boarded with **E** in both directions on a real local Worker. The player arrived grounded at 72 m, then at 0 m. The browser reported no uncaught page exceptions during the route. |
| Driving | In Chrome, a guest drove a purchased car using the regular controls. Game snapshots confirmed a turn at 5.20 m/s, a full stop with Space, reverse travel at 1.39 m/s, and dismount with G after stopping again. |
| Ten houses | Each room key read its own template, submitted a validated draft, and read the private revision back while the curator was offline. On reconnect the curator approved each exact revision. All ten public profiles matched, and the revoked keys were rejected. The shipped layouts contain 142 structural and furniture pieces, including 43 new pieces. |
| Live AI design | One generic request reached Google's Gemini service via Room Studio. It returned a valid private revision that the room's MCP key could read. The public room stayed unchanged. |
| Session interruption | In Chrome with the 3D draw loop disabled to isolate networking, the same player and unsent prompt survived eleven refused retries. Reloading the tab restored that identity. Signing in elsewhere revoked the old session and cleared its credential. |
| Preview during a rebuild | The running preview kept serving the same page and JavaScript bundle on all 38 checks during a separate Vite rebuild. Health and a public project profile were available afterward. |

The client and Worker TypeScript checks and production build passed. The 217-case regression suite passed across the main run and a serial rerun: two Worker connection tests failed under parallel load and passed with the complete five-case Worker file run on its own.

## 4K measurements

These samples cover 100 animation frames per mode **on the mainland after returning**, in a 3840 × 2160 Chrome viewport on this Windows machine's Intel UHD integrated GPU. The visit started in Adaptive; the tester then selected Native in Settings and confirmed the saved setting and actual drawing buffer. The HUD used the full display resolution in both cases.

| Mode | 3D drawing buffer in the sample | Average FPS | Median frame | 95th percentile frame |
| --- | --- | ---: | ---: | ---: |
| Adaptive | 960 × 540 | 42.8 | 23.5 ms | 24.9 ms |
| Native | 3840 × 2160 | 14.2 | 71.4 ms | 97.2 ms |

Two separate two-second samples inside the moving cabin measured **35.9 FPS ascending** and **41.8 FPS descending** in Adaptive. The shuttle was still in flight at the end of both samples. The 3D buffers ended at 1581 × 889 and 992 × 558 respectively.

**Adaptive is the recommended setting on this GPU.** It changes the 3D resolution as load changes while leaving menus, type and the shuttle instruments sharp. Native 4K draws all 8.3 million pixels and did not sustain smooth play here. The sample measures one view on a shared machine, rather than a minimum FPS for the whole island or a benchmark of a discrete GPU.
