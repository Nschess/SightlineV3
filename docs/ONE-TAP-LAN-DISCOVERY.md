# Sightline private LAN playtest

## Windows

Double-click **PLAY-SIGHTLINE.bat**. The launcher uses the installed Node.js runtime and opens Sightline in the default browser. Leave the launcher window open while playing.

Open **LAN**, give the lobby a name, and choose **Create Lobby**. The host can open **Edit Match Settings** to change the name, arena, mode, bot difficulty and player limit. **Save Settings** applies the whole draft. **Back** keeps the connection open and asks before discarding edits. **Reset Defaults** changes the draft until you save. An accepted gameplay settings change clears guest readiness. On other devices, open **LAN**, find the room under **Available Lobbies**, and choose **Join**. Guests mark **Ready**. The host chooses **Start Match**.

Hosts can **End Match** to return everyone to the waiting room or confirm **Close Lobby** to shut down the room. Guests choose **Leave Lobby**. An interrupted connection can rejoin from the same browser. A second tab in the same browser shows that the room is already open. A host that disappears briefly can reopen the room within the reconnect window. A longer disconnect closes the room and removes it from later discovery results.

## Android

In the matching private debug app, tap **LAN** and choose **Join** next to a compatible lobby. The Android build must match the host's game page. The default debug build joins lobbies. **Create Lobby** requires the repository's separately verified ARM64 native host runtime and an `enableLanHost` build. The existing phone-host limit stays at two players.

## Network

Use the same trusted Wi-Fi or hotspot. If Windows asks, allow Node.js on **Private networks**. Leave public-network access and router port forwarding disabled. If no room appears, confirm the host is in its waiting room, refresh, and check for guest Wi-Fi or client isolation. Advanced connection is available for networks that pass direct connections but suppress broadcasts.

The Windows launcher is loopback-only. It starts the existing authoritative Node host on an OS-assigned TCP port, and the normal match uses the existing WebSocket protocol. The Android host uses its existing bound private IPv4 address and reserved game port. Discovery uses a short directed UDP broadcast on port 49192, because the browser has no raw UDP access. The Windows launcher and Android native code send the probes. The listener answers same-subnet private sources only. Clients verify the reply against the host's HTTP status and the matching game fingerprint. Foreground lists refresh at about eight-second intervals, with no scans during a match. The debug transport requires no internet service. The test-only TLS checks generate temporary certificates and keys with OpenSSL. They leave no key in the candidate. Secure release configuration remains separate.

## Manual acceptance

1. Host on Windows and join from an Android device on the same Wi-Fi. Start Tactical and Co-op matches and confirm both devices reach the same map.
2. Verify independent rooms from two hosts, player count and match status, readiness, host-only start, reconnect and stale-room removal after shutdown.
3. Repeat without internet access while retaining Wi-Fi. Repeat with incompatible builds and with Wi-Fi briefly interrupted.
4. Repeat Android-to-Windows and Android-to-Android with an eligible native phone-host build. On Galaxy A17, observe lobby battery usage, horde frame times and touch responsiveness.

Same-machine socket tests and Android build checks do not represent physical Wi-Fi or Galaxy A17 acceptance.
