THE BIG REVEAL – 2-player co-op platformer (placeholder version)
=================================================================

HOW TO RUN (Windows)
  1. Unzip the folder anywhere.
  2. Double-click index.html (opens in Chrome or Edge; Chrome recommended).
  3. Press F for fullscreen.
  No internet needed.

BEFORE GUESTS ARRIVE
  - On the title screen HOLD O for 2 seconds -> operator menu.
    (A quick tap does nothing, so guests can't open it by accident.)
  - Press 1 (A = pink) or 2 (B = blue). Press P to preview the colours.
    The choice is saved in this browser, so it survives a reload or a
    crash. Press C in the operator menu to clear it after the party.
  - Press a button on controller 1, then controller 2 – check they show as
    Player 1 / Player 2 and the live input test reacts.
  - Press Esc. The title screen now shows "PRESS JUMP TO START" and nothing
    reveals which option was chosen.
  - TESTING THE HOSPITAL PART without playing the rest: in the operator menu
    (after choosing 1 or 2) press
        G = start in the garden right after the nursery (the pop-up, the car)
        D = start the drive to the hospital
        H = start in the hospital corridor with the crate
    Each starts a fresh game; Esc goes back to the title as usual.
  - Until a choice is made the game cannot start and the crate cannot open.

CONTROLS
  Player 1: A / D move, W or Space jump
  Player 2: Left / Right move, Up or Enter jump
  Controllers: stick or d-pad to move, any face button to jump
  Esc = back to title (resets the level, keeps the reveal choice)

THE GAME – Botond & Nika's story, about 4–6 minutes
  Teamwork puzzles: the two players can never be more than a screen apart,
  and three obstacles need both of them:
    - Coloured plates open the gate of the same colour while someone
      stands on them (one holds it open, the other walks through).
    - Walls and ledges too high for one jump: climb onto your partner's
      head and jump from there (it gives an extra boost).
    - The purple harbour gate unlocks for good only when BOTH purple
      plates are pressed at the same time.
  1. Two homes: Botond starts at the Hungarian flag, Nika at the Ukrainian.
     The path leads to Stockholm (orange gate).
  2. Sjöviksbacken, Liljeholmen: their first home by the lake. Then the
     university (only Botond can take the PhD cap, and he wears it from then
     on), the office, and an open-air concert where only Nika can take the
     backstage pass: her new job. A high wall with a tunnel: one climbs up to the green plate,
     the other walks through.
  3. The harbour: Bálint and Peti wait outside the pub next to Courage;
     the third pint on the table is Botond's. The purple gate,
     then BOTH walk to the end of the dock and they set sail.
  4. Sailing to Ekholmen (top-down, real wind):
       Botond  A / D        steer
       Nika    ← / →        trim the sail – keep the marker in the GREEN
     The wind turns as you sail through the archipelago (one stretch is
     a headwind: tack!), its strength changes, and gusts show as darker
     patches on the water. Strong wind and a tight sail make the boat heel;
     heeling too far slows it down, so ease the sail out in gusts. The sail flaps if it is let out too far,
     stalls if pulled in too tight, and swings across when the wind passes
     behind the boat. Pointing straight into the wind stops the boat.
     Follow the yellow arrow through the red/green buoys. Bumping an
     island only slows the boat. At Ekholmen (with its little sauna) they
     anchor, night falls and the stars come out before the story moves on.
     After 2.5 minutes the sea starts helping, so nobody can get stuck.
  5. Rönninge, Barrstigen 5. At the house you go inside to get the nursery
     ready: first tear off the old wallpaper, then paint the walls (sage
     green, it gives nothing away). Walking and jumping in front of the
     wall does the work; the top of the wall needs one of you standing on
     the other's head. Then out into the back garden: "It's time, let's
     drive to the hospital!" Both walk to the car.
  6. The drive to Södertälje sjukhus (top-down, like a taxi game), along the
     real route: Sannadalsvägen, Sandbäcksvägen, Dånviksvägen, Stationsvägen,
     Salemsvägen, the on-ramp to E4/E20, the exit to Södertälje, Erik
     Dahlbergs väg and Rosenborgsgatan (the motorway is shortened). The GPS
     banner at the top shows the next turn and the blue line the way.
       Botond  R2 gas, L2 brake (hold it when stopped to reverse),
               left stick or d-pad steers
               keyboard: W gas, S brake / reverse, A / D steer
       Nika    cramps of 5-6 seconds come more and more often, and the
               view closes in around the car. Hammer the button that pops
               up (✕ ○ □ △) to fight the darkness back: press fast enough
               and only the edges stay dark; too slow and the view shrinks.
               A wrong button makes it worse. The ring round the button
               shows how long the cramp still lasts.
               keyboard: ↓ = ✕   → = ○   ← = □   ↑ = △
     Coins on the road +1; driving through a red light −2 (the lights may
     turn red as you come). The timer starts at 1:30, blinks orange under a
     minute and red under 45 seconds; a good drive takes about a minute.
     If the time runs out, the car starts steering along the route by itself
     and the cramps stop, so nobody gets stuck.
     At the hospital, park in one of the green bays near the main entrance:
     straight in, and stand still for a moment.
  7. The maternity corridor at the hospital, where the crate waits.
     BOTH players jump into it: 3-2-1, the reveal, and a hug.
  - Nobody can die. Enemies just bounce you. Falling = instant respawn.

FILES YOU CAN EDIT (Notepad is fine)
  config.js   – reveal texts, colours, music, crate rule; optionally
                drive: { carColor: "#f4f4f1", crampText: "Cramp!" }
  level.js    – the level map (or press F2 in the operator menu for the
                editor; Ctrl+S in the editor downloads a new level.js)
  assets/player1.png, assets/player2.png – the characters
  assets/player1_hug.png, player2_hug.png – one frame each, the final hug

FOR DEVELOPERS (needs Node.js; not needed to play)
  node tools/make-sprites.js   redraws the characters in assets/ (colours
                               and looks are at the top of the file)
  node tools/test-game.js      plays the whole game through headlessly
                               (including an autopilot drive to the hospital)

REPLACING THE CHARACTERS
  See sprite-templates/. Each character is ONE png: 6 frames side by side,
  each frame 32x48 px (or 64x96, 128x192 – any size with the same 2:3 shape),
  transparent background, facing right:
     1 idle | 2 run A | 3 run B | 4 run C | 5 jump | 6 celebrate
  Optional: player1_A.png / player1_B.png (same layout) = how the character
  looks after the pink / blue reveal. Without them the game tints the
  characters automatically.

CONTROLLERS FOR THE DRIVE (Windows, Chrome or Edge)
  A DualShock 4 or DualSense over Bluetooth shows up as a "standard" gamepad:
  R2 / L2 are read as analogue triggers, ✕ ○ □ △ as buttons 0 1 2 3. In the
  operator menu the live input test shows gas / brake / steer for player 1
  and the face buttons for player 2 – check them before the party. If a pad
  shows "(non-standard!)", the buttons may be numbered differently.
