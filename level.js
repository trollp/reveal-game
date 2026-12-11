// =====================================================================
//  LEVEL MAP - each character is one 32x32 tile. Edit in Notepad, or use the
//  built-in editor (operator menu -> F2; Ctrl+S downloads a new level.js).
//
//   .  empty sky          #  ground            B  brick (breaks when bumped)
//   ?  star block (coin)  S  stone block       -  cloud (jump up through it)
//   o  coin               e  friendly enemy    C  reveal crate (3x2, top-left)
//   W  water              =  wooden dock       1  player 1 start  2  player 2 start
//   q Q  plate + gate: the gate is open while someone stands on a q plate
//   r R  the same, second set
//   v V  gate V unlocks for good when ALL v plates are pressed at the same time
//   H  house wall (inside)  F  floorboards
//   K  hospital wall        L  hospital floor   (level 2's corridor, columns 296 and on)
//
//  PROPS below are the story decorations; "x" is the tile column.
// =====================================================================
window.LEVEL = `
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
......................................Q...........................................................................................V.......................................................................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
......................................Q..................................................ooo............................ooo.......V.......................................................................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
......................................Q...................................................r..............................v........V.......................................................................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
............................oo........Q.................................................SSSS............................SSS.......V.......................................................................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
............BB?BB.....................Q.....................B?B?B.............---.......SSSS........?.....?B?.....................V.....................................................oo................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
............................SS........Q.................................................SSSSS.....................................V.......................................................................................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
............oooo...........SSS........Qooo........................ooo...................R...................................oo....V...........................................ooo...#############.....................ooo.....ooo.........SSHHH......................HHHHHHHH......................HHHHHKK......................KK
....1...2.........e.......SSSS....q...Q...q...............e...........e.................R........e............................v...V................................................##############.........................................SSHHH......................HHHHHHHH......................HHHHHKK......................KK
######################..########################################################..##########################################################=======WWWWWWWWWWWWWWWWW====####################################################################HHFFFFFFFFFFFFFFFFFFFFFFFFHHHHHHFFFFFFFFFFFFFFFFFFFFFFFFHHHHKKLLLLLLLLLLLLLLLLLLLLLLKK
######################..########################################################..##########################################################WWWWWWWWWWWWWWWWWWWWWWWWWWWW####################################################################HHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK
######################..########################################################..##########################################################WWWWWWWWWWWWWWWWWWWWWWWWWWWW####################################################################HHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHKKKKKKKKKKKKKKKKKKKKKKKKKK`;

window.PROPS = [
  {"type": "flag", "x": 3, "country": "HU"},
  {"type": "flag", "x": 10, "country": "UA"},
  {"type": "skyline", "x": 62},
  {"type": "sign", "x": 45, "text": "STOCKHOLM", "style": "wood"},
  {"type": "caption", "x": 44, "text": "Your paths crossed in Stockholm."},
  {"type": "lake", "x": 46, "x1": 106},
  {"type": "sign", "x": 50, "text": "Sjöviksbacken", "style": "street"},
  {"type": "caption", "x": 50, "text": "Your first home together:", "sub": "Sjöviksbacken, Liljeholmen"},
  {"type": "apartment", "x": 53},
  {"type": "university", "x": 65},
  {"type": "pickup", "x": 67, "item": "cap", "who": 0, "pop": "Dr. Botond!"},
  {"type": "office", "x": 72},
  {"type": "stage", "x": 93},
  {"type": "pickup", "x": 95, "item": "badge", "who": 1, "pop": "New job, Nika!"},
  {"type": "pub", "x": 131},
  {"type": "sign", "x": 114, "text": "HARBOUR", "style": "wood"},
  {"type": "caption", "x": 114, "text": "Botond, you got a sailboat:", "sub": "Courage"},
  {"type": "npc", "x": 133, "sprite": "assets/npc_balint.png"},
  {"type": "npc", "x": 136, "sprite": "assets/npc_peti.png"},
  {"type": "boat", "x": 147, "at": "harbour"},
  {"type": "caption", "x": 139, "text": "All aboard!", "sub": "Both of you, walk to the end of the dock"},
  {"type": "board", "x": 143},
  {"type": "boat", "x": 158, "at": "jetty"},
  {"type": "arrive", "x": 165},
  {"type": "forest", "x": 168, "x1": 236},
  {"type": "caption", "x": 168, "text": "Rönninge.", "sub": "Home sweet home"},
  {"type": "sign", "x": 172, "text": "RÖNNINGE", "style": "wood"},
  {"type": "sign", "x": 182, "text": "Barrstigen", "style": "street"},
  {"type": "mailbox", "x": 185},
  {"type": "house", "x": 188},
  {"type": "door", "x": 190},
  {"type": "nursery", "x": 238},
  {"type": "living", "x": 268},
  {"type": "car", "x": 203},
  {"type": "corridor", "x": 296},
  {"type": "tree", "x": 213},
  {"type": "tree", "x": 219},
  {"type": "tree", "x": 227},
];
