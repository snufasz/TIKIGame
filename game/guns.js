/*
 * guns.js — guns, bullets and how they look.
 *
 *   Guns.DEFS              data for each gun: rate, damage, spread, recoil, pierce, reload times, look
 *   new Guns.Bullets(o)    fast projectiles with travel time. Every step a bullet sweeps a segment and tests it
 *                          against walls (a grid walk, so it can't skip a tile) and zombies (spatial query, then
 *                          segment against circle, nearest first), so nothing is ever jumped over. Bullets pierce
 *                          bodies, punch through thin walls and glance off walls they graze, if the gun allows it.
 *   new Guns.Casings(o)    spent cases: thrown out of the port, bounce, roll and stay on the floor a while
 *   Guns.sheet(def)        the gun turned to 64 angles (RotSprite on the pixels), slide forward and back, and
 *                          upside down for aiming left so the grip stays under the slide
 *   Guns.point(def, p, a)  where a point of the gun (muzzle, port, ...) is when held at angle a
 *   Guns.drawTracer / drawFlash / drawCrosshair    crisp pixel effects for the top canvas
 *
 * Coordinates are world pixels on the ground; bullets fly at a height z above it (drawn at y - z).
 * Angles: 0 = right, growing clockwise (y is down).
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- guns
  // pixel art, pointing right, made by sprites/gunart.py (the same art makes the inventory icons): rows of letters
  // (pal gives the colours), and back = the same gun with its action open (slide back, bolt back, pump back).
  // grip = where the hand holds it, muzzle, port (cases come out), magwell (where it is loaded), support = other hand
  const ART = {
    "g17": {"rows":["....k.......k..","...ooooooooooo.","..oAAAAAAAAAAAo","..oCCCCCppCCCCo","..oEEEEEEEEEEo.","...oGGGooHooo..","...oGGHo.o.....","..oEGGo........","..oHHHo........","..oIIIo........","...ooo........."],"back":["..k.......k....",".ooooooooooo...","oAAAAAAAAAAAoo.","oCCCCCCppCCCIIo",".ooEEEEEEEEEEo.","...oGGGooHooo..","...oGGHo.o.....","..oEGGo........","..oHHHo........","..oIIIo........","...ooo........."],"mid":["..k.......k....",".ooooooooooo...","oAAAAAAAAAAAoo.","oCCCCCCppCCCIIo",".ooEEEEEEEEEEo.","...oGGGooHooo..","...oGGHo.o.....","..oEGGo........","..oHHHo........","..oIIIo........","...ooo........."],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#30343a","E":"#4d5057","G":"#33363c","H":"#25272c","I":"#45484e"},"grip":[5,6.5],"muzzle":[14,3],"port":[8.5,2.5],"magwell":[4.5,10],"support":[1.5,1.2]},
    "beretta": {"rows":["....k...........","...oooooooooook.","..oAAAAAACCCCCo.","..oEEEEEEAAAAAAo","..oGGGGGGEEGGGo.","...oHHHooGGooo..","...oIIJo.oo.....","..oHIIo.........","..oJJJo.........","..oCCCo.........","...ooo.........."],"back":["..k.............",".oooooooooooko..","oAAAAAACCCCCCCo.","oGGEEEEAAAAAAMo.",".ooGGGGGGEEGGAo.","...oHHHooGGooo..","...oIIJo.oo.....","..oHIIo.........","..oJJJo.........","..oCCCo.........","...ooo.........."],"mid":["..k.............",".oooooooooooko..","oAAAAAACCCCCCCo.","oGGEEEEAAAAAAMo.",".ooGGGGGGEEGGAo.","...oHHHooGGooo..","...oIIJo.oo.....","..oHIIo.........","..oJJJo.........","..oCCCo.........","...ooo.........."],"pal":{"k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#7a808a","E":"#33363c","G":"#25272c","H":"#45484e","I":"#2e3136","J":"#202226","M":"#30343a"},"grip":[5,6.5],"muzzle":[15,3],"port":[8,2.5],"magwell":[4.5,10],"support":[1.5,1.2]},
    "colt": {"rows":["...o.k........k.","..oAooooooooooo.","..oCAAAAAAAAAAAo","..oCCCCCCpCCCCEo",".oAEEEEEEAEEEEo.","..ooGGGooEoooo..","...oHHIo.o......","..oGHHo.........","..oIIIo.........","..oAAAo.........","...ooo.........."],"back":["...k........k...",".ooAooooooooo...","oAACAAAAAAAAAoo.","oECCCCCpCCCCCJJo",".oEEEEEAECEEEAo.","..ooGGGooEoooo..","...oHHIo.o......","..oGHHo.........","..oIIIo.........","..oAAAo.........","...ooo.........."],"mid":["...k........k...",".ooAooooooooo...","oAACAAAAAAAAAoo.","oECCCCCpCCCCCJJo",".oEEEEEAECEEEAo.","..ooGGGooEoooo..","...oHHIo.o......","..oGHHo.........","..oIIIo.........","..oAAAo.........","...ooo.........."],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#72756c","C":"#53564f","E":"#3a3c37","G":"#a86c3a","H":"#7f4f2b","I":"#5c3820","J":"#7a808a"},"grip":[5,6.5],"muzzle":[15,3],"port":[9.5,2.5],"magwell":[4.5,10],"support":[1.5,1.2]},
    "magnum": {"rows":["...................","..o.k............k.",".oAooooooooooooooo.",".oCAAAAAAAAAAAAAAAo",".oCCCCECECCCCEEEEEo",".oEEECpCpEEEEooooo.",".oGGGCAEAoooo......",".oHHIEooo..........","oGHHoo.............","oHHHo..............","oIIIo..............",".ooo..............."],"back":[".o.................","oAo.k............k.",".oAooooooooooooooo.",".oCAAAAAAAAAAAAAAAo",".oCCCCECECCCCEEEEEo",".oEEECpCpEEEEooooo.",".oGGGCAEAoooo......",".oHHIEooo..........","oGHHoo.............","oHHHo..............","oIIIo..............",".ooo..............."],"mid":[".o.................","oAo.k............k.",".oAooooooooooooooo.",".oCAAAAAAAAAAAAAAAo",".oCCCCECECCCCEEEEEo",".oEEECpCpEEEEooooo.",".oGGGCAEAoooo......",".oHHIEooo..........","oGHHoo.............","oHHHo..............","oIIIo..............",".ooo..............."],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#4c5159","E":"#30343a","G":"#a86c3a","H":"#7f4f2b","I":"#5c3820"},"grip":[3,8],"muzzle":[18,4],"port":[8.5,4.5],"magwell":[7,6.5],"support":[1,1.5]},
    "deagle": {"rows":[".....k.............k.","....ooooo..ooooooooo.","...oAAAAAooAAAAAAAAAo","...oCECECAACGGGGGGGCo","...oCHCHCCCCEEEEEEEGo","..oAGAGAGGGCAAAAAooo.","...ooIIIIooCooooo....","....oEJJMAAGo........","...oIIJJoooo.........","...oJJJMo............","..oIJJJo.............","..oMMMMo.............","..oAAAAo.............","...oooo.............."],"back":["..k................k.",".ooooo.....ooooooooo.","oAAAAAoooooAAAAAAAAAo","oCECECAAEEECGGGGGGGCo","oGHCHCCCopoCEEEEEEEGo",".ooGAGGGAAACAAAAAooo.","...ooIIIIooCooooo....","....oEJJMAAGo........","...oIIJJoooo.........","...oJJJMo............","..oIJJJo.............","..oMMMMo.............","..oAAAAo.............","...oooo.............."],"mid":["..k................k.",".ooooo.....ooooooooo.","oAAAAAoooooAAAAAAAAAo","oCECECAAEEECGGGGGGGCo","oGHCHCCCopoCEEEEEEEGo",".ooGAGGGAAACAAAAAooo.","...ooIIIIooCooooo....","....oEJJMAAGo........","...oIIJJoooo.........","...oJJJMo............","..oIJJJo.............","..oMMMMo.............","..oAAAAo.............","...oooo.............."],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#e3e6ea","C":"#adb3bb","E":"#7a808a","G":"#7f858e","H":"#30343a","I":"#45484e","J":"#2e3136","M":"#202226"},"grip":[6.5,7.5],"muzzle":[20,3.5],"port":[10.5,2.5],"magwell":[5,13],"support":[1.5,1.4]},
    "mp5": {"rows":[".o....o............o...","oAooooAooooooooooooAo..","oCEEEACAAAppAAAAAxAGoo.","oCoooGCCCGAAGGGHHHHHEEo","oGo..oCCGooHHooIIIIIoo.",".o...oCCo.oIJo.ooooo...",".....oCGo..oJHo........","....oACo...oIJo........","....oGGo....oJHo.......",".....oo.....oIIo.......",".............oo........"],"back":[".o....o............o...","oAooooAooooooooooooAo..","oCEEEACAAAEEAAAxAAAGoo.","oCoooGCCCGAAGGGHHHHHEEo","oGo..oCCGooHHooIIIIIoo.",".o...oCCo.oIJo.ooooo...",".....oCGo..oJHo........","....oACo...oIJo........","....oGGo....oJHo.......",".....oo.....oIIo.......",".............oo........"],"mid":[".o....o............o...","oAooooAooooooooooooAo..","oCEEEACAAAEEAAAxAAAGoo.","oCoooGCCCGAAGGGHHHHHEEo","oGo..oCCGooHHooIIIIIoo.",".o...oCCo.oIJo.ooooo...",".....oCGo..oJHo........","....oACo...oIJo........","....oGGo....oJHo.......",".....oo.....oIIo.......",".............oo........"],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#7a808a","G":"#25272c","H":"#45484e","I":"#202226","J":"#2e3136"},"grip":[6.5,6.5],"muzzle":[22,3.5],"port":[11,2.5],"magwell":[14,10],"support":[10,-2.5]},
    "uzi": {"rows":["...o....o.....o....","..oAooooCoooooAo...",".oAEAAAAAAAAAAEooo.",".oEEEEEEEEEEEEECCCo",".oGGGGGGGGEGGGGooo.","oCCCCCCHHHGHHHHo...","oIoooooJJJooooo....",".o....oMMMo........","......oNNo.........","......oUUo.........","......oVVo.........",".......oo.........."],"back":["...o..o.......o....","..oAooCoooooooAo...",".oAEAAAAAAAAAAEooo.",".oEEEppEEEEEEEECCCo",".oGGGAAGGGEGGGGooo.","oCCCCCCHHHGHHHHo...","oIoooooJJJooooo....",".o....oMMMo........","......oNNo.........","......oUUo.........","......oVVo.........",".......oo.........."],"mid":["...o..o.......o....","..oAooCoooooooAo...",".oAEAAAAAAAAAAEooo.",".oEEEppEEEEEEEECCCo",".oGGGAAGGGEGGGGooo.","oCCCCCCHHHGHHHHo...","oIoooooJJJooooo....",".o....oMMMo........","......oNNo.........","......oUUo.........","......oVVo.........",".......oo.........."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#72756c","C":"#7a808a","E":"#53564f","G":"#3a3c37","H":"#4d5057","I":"#30343a","J":"#33363c","M":"#25272c","N":"#45484e","U":"#2e3136","V":"#202226"},"grip":[8.5,6.5],"muzzle":[18,3.5],"port":[6,3],"magwell":[8,11],"support":[4.5,-1]},
    "vector": {"rows":[".o..okoooooooooook....","oAooAAAAAAAAAAAAAAooo.","oCEECCCCCCCCCCCxCCEEEo","oGooGGGCCCGCCCCACGooo.",".o..oooCCGoCCCGCGo....","......oCGooCCCpCpo....",".....oACo.oGGGAGAo....",".....oGGo..oHHooo.....","......oo...oIIo.......","...........oIIo.......","...........oIIo.......","...........oJJo.......","............oo........"],"back":[".o..okoooooooooook....","oAooAAAAAAAAAAAAAAooo.","oCEECCCCCCCCCxCCCCEEEo","oGooGGGCCCGCCACCCGooo.",".o..oooCCGoCCCGCGo....","......oCGooCCCpCpo....",".....oACo.oGGGAGAo....",".....oGGo..oHHooo.....","......oo...oIIo.......","...........oIIo.......","...........oIIo.......","...........oJJo.......","............oo........"],"mid":[".o..okoooooooooook....","oAooAAAAAAAAAAAAAAooo.","oCEECCCCCCCCCxCCCCEEEo","oGooGGGCCCGCCACCCGooo.",".o..oooCCGoCCCGCGo....","......oCGooCCCpCpo....",".....oACo.oGGGAGAo....",".....oGGo..oHHooo.....","......oo...oIIo.......","...........oIIo.......","...........oIIo.......","...........oJJo.......","............oo........"],"pal":{"p":"#0b0c0e","x":"#d7dbe0","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#7a808a","G":"#25272c","H":"#45484e","I":"#2e3136","J":"#202226"},"grip":[7.5,6],"muzzle":[21,2.5],"port":[11,2.5],"magwell":[13,12],"support":[7.5,-1.5]},
    "thompson": {"rows":["........o...o................",".......oAoooCooooooooo....oo.",".ooooooAEAAAAAAACpCpCpooooCCo","oGGGGGGEEEEEEEEEHCHCHCCCCCHHo","oIIIIJJMMEMMMMMMooGGoooooooo.","oIIIIooGGMooNNoo.oIIo........","oJJJJooIJooNUUNo.oJJo........",".oooooGJooNUUVUNo.oo.........","......oo.oUUUCUUo............",".........oVUUNUVo............","..........oVUUVo.............","...........oVVo..............","............oo..............."],"back":["........o.o..................",".......oAoCooooooooooo....oo.",".ooooooAEAAAAAAACpCpCpooooCCo","oGGGGGGEEEEEEEEEHCHCHCCCCCHHo","oIIIIJJMMEMMMMMMooGGoooooooo.","oIIIIooGGMooNNoo.oIIo........","oJJJJooIJooNUUNo.oJJo........",".oooooGJooNUUVUNo.oo.........","......oo.oUUUCUUo............",".........oVUUNUVo............","..........oVUUVo.............","...........oVVo..............","............oo..............."],"mid":["........o.o..................",".......oAoCooooooooooo....oo.",".ooooooAEAAAAAAACpCpCpooooCCo","oGGGGGGEEEEEEEEEHCHCHCCCCCHHo","oIIIIJJMMEMMMMMMooGGoooooooo.","oIIIIooGGMooNNoo.oIIo........","oJJJJooIJooNUUNo.oJJo........",".oooooGJooNUUVUNo.oo.........","......oo.oUUUCUUo............",".........oVUUNUVo............","..........oVUUVo.............","...........oVVo..............","............oo..............."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#72756c","C":"#7a808a","E":"#53564f","G":"#bd8a4e","H":"#30343a","I":"#946336","J":"#6b4526","M":"#3a3c37","N":"#45484e","U":"#2e3136","V":"#202226"},"grip":[7.5,6.5],"muzzle":[28,3],"port":[11,2.5],"magwell":[13,11.5],"support":[11,-1]},
    "mac10": {"rows":[".......o........","..oooooAoooo....",".oCCCCCCCCCCooo.","oAEEEEEEEEEEAAAo",".oGGEEEGEGGGooo.","..ooEEEoGooo....","...oEEEoo.......","...oEEEo........","...oEEEo........","...oEEEo........","...oGGGo........","....ooo........."],"back":["....o...........","..ooAooooooo....",".oCCCCCCCCCCooo.","oAEEEEEEpEEEAAAo",".oGGEEEGCGGGooo.","..ooEEEoGooo....","...oEEEoo.......","...oEEEo........","...oEEEo........","...oEEEo........","...oGGGo........","....ooo........."],"mid":["....o...........","..ooAooooooo....",".oCCCCCCCCCCooo.","oAEEEEEEpEEEAAAo",".oGGEEEGCGGGooo.","..ooEEEoGooo....","...oEEEoo.......","...oEEEo........","...oEEEo........","...oEEEo........","...oGGGo........","....ooo........."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#45484e","E":"#2e3136","G":"#202226"},"grip":[5.5,6.5],"muzzle":[15,3.5],"port":[8,3],"magwell":[5.5,11],"support":[5.5,-1.5]},
    "doublebarrel": {"rows":[".....ooooooooooooooooooooooooooooox.",".ooooAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oAAAAEEEEEEGHxHHIIIIIIIIIIIIIIIIIIIo","oEEEEEEGGGGoICIIAAAAAAAoooooooooooo.","oGGGGGGoooo.oIooooooooo.............",".oooooo......o......................"],"back":[".....ooooooooooooooooooooooooooooox.",".ooooAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oAAAAEEEEEEGHxHHIIIIIIIIIIIIIIIIIIIo","oEEEEEEGGGGoICIIAAAAAAAoooooooooooo.","oGGGGGGoooo.oIooooooooo.............",".oooooo......o......................"],"mid":[".....ooooooooooooooooooooooooooooox.",".ooooAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oAAAAEEEEEEGHxHHIIIIIIIIIIIIIIIIIIIo","oEEEEEEGGGGoICIIAAAAAAAoooooooooooo.","oGGGGGGoooo.oIooooooooo.............",".oooooo......o......................"],"pal":{"x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#a86c3a","C":"#7a808a","E":"#7f4f2b","G":"#5c3820","H":"#4c5159","I":"#30343a"},"grip":[10,3.5],"muzzle":[35,2],"port":[16,2],"magwell":[16,2.5],"support":[9,0]},
    "mossberg": {"rows":["..............o...................",".oooooooooooooxooooooooooooooooox.","oAAAAAAAAAACCCCCCEEEEEEEEEEEEEEEEo","oGGGGGGGHHHIIppIICCCAAAAAAACCCCoo.","oGGGGHHHoooJJCCJJoooHHHHHHHoooo...","oHHHHooo...ooJooo...ooooooo.......",".oooo........o...................."],"back":["..............o...................",".oooooooooooooxooooooooooooooooox.","oAAAAAAAAAACCCCCCEEEEEEEEEEEEEEEEo","oGGGGGGGHHHIIppIIAAAAAAACCCCCCCoo.","oGGGGHHHoooJJCCJJHHHHHHHooooooo...","oHHHHooo...ooJoooooooooo..........",".oooo........o...................."],"mid":["..............o...................",".oooooooooooooxooooooooooooooooox.","oAAAAAAAAAACCCCCCEEEEEEEEEEEEEEEEo","oGGGGGGGHHHIIppIICAAAAAAACCCCCCoo.","oGGGGHHHoooJJCCJJoHHHHHHHoooooo...","oHHHHooo...ooJooo.ooooooo.........",".oooo........o...................."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#45484e","E":"#7a808a","G":"#33363c","H":"#25272c","I":"#2e3136","J":"#202226"},"grip":[9.5,4.5],"muzzle":[33,2.5],"port":[14,3],"magwell":[15,5.5],"support":[14,-0.5]},
    "benelli": {"rows":["................o...............o..",".ooooooooo.oooooAoooooooooooooooAo.","oCCCCCCCCCoAAAAAEAGGGGGGGGGGGGGGGGo","oHHHHHIIIHoEEEppEEAACCCCCCCCAAAooo.","oHHHIIoooHCJJEAAJJooIIIIIIIIooo....","oIIIoo..oHHooJoooo..oooooooo.......",".ooo....oIIo.o.....................",".........oo........................"],"back":["................o...............o..",".ooooooooo.oooooAoooooooooooooooAo.","oCCCCCCCCCoAAAAAEAGGGGGGGGGGGGGGGGo","oHHHHHIIIHoEEEppECCCCCCCCAAAAAAooo.","oHHHIIoooHCJJEAAJIIIIIIIIoooooo....","oIIIoo..oHHooJooooooooooo..........",".ooo....oIIo.o.....................",".........oo........................"],"mid":["................o...............o..",".ooooooooo.oooooAoooooooooooooooAo.","oCCCCCCCCCoAAAAAEAGGGGGGGGGGGGGGGGo","oHHHHHIIIHoEEEppEECCCCCCCCAAAAAooo.","oHHHIIoooHCJJEAAJJIIIIIIIIooooo....","oIIIoo..oHHooJoooooooooooo.........",".ooo....oIIo.o.....................",".........oo........................"],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#4d5057","E":"#2e3136","G":"#7a808a","H":"#33363c","I":"#25272c","J":"#202226"},"grip":[10,5.5],"muzzle":[34,2.5],"port":[14.5,3],"magwell":[16,5.5],"support":[14,-1.5]},
    "remington": {"rows":[".oooooooooooooooooooooooooooooooox.","oAAAAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oEEEEEEEGGGHHppHHIIIAAAAAAAAIIIooo.","oEEEEGGGoooJJCCJJoooGGGGGGGGooo....","oGGGGooo...ooIooo...oooooooo.......",".oooo........o....................."],"back":[".oooooooooooooooooooooooooooooooox.","oAAAAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oEEEEEEEGGGHHppHHAAAAAAAAIIIIIIooo.","oEEEEGGGoooJJCCJJGGGGGGGGoooooo....","oGGGGooo...ooIooooooooooo..........",".oooo........o....................."],"mid":[".oooooooooooooooooooooooooooooooox.","oAAAAAAAAAACCCCCCCCCCCCCCCCCCCCCCCo","oEEEEEEEGGGHHppHHIAAAAAAAAIIIIIooo.","oEEEEGGGoooJJCCJJoGGGGGGGGooooo....","oGGGGooo...ooIooo.oooooooo.........",".oooo........o....................."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#a86c3a","C":"#7a808a","E":"#7f4f2b","G":"#5c3820","H":"#4c5159","I":"#45484e","J":"#30343a"},"grip":[9.5,3.5],"muzzle":[34,1.5],"port":[14,2],"magwell":[15,4.5],"support":[14.5,-0.5]},
    "aa12": {"rows":["..........oooooooooo..............",".........oAAAAAAAAAAo.............",".ooooo...oCooooooooCo.............","oAAAAAooooooooooooooooooooooooooo.","oEEEEEAAAAAAAAAAAAAAAAAAAGpGpGGHHo","oEEEEEEEEEEEEEEEEEEEEEEEEIGIGIIoo.","oEEEEECCCEEECCCCCCCCCCCCCoooooo...","oCCCCCoooEECooGGGGGoooooo.........",".ooooo..oEEo.oJJJJJo..............","........oECooGJJIJJGo.............",".......oACo.oIJJHJJIo.............","........oo...oJJGJJo..............",".............oIIIIIo..............","..............ooooo..............."],"back":["..........oooooooooo..............",".........oAAAAAAAAAAo.............",".ooooo...oCooooooooCo.............","oAAAAAooooooooooooooooooooooooooo.","oEEEEEAAAAAAAAAAAAAAAAAAAGpGpGGHHo","oEEEEEEEEEEEEppEEEEEEEEEEIGIGIIoo.","oEEEEECCCEEECAACCCCCCCCCCoooooo...","oCCCCCoooEECooGGGGGoooooo.........",".ooooo..oEEo.oJJJJJo..............","........oECooGJJIJJGo.............",".......oACo.oIJJHJJIo.............","........oo...oJJGJJo..............",".............oIIIIIo..............","..............ooooo..............."],"mid":["..........oooooooooo..............",".........oAAAAAAAAAAo.............",".ooooo...oCooooooooCo.............","oAAAAAooooooooooooooooooooooooooo.","oEEEEEAAAAAAAAAAAAAAAAAAAGpGpGGHHo","oEEEEEEEEEEEEppEEEEEEEEEEIGIGIIoo.","oEEEEECCCEEECAACCCCCCCCCCoooooo...","oCCCCCoooEECooGGGGGoooooo.........",".ooooo..oEEo.oJJJJJo..............","........oECooGJJIJJGo.............",".......oACo.oIJJHJJIo.............","........oo...oJJGJJo..............",".............oIIIIIo..............","..............ooooo..............."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#25272c","E":"#33363c","G":"#45484e","H":"#7a808a","I":"#202226","J":"#2e3136"},"grip":[9.5,8.5],"muzzle":[33,4.5],"port":[13.5,5],"magwell":[16.5,13.5],"support":[12.5,-1.5]},
    "svd": {"rows":["....................ooo..................","..........ooooooooooAAAo.................",".........oAAAAAAAAAACCCq.................",".........oEEEECEECEEEEEo.................",".oooooooooooooEooEoooooooooo........o....","oGGGGGGGGGGHHHHHHHHHHHHHHHHHooooooooHooo.","oIIooooooIIJJJJJJJxJGGpGpGpGHHHHHHHHMHHHo","oIIo....oIIMMJMMMMHMNNGNGNGNoooooooooooo.","oIIooooooIIooMooUUoooooooooo.............","oNNGGGGGGNNo.o.oVXo......................",".oooooooooo.....oXUo.....................","................oVVo.....................",".................oo......................"],"back":["....................ooo..................","..........ooooooooooAAAo.................",".........oAAAAAAAAAACCCq.................",".........oEEEECEECEEEEEo.................",".oooooooooooooEooEoooooooooo........o....","oGGGGGGGGGGHHHHHHHHHHHHHHHHHooooooooHooo.","oIIooooooIIJJJJJxpJJGGpGpGpGHHHHHHHHMHHHo","oIIo....oIIMMJMMHHMMNNGNGNGNoooooooooooo.","oIIooooooIIooMooUUoooooooooo.............","oNNGGGGGGNNo.o.oVXo......................",".oooooooooo.....oXUo.....................","................oVVo.....................",".................oo......................"],"mid":["....................ooo..................","..........ooooooooooAAAo.................",".........oAAAAAAAAAACCCq.................",".........oEEEECEECEEEEEo.................",".oooooooooooooEooEoooooooooo........o....","oGGGGGGGGGGHHHHHHHHHHHHHHHHHooooooooHooo.","oIIooooooIIJJJJJxpJJGGpGpGpGHHHHHHHHMHHHo","oIIo....oIIMMJMMHHMMNNGNGNGNoooooooooooo.","oIIooooooIIooMooUUoooooooooo.............","oNNGGGGGGNNo.o.oVXo......................",".oooooooooo.....oXUo.....................","................oVVo.....................",".................oo......................"],"pal":{"p":"#0b0c0e","q":"#5aa8d6","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#25272c","G":"#b0703e","H":"#7a808a","I":"#8c5228","J":"#4c5159","M":"#30343a","N":"#663a1c","U":"#45484e","V":"#202226","X":"#2e3136"},"grip":[10,8],"muzzle":[40,6.5],"port":[15,6.5],"magwell":[18.5,12],"support":[14,-1]},
    "m24": {"rows":["......................ooo.............","..........ooooooooooooAAAo............",".........oAAAAAAAAAAAACCCq............",".........oEEEECEEEECEEEEEo............",".oooooooooooooEooooEooooooooooooooooo.","oGGGGGGGGGGoHHHHHHHHHHHHHHHHHHHHHHHHHo","oIIIIIIIJJIoGGGGGMGGGGGGGGNNNNNNNNNNNo","oIIIIIIIooIGJJJJJNHJJJJJJJooooooooooo.","oIIIJJJJooIIoUoooooooooooo............","oJJJoooo.oJJoo........................",".ooo......oo.........................."],"back":["......................ooo.............","..........ooooooooooooAAAo............",".........oAAAAAAAAAAAACCCq............",".........oEEEECEEEECEEEEEo............",".oooooooooooooEooooEooooooooooooooooo.","oGGGGGGGGGGoHHHHHpHHHHHHHHHHHHHHHHHHHo","oIIIIIIIJJIoGGGMGGGGGGGGGGNNNNNNNNNNNo","oIIIIIIIooIGJJJNHJJJJJJJJJooooooooooo.","oIIIJJJJooIIoUoooooooooooo............","oJJJoooo.oJJoo........................",".ooo......oo.........................."],"mid":["......................ooo.............","..........ooooooooooooAAAo............",".........oAAAAAAAAAAAACCCq............",".........oEEEECEEEECEEEEEo............",".oooooooooooooEooooEooooooooooooooooo.","oGGGGGGGGGGoHHHHHpHHHHHHHHHHHHHHHHHHHo","oIIIIIIIJJIoGGGMGGGGGGGGGGNNNNNNNNNNNo","oIIIIIIIooIGJJJNHJJJJJJJJJooooooooooo.","oIIIJJJJooIIoUoooooooooooo............","oJJJoooo.oJJoo........................",".ooo......oo.........................."],"pal":{"p":"#0b0c0e","q":"#5aa8d6","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#25272c","G":"#7f8f62","H":"#7a808a","I":"#5f6d48","J":"#455034","M":"#4c5159","N":"#30343a","U":"#45484e"},"grip":[11,8],"muzzle":[37,6],"port":[17,5.5],"magwell":[16,5.5],"support":[10.5,0]},
    "dsr1": {"rows":["...................ooo.............",".......ooooooooooooAAAo............","......oAAAAAAAAAAAACCCq............","......oEEEECEEEECEEEEEo............",".ooooooooooCooooCoooooooo.......oo.","oAAAAAAAAAACAAAACAAAAAAAAoooooooGGo","oCCCCCCCCCCCCGCCCpCpCpCpCAGGGGGGHHo","oCCCCCCCCCCCCxCCCAEAEAEAEEooooooIIo","oCCCEEEEEEEEEAECCEJJoooooo......oo.","oEEEooooooJJJooCCoMMo..............",".ooo.....oMMMooEEooo...............","..........ooo..oo.................."],"back":["...................ooo.............",".......ooooooooooooAAAo............","......oAAAAAAAAAAAACCCq............","......oEEEECEEEECEEEEEo............",".ooooooooooCooooCoooooooo.......oo.","oAAAAAAAAAAEAAAACAAAAAAAAoooooooGGo","oCCCCCCCCCCGCpCCCpCpCpCpCAGGGGGGHHo","oCCCCCCCCCCxCACCCAEAEAEAEEooooooIIo","oCCCEEEEEEEAEEECCEJJoooooo......oo.","oEEEooooooJJJooCCoMMo..............",".ooo.....oMMMooEEooo...............","..........ooo..oo.................."],"mid":["...................ooo.............",".......ooooooooooooAAAo............","......oAAAAAAAAAAAACCCq............","......oEEEECEEEECEEEEEo............",".ooooooooooCooooCoooooooo.......oo.","oAAAAAAAAAAEAAAACAAAAAAAAoooooooGGo","oCCCCCCCCCCGCpCCCpCpCpCpCAGGGGGGHHo","oCCCCCCCCCCxCACCCAEAEAEAEEooooooIIo","oCCCEEEEEEEAEEECCEJJoooooo......oo.","oEEEooooooJJJooCCoMMo..............",".ooo.....oMMMooEEooo...............","..........ooo..oo.................."],"pal":{"p":"#0b0c0e","q":"#5aa8d6","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#25272c","G":"#7a808a","H":"#4c5159","I":"#30343a","J":"#45484e","M":"#202226"},"grip":[16,9.5],"muzzle":[34,6.5],"port":[12.5,6.5],"magwell":[11.5,11],"support":[5,-1.5]},
    "awm": {"rows":["........................ooo..............","...........oooooooooooooAAAo.............","..........oAAAAAAAAAAAAACCCq.............","..........oEEEECEEEEECEEEEEo.............",".ooooooooooooooEoooooEoooooooo........oo.","oGGGGGGGGGGGGGGGGGGGooooHHHHHHooooooooHHo","oIIIooooooIIIIIIIIIIJGGGMMMMMMHHHHHHHHNNo","oIIIo....oIIUUIUUUUUxUUUooooooooooooooMMo","oIIIooooooIIooUooHHoooHHHHHHHo........oo.","oUUUGGGGGoUUo.o.oMMo..ooooooo............",".oooooooo.oo.....oo......................"],"back":["........................ooo..............","...........oooooooooooooAAAo.............","..........oAAAAAAAAAAAAACCCq.............","..........oEEEECEEEEECEEEEEo.............",".ooooooooooooooEoooooEoooooooo........oo.","oGGGGGGGGGGGGGGGGGGpooooHHHHHHooooooooHHo","oIIIooooooIIIIIIIIJGGGGGMMMMMMHHHHHHHHNNo","oIIIo....oIIUUIUUUxUUUUUooooooooooooooMMo","oIIIooooooIIooUooHHoooHHHHHHHo........oo.","oUUUGGGGGoUUo.o.oMMo..ooooooo............",".oooooooo.oo.....oo......................"],"mid":["........................ooo..............","...........oooooooooooooAAAo.............","..........oAAAAAAAAAAAAACCCq.............","..........oEEEECEEEEECEEEEEo.............",".ooooooooooooooEoooooEoooooooo........oo.","oGGGGGGGGGGGGGGGGGGpooooHHHHHHooooooooHHo","oIIIooooooIIIIIIIIJGGGGGMMMMMMHHHHHHHHNNo","oIIIo....oIIUUIUUUxUUUUUooooooooooooooMMo","oIIIooooooIIooUooHHoooHHHHHHHo........oo.","oUUUGGGGGoUUo.o.oMMo..ooooooo............",".oooooooo.oo.....oo......................"],"pal":{"p":"#0b0c0e","q":"#5aa8d6","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#33363c","E":"#25272c","G":"#7f8f62","H":"#45484e","I":"#5f6d48","J":"#7a808a","M":"#202226","N":"#2e3136","U":"#455034"},"grip":[11,8],"muzzle":[40,6.5],"port":[18.5,5.5],"magwell":[18,10.5],"support":[11,0]},
    "m16": {"rows":["...........o.......................","..........oAooooo..................",".........oACAAAAAo.......o.........",".........oEoooooEo......oAo........",".ooooooooAEAAAAAEooooooooCoooooooo.","oAAAAAAAAEEEEppEEGGkGkGkGGGGGGGGGGo","oEEEECCCCCEECAACCHIGIGIGIooooooooo.","oCCCCoooooEEoCooGHooooooo..........",".oooo....oECoo.oHHo................","........oACo...oIHo................",".........oo.....oHGo...............","................oIIo...............",".................oo................"],"back":["...........o.......................","..........oAooooo..................",".........oACAAAAAo.......o.........",".......oooEoooooEo......oAo........",".ooooooAAAEAAAAAEooooooooCoooooooo.","oAAAAAAEEEEEEJJEEGGkGkGkGGGGGGGGGGo","oEEEECCCCCEECAACCHIGIGIGIooooooooo.","oCCCCoooooEEoCooGHooooooo..........",".oooo....oECoo.oHHo................","........oACo...oIHo................",".........oo.....oHGo...............","................oIIo...............",".................oo................"],"mid":["...........o.......................","..........oAooooo..................",".........oACAAAAAo.......o.........",".......oooEoooooEo......oAo........",".ooooooAAAEAAAAAEooooooooCoooooooo.","oAAAAAAEEEEEEJJEEGGkGkGkGGGGGGGGGGo","oEEEECCCCCEECAACCHIGIGIGIooooooooo.","oCCCCoooooEEoCooGHooooooo..........",".oooo....oECoo.oHHo................","........oACo...oIHo................",".........oo.....oHGo...............","................oIIo...............",".................oo................"],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#25272c","E":"#33363c","G":"#45484e","H":"#2e3136","I":"#202226","J":"#7a808a"},"grip":[10.5,8],"muzzle":[34,5.5],"port":[14,5.5],"magwell":[18,12],"support":[9.5,-1.5]},
    "ak47": {"rows":["..........ooooooooooooooooo..o...",".....oooooAAAAAAAAAACCCCCCCooAoo.",".ooooCCCCCEEEEEEExECGGGGGGAAAHAAo","oCCCCGGIIIHHHEHHHAHIIIIIIIoooooo.","oGGIIIIooooCCHoJJooooooooo.......","oIIoooo...oGIooMNo...............",".oo......oCGo..oNJo..............",".........oIIo..oMNo..............","..........oo....oMJo.............",".................oo.............."],"back":["..........ooooooooooooooooo..o...",".....oooooAAAAAAAAAACCCCCCCooAoo.",".ooooCCCCCEEEEExppECGGGGGGAAAHAAo","oCCCCGGIIIHHHEHAAAHIIIIIIIoooooo.","oGGIIIIooooCCHoJJooooooooo.......","oIIoooo...oGIooMNo...............",".oo......oCGo..oNJo..............",".........oIIo..oMNo..............","..........oo....oMJo.............",".................oo.............."],"mid":["..........ooooooooooooooooo..o...",".....oooooAAAAAAAAAACCCCCCCooAoo.",".ooooCCCCCEEEEExppECGGGGGGAAAHAAo","oCCCCGGIIIHHHEHAAAHIIIIIIIoooooo.","oGGIIIIooooCCHoJJooooooooo.......","oIIoooo...oGIooMNo...............",".oo......oCGo..oNJo..............",".........oIIo..oMNo..............","..........oo....oMJo.............",".................oo.............."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#a86c3a","E":"#4c5159","G":"#7f4f2b","H":"#30343a","I":"#5c3820","J":"#45484e","M":"#202226","N":"#2e3136"},"grip":[11.5,5.5],"muzzle":[32,2.5],"port":[14.5,2.5],"magwell":[18,9.5],"support":[10.5,-2.5]},
    "bren2": {"rows":["..........o.............o.....",".........obooooooooooooobo....",".ooooooookekekekekekekekekooo.","oACCCCCCACCCCCCCCCxCCCCCCCoEEo","oGHHooooIHHHHppHHHCHpHpHpHJMpo","oGHHooCCoNNNNCCHHHoNCNCNCNooo.","oGNNCCoo.oAAJoNNNNoooooooo....","oIoooo...oGIooEEEo............",".o......oAGo.oMUUo............","........oIIo..oUUEo...........",".........oo...oMMMo...........","...............ooo............"],"back":["..........o.............o.....",".........obooooooooooooobo....",".ooooooookekekekekekekekekooo.","oACCCCCCACCCCCCxCCCCCCCCCCoEEo","oGHHooooIHHHHJJpHHNHpHpHpHJMpo","oGHHooCCoNNNNCCCHHoNCNCNCNooo.","oGNNCCoo.oAAJoNNNNoooooooo....","oIoooo...oGIooEEEo............",".o......oAGo.oMUUo............","........oIIo..oUUEo...........",".........oo...oMMMo...........","...............ooo............"],"mid":["..........o.............o.....",".........obooooooooooooobo....",".ooooooookekekekekekekekekooo.","oACCCCCCACCCCCCxCCCCCCCCCCoEEo","oGHHooooIHHHHJJpHHNHpHpHpHJMpo","oGHHooCCoNNNNCCCHHoNCNCNCNooo.","oGNNCCoo.oAAJoNNNNoooooooo....","oIoooo...oGIooEEEo............",".o......oAGo.oMUUo............","........oIIo..oUUEo...........",".........oo...oMMMo...........","...............ooo............"],"pal":{"p":"#0b0c0e","x":"#d7dbe0","k":"#1c1d22","e":"#3a3d44","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#5b5f68","E":"#45484e","G":"#33363c","H":"#363a42","I":"#25272c","J":"#7a808a","M":"#202226","N":"#24272d","U":"#2e3136"},"grip":[10.5,7.5],"muzzle":[29,4],"port":[14,4.5],"magwell":[16,11.5],"support":[11,-2.5]},
    "aug": {"rows":["....ooooooooooooo............","...oAACCCCCCCCCCqo...........",".oooEEGGGGGGGGGGGo...........","oCCooooooooooooooooooooooooo.","oHHCCCCCppCCCCCCCIIIIIIIIIIIo","oHHHHHHHCCHHHHHHHCCooooooooo.","oHHGGGGGGGGGHHGHGHHo.........","oGGoooozIoooHHoHoGGo.........",".oo...oIJo.oHHoHooo..........","......oMMo.oHHoHo............",".......oo..oGGCGo............","............oooo............."],"back":["....ooooooooooooo............","...oAACCCCCCCCCCqo...........",".oooEEGGGGGGGGGGGo...........","oCCooooooooooooooooooooooooo.","oHHCCCCCNNpCCCCCCIIIIIIIIIIIo","oHHHHHHHCCCHHHHHHCCooooooooo.","oHHGGGGGGGGGHHGHGHHo.........","oGGoooozIoooHHoHoGGo.........",".oo...oIJo.oHHoHooo..........","......oMMo.oHHoHo............",".......oo..oGGCGo............","............oooo............."],"mid":["....ooooooooooooo............","...oAACCCCCCCCCCqo...........",".oooEEGGGGGGGGGGGo...........","oCCooooooooooooooooooooooooo.","oHHCCCCCNNpCCCCCCIIIIIIIIIIIo","oHHHHHHHCCCHHHHHHCCooooooooo.","oHHGGGGGGGGGHHGHGHHo.........","oGGoooozIoooHHoHoGGo.........",".oo...oIJo.oHHoHooo..........","......oMMo.oHHoHo............",".......oo..oGGCGo............","............oooo............."],"pal":{"p":"#0b0c0e","q":"#5aa8d6","z":"#d4a23a","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#8f9b6a","E":"#25272c","G":"#4c5536","H":"#6a754c","I":"#45484e","J":"#2e3136","M":"#202226","N":"#7a808a"},"grip":[13,8.5],"muzzle":[28,4.5],"port":[9,4.5],"magwell":[8,10.5],"support":[5,-1.5]},
    "garand": {"rows":[".............o......................","............oAoooooooooooooo....o...",".oooooooooooACAzzAAAEEEEEEEEooooAoo.","oEEEEEEEEEEEEEEEEEEEGHGGGGGGEAAACAAo","oGGGGGGGIIIIIIIIIIIIIEIIIIIIICCCooo.","oGGGIIIIooooooAooooooooooooooooo....","oIIIoooo......o.....................",".ooo................................"],"back":[".............o......................","............oAoooooooooooooo....o...",".oooooooooooACAppAAAEEEEEEEEooooAoo.","oEEEEEEEEEEEEEEEEEEHGGGGGGGGEAAACAAo","oGGGGGGGIIIIIIIIIIIEIIIIIIIIICCCooo.","oGGGIIIIooooooAooooooooooooooooo....","oIIIoooo......o.....................",".ooo................................"],"mid":[".............o......................","............oAoooooooooooooo....o...",".oooooooooooACAppAAAEEEEEEEEooooAoo.","oEEEEEEEEEEEEEEEEEEHGGGGGGGGEAAACAAo","oGGGGGGGIIIIIIIIIIIEIIIIIIIIICCCooo.","oGGGIIIIooooooAooooooooooooooooo....","oIIIoooo......o.....................",".ooo................................"],"pal":{"p":"#0b0c0e","z":"#d4a23a","b":"#2b2e34","o":"#141519","A":"#72756c","C":"#3a3c37","E":"#bd8a4e","G":"#946336","H":"#7a808a","I":"#6b4526"},"grip":[11.5,5],"muzzle":[35,3.5],"port":[16,2.5],"magwell":[16,1.5],"support":[11.5,-0.5]},
    "fal": {"rows":[".............ooooo...................","............oAAAAAo..................","..........oooooCoooo...........o.....",".oooooooooEEEEEEEEExoooooooooooEoooo.","oAAAAAAAAAGGGGppGGHEApApApAEEEEHEEEEo","oIIIIICCCCHHHGEEHHooCACACACooooooooo.","oIICCCoooooAAHoJJo..ooooooo..........","oCCooo....oICooMMo...................",".oo......oAIo.oMMo...................",".........oCCo.oNNo...................","..........oo...oo...................."],"back":[".............ooooo...................","............oAAAAAo..................","..........oooooCoooo...........o.....",".oooooooooEEEEEEExEEoooooooooooEoooo.","oAAAAAAAAAGGGGGGGEHHApApApAEEEEHEEEEo","oIIIIICCCCHHHGHHHHooCACACACooooooooo.","oIICCCoooooAAHoJJo..ooooooo..........","oCCooo....oICooMMo...................",".oo......oAIo.oMMo...................",".........oCCo.oNNo...................","..........oo...oo...................."],"mid":[".............ooooo...................","............oAAAAAo..................","..........oooooCoooo...........o.....",".oooooooooEEEEEEExEEoooooooooooEoooo.","oAAAAAAAAAGGGGGGGEHHApApApAEEEEHEEEEo","oIIIIICCCCHHHGHHHHooCACACACooooooooo.","oIICCCoooooAAHoJJo..ooooooo..........","oCCooo....oICooMMo...................",".oo......oAIo.oMMo...................",".........oCCo.oNNo...................","..........oo...oo...................."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#4d5057","C":"#25272c","E":"#7a808a","G":"#4c5159","H":"#30343a","I":"#33363c","J":"#45484e","M":"#2e3136","N":"#202226"},"grip":[11.5,7.5],"muzzle":[36,4.5],"port":[15,4.5],"magwell":[16,10.5],"support":[11.5,-2]},
    "mgl": {"rows":["..............ooooo.............",".............oAAAAqo............","............ooCCCCooo...........","...........oAAEEEEAAAo..........","...........oGGGGGGGGoo..........",".........oooHHIHHIHHJJooooooooo.",".ooooooooJJJHHpHHpHHMMAAAAAAAxGo","oNNAAAAAAMMMHHpHHpHHMMCCCCCCCAHo","oUUooooooMMMHHGHHGHHMMCCCCCCCCHo","oUUooooooMMMHHIHHIHHMMEEEEEEEEIo","oUUAAAAAoMMMHHpHHpHHMMooNNooooo.","oVVooooooXXXIHGHHGHHXXooUUo.....",".oo......oNNNIIIIIIIoo.oUUo.....",".........oUUVAAooooo...oUUo.....","........oNUUooo........oVVo.....","........oVVVo...........oo......",".........ooo...................."],"back":["..............ooooo.............",".............oAAAAqo............","............ooCCCCooo...........","...........oAAEEEEAAAo..........","...........oGGGGGGGGoo..........",".........oooHHIHHIHHJJooooooooo.",".ooooooooJJJHHpHHpHHMMAAAAAAAxGo","oNNAAAAAAMMMHHpHHpHHMMCCCCCCCAHo","oUUooooooMMMHHGHHGHHMMCCCCCCCCHo","oUUooooooMMMHHIHHIHHMMEEEEEEEEIo","oUUAAAAAoMMMHHpHHpHHMMooNNooooo.","oVVooooooXXXIHGHHGHHXXooUUo.....",".oo......oNNNIIIIIIIoo.oUUo.....",".........oUUVAAooooo...oUUo.....","........oNUUooo........oVVo.....","........oVVVo...........oo......",".........ooo...................."],"mid":["..............ooooo.............",".............oAAAAqo............","............ooCCCCooo...........","...........oAAEEEEAAAo..........","...........oGGGGGGGGoo..........",".........oooHHIHHIHHJJooooooooo.",".ooooooooJJJHHpHHpHHMMAAAAAAAxGo","oNNAAAAAAMMMHHpHHpHHMMCCCCCCCAHo","oUUooooooMMMHHGHHGHHMMCCCCCCCCHo","oUUooooooMMMHHIHHIHHMMEEEEEEEEIo","oUUAAAAAoMMMHHpHHpHHMMooNNooooo.","oVVooooooXXXIHGHHGHHXXooUUo.....",".oo......oNNNIIIIIIIoo.oUUo.....",".........oUUVAAooooo...oUUo.....","........oNUUooo........oVVo.....","........oVVVo...........oo......",".........ooo...................."],"pal":{"p":"#0b0c0e","q":"#5aa8d6","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#4c5159","E":"#30343a","G":"#45484e","H":"#2e3136","I":"#202226","J":"#7f8f62","M":"#5f6d48","N":"#4d5057","U":"#33363c","V":"#25272c","X":"#455034"},"grip":[11,13.5],"muzzle":[31,8],"port":[16,7],"magwell":[16,13],"support":[14,0]},
    "pipepistol": {"rows":["...oooxooooooooo.","..oAACCCEGGEEEEEo","...ooHHHIJJIIIIIo","....oMMMoooooooo.","...oNNNoAo.......","...oUUUoo........","..oNGGo..........","..oVNNo..........","..oUUUo..........","...ooo..........."],"back":[".oo..oxooooooooo.","oAAooCCCEGGEEEEEo",".oo.oHHHIJJIIIIIo","....oMMMoooooooo.","...oNNNoAo.......","...oUUUoo........","..oNGGo..........","..oVNNo..........","..oUUUo..........","...ooo..........."],"mid":[".oo..oxooooooooo.","oAAooCCCEGGEEEEEo",".oo.oHHHIJJIIIIIo","....oMMMoooooooo.","...oNNNoAo.......","...oUUUoo........","..oNGGo..........","..oVNNo..........","..oUUUo..........","...ooo..........."],"pal":{"x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#b87145","E":"#aeb7bc","G":"#989ea6","H":"#8f5030","I":"#5a636a","J":"#535861","M":"#65371f","N":"#a86c3a","U":"#5c3820","V":"#7f4f2b"},"grip":[5,6.5],"muzzle":[16,2],"port":[7,1.5],"magwell":[7,2],"support":[1.5,1]},
    "zipgun": {"rows":["...oooooooooo.","..oAACEECCECCo","..oGGHIIJJIJpo","..oMMMNNHHNHCo","..oUUVMoooooo.",".oMUUoo.......",".oUUUo........",".oUUUo........",".oVVVo........","..ooo........."],"back":[".oo..oooooooo.","oAAooCEECCECCo","oGGooHIIJJIJpo",".ooMMMNNHHNHCo","..oUUVMoooooo.",".oMUUoo.......",".oUUUo........",".oUUUo........",".oVVVo........","..ooo........."],"mid":[".oo..oooooooo.","oAAooCEECCECCo","oGGooHIIJJIJpo",".ooMMMNNHHNHCo","..oUUVMoooooo.",".oMUUoo.......",".oUUUo........",".oUUUo........",".oVVVo........","..ooo........."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#d6a24a","C":"#aeb7bc","E":"#d6cfb4","G":"#7e561c","H":"#5a636a","I":"#b1a988","J":"#808a91","M":"#bd8a4e","N":"#8b8365","U":"#946336","V":"#6b4526"},"grip":[3.5,6.5],"muzzle":[13,2.5],"port":[5,2],"magwell":[5,2],"support":[1.5,1]},
    "slampistol": {"rows":["...ooooooooxoooo.","..oAACCEECCCCCGGo","..oHHIJMMJJJJJNNo",".oUUUUJMMJJJJJNNo",".oVVVVIXXIIIIIYYo",".oVVVZoooooooooo.","oUVVVooAo........","oVVVVo.o.........","oVVVVo...........","oZZZZo...........",".oooo............"],"back":[".oo..ooooooxoooo.","oAAooCCEECCCCCGGo","oHHooIJMMJJJJJNNo",".oUUUUJMMJJJJJNNo",".oVVVVIXXIIIIIYYo",".oVVVZoooooooooo.","oUVVVooAo........","oVVVVo.o.........","oVVVVo...........","oZZZZo...........",".oooo............"],"mid":[".oo..ooooooxoooo.","oAAooCCEECCCCCGGo","oHHooIJMMJJJJJNNo",".oUUUUJMMJJJJJNNo",".oVVVVIXXIIIIIYYo",".oVVVZoooooooooo.","oUVVVooAo........","oVVVVo.o.........","oVVVVo...........","oZZZZo...........",".oooo............"],"pal":{"x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#aeb7bc","E":"#989ea6","G":"#b87145","H":"#202226","I":"#5a636a","J":"#808a91","M":"#757b84","N":"#8f5030","U":"#a86c3a","V":"#7f4f2b","X":"#535861","Y":"#65371f","Z":"#5c3820"},"grip":[3,7.5],"muzzle":[16,3],"port":[6,2],"magwell":[6,3],"support":[2,1]},
    "tinrevolver": {"rows":["..o.............k.",".oAoooooooooooooo.",".oCCCEEEEGGHGGGGGo",".oIIIJpMJNNUNNNNNo",".oVVVJEpJoooooooo.",".oXXXMMEMo........",".oYYZAAoo.........","oXYYooo...........","oYYYo.............","oZZZo.............",".ooo.............."],"back":[".o..............k.","oAooooooooooooooo.",".oCCCEEEEGGHGGGGGo",".oIIIJpMJNNUNNNNNo",".oVVVJEpJoooooooo.",".oXXXMMEMo........",".oYYZAAoo.........","oXYYooo...........","oYYYo.............","oZZZo.............",".ooo.............."],"mid":[".o..............k.","oAooooooooooooooo.",".oCCCEEEEGGHGGGGGo",".oIIIJpMJNNUNNNNNo",".oVVVJEpJoooooooo.",".oXXXMMEMo........",".oYYZAAoo.........","oXYYooo...........","oYYYo.............","oZZZo.............",".ooo.............."],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#b87145","E":"#e3e6ea","G":"#aeb7bc","H":"#989ea6","I":"#8f5030","J":"#adb3bb","M":"#7f858e","N":"#5a636a","U":"#535861","V":"#65371f","X":"#a86c3a","Y":"#7f4f2b","Z":"#5c3820"},"grip":[3,7.5],"muzzle":[17,3],"port":[7,3],"magwell":[7,5.5],"support":[1,1.5]},
    "twinpistol": {"rows":["..o.............",".oAoooooooooooo.","..oCCCEEGGEEEEEo","..oHHHIIJJIIIIIo","..oHHHooJJooooo.","..oHHHEEJJEEEEEo","..oMMMIINNIIIIIo",".oUUUoooooooooo.",".oVVXAAo........","oUVVooo.........","oXXXo...........",".ooo............"],"back":["................",".o.oooooooooooo.","oAoCCCEEGGEEEEEo",".ooHHHIIJJIIIIIo","..oHHHooJJooooo.","..oHHHEEJJEEEEEo","..oMMMIINNIIIIIo",".oUUUoooooooooo.",".oVVXAAo........","oUVVooo.........","oXXXo...........",".ooo............"],"mid":["................",".o.oooooooooooo.","oAoCCCEEGGEEEEEo",".ooHHHIIJJIIIIIo","..oHHHooJJooooo.","..oHHHEEJJEEEEEo","..oMMMIINNIIIIIo",".oUUUoooooooooo.",".oVVXAAo........","oUVVooo.........","oXXXo...........",".ooo............"],"pal":{"b":"#2b2e34","o":"#141519","A":"#45484e","C":"#b87145","E":"#aeb7bc","G":"#d6cfb4","H":"#8f5030","I":"#5a636a","J":"#b1a988","M":"#65371f","N":"#8b8365","U":"#a86c3a","V":"#7f4f2b","X":"#5c3820"},"grip":[3,9],"muzzle":[15,4],"port":[5,4],"magwell":[6,4],"support":[1,1]},
    "scrapsmg": {"rows":[".............oo...........",".........ooxoAAoooooo.....",".ooooooooCCCEECCCCCGGoooo.","oHHHHHHHHIIIJJIppIIMMHHHHo","oNoooooooIIIJJICCIIMMUUUUo","oNo.....oVVVXXVVVVVYYoooo.","oUo......oAAAoooAAAoo.....",".o.......oZZZo.oaaao......",".........oZZZo.oGGGo......",".........oaaao.oAAAo......","..........ooo..oZZZo......","...............oZZZo......","...............oaaao......","................ooo......."],"back":["..........oo..............",".........oAxooooooooo.....",".ooooooooCCCEECCCCCGGoooo.","oHHHHHHHHIIIJJIppIIMMHHHHo","oNoooooooIIIJJICCIIMMUUUUo","oNo.....oVVVXXVVVVVYYoooo.","oUo......oAAAoooAAAoo.....",".o.......oZZZo.oaaao......",".........oZZZo.oGGGo......",".........oaaao.oAAAo......","..........ooo..oZZZo......","...............oZZZo......","...............oaaao......","................ooo......."],"mid":["..........oo..............",".........oAxooooooooo.....",".ooooooooCCCEECCCCCGGoooo.","oHHHHHHHHIIIJJIppIIMMHHHHo","oNoooooooIIIJJICCIIMMUUUUo","oNo.....oVVVXXVVVVVYYoooo.","oUo......oAAAoooAAAoo.....",".o.......oZZZo.oaaao......",".........oZZZo.oGGGo......",".........oaaao.oAAAo......","..........ooo..oZZZo......","...............oZZZo......","...............oaaao......","................ooo......."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#6f93b0","E":"#b87145","G":"#989ea6","H":"#aeb7bc","I":"#4c6d8a","J":"#8f5030","M":"#757b84","N":"#808a91","U":"#5a636a","V":"#354d63","X":"#65371f","Y":"#535861","Z":"#2e3136","a":"#202226"},"grip":[11,8],"muzzle":[25,4],"port":[16,3],"magwell":[17.5,11],"support":[9,0]},
    "stovepipe": {"rows":[".............o................",".........ooooAooooooooooo.....",".ooooooooCEEEEEEEEEEECEEEoooo.","oGGGGHHGGIJJJJJJJppJJIJJJEEEEo","oMMNNUUNNVXXXXXXXEEXXVXXXoooo.","oMMooooooooYYYoooZZoooooo.....","oMMo......oaaao.occo..........","oNNo......oaaao.occo..........",".oo.......odddo.occo..........","...........ooo..occo..........","................occo..........","................occo..........","................offo..........",".................oo..........."],"back":["..........o...................",".........oAoooooooooooooo.....",".ooooooooCEEEEEEEEEEECEEEoooo.","oGGGGHHGGIJJJJJJJppJJIJJJEEEEo","oMMNNUUNNVXXXXXXXEEXXVXXXoooo.","oMMooooooooYYYoooZZoooooo.....","oMMo......oaaao.occo..........","oNNo......oaaao.occo..........",".oo.......odddo.occo..........","...........ooo..occo..........","................occo..........","................occo..........","................offo..........",".................oo..........."],"mid":["..........o...................",".........oAoooooooooooooo.....",".ooooooooCEEEEEEEEEEECEEEoooo.","oGGGGHHGGIJJJJJJJppJJIJJJEEEEo","oMMNNUUNNVXXXXXXXEEXXVXXXoooo.","oMMooooooooYYYoooZZoooooo.....","oMMo......oaaao.occo..........","oNNo......oaaao.occo..........",".oo.......odddo.occo..........","...........ooo..occo..........","................occo..........","................occo..........","................offo..........",".................oo..........."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#d6a24a","C":"#b87145","E":"#aeb7bc","G":"#bd8a4e","H":"#d6cfb4","I":"#8f5030","J":"#808a91","M":"#946336","N":"#6b4526","U":"#8b8365","V":"#65371f","X":"#5a636a","Y":"#a86c3a","Z":"#45484e","a":"#7f4f2b","c":"#2e3136","d":"#5c3820","f":"#202226"},"grip":[12,7],"muzzle":[29,3.5],"port":[17,3],"magwell":[18,11],"support":[9,0.5]},
    "rattler": {"rows":["......ooooooo.......",".oooooAAAAAAAoo.....","oCCCCCEEEGGEEEEoooo.",".oooooHHHIIHpHHJJJJo",".....oHHHIIHEHHMMMMo",".....oNNNUUNNNNoVoo.","......ooCCCoooooXo..",".......oYYYo...oZo..",".......oYYYo....o...",".......oYYYo........",".......oaaao........",".......oGGGo........",".......oCCCo........","........ooo........."],"back":["....ooooooo.........",".oooAAAAAAAoooo.....","oCCCCCEEEGGEEEEoooo.",".oooooHHHIIHpHHJJJJo",".....oHHHIIHEHHMMMMo",".....oNNNUUNNNNoVoo.","......ooCCCoooooXo..",".......oYYYo...oZo..",".......oYYYo....o...",".......oYYYo........",".......oaaao........",".......oGGGo........",".......oCCCo........","........ooo........."],"mid":["....ooooooo.........",".oooAAAAAAAoooo.....","oCCCCCEEEGGEEEEoooo.",".oooooHHHIIHpHHJJJJo",".....oHHHIIHEHHMMMMo",".....oNNNUUNNNNoVoo.","......ooCCCoooooXo..",".......oYYYo...oZo..",".......oYYYo....o...",".......oYYYo........",".......oaaao........",".......oGGGo........",".......oCCCo........","........ooo........."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#e3e6ea","C":"#45484e","E":"#b87145","G":"#989ea6","H":"#8f5030","I":"#757b84","J":"#aeb7bc","M":"#5a636a","N":"#65371f","U":"#535861","V":"#d6cfb4","X":"#b1a988","Y":"#2e3136","Z":"#8b8365","a":"#202226"},"grip":[9,8],"muzzle":[19,4],"port":[11,2.5],"magwell":[9,11],"support":[3,1]},
    "slamshotgun": {"rows":["...............oooooooooooooooooooooooo.","..........oooooAACCAAAAAAAAAAAAAAAAAAAAo","...oooooooEEEEEEGHHGGGGGIIIIIGGIIIIIGGGo",".ooEEEEEEEJJJJJJoMMoooooIIIIINNIIIIIooo.","oEEJJJJJJJJUUUUUooo....oGGGGGVVGGGGGo...","oJJJUUUUUUUoooXo........oooooooooooo....","oJJJooooooo...o.........................","oUUUo...................................",".ooo...................................."],"back":["...............oooooooooooooooooooooooo.","..........oooooAACCAAAAAAAAAAAAAAAAAAAAo","...oooooooEEEEEEGHHIIIIIGGIIIIIGGGGGGGGo",".ooEEEEEEEJJJJJJoMMIIIIINNIIIIIoooooooo.","oEEJJJJJJJJUUUUUoooGGGGGVVGGGGGo........","oJJJUUUUUUUoooXo...oooooooooooo.........","oJJJooooooo...o.........................","oUUUo...................................",".ooo...................................."],"mid":["...............oooooooooooooooooooooooo.","..........oooooAACCAAAAAAAAAAAAAAAAAAAAo","...oooooooEEEEEEGHHIIIIIGGIIIIIGGGGGGGGo",".ooEEEEEEEJJJJJJoMMIIIIINNIIIIIoooooooo.","oEEJJJJJJJJUUUUUoooGGGGGVVGGGGGo........","oJJJUUUUUUUoooXo...oooooooooooo.........","oJJJooooooo...o.........................","oUUUo...................................",".ooo...................................."],"pal":{"b":"#2b2e34","o":"#141519","A":"#aeb7bc","C":"#989ea6","E":"#a86c3a","G":"#5a636a","H":"#757b84","I":"#808a91","J":"#7f4f2b","M":"#535861","N":"#d6cfb4","U":"#5c3820","V":"#8b8365","X":"#45484e"},"grip":[10.5,5.5],"muzzle":[39,2],"port":[16,2],"magwell":[18,3],"support":[18,0]},
    "pipepump": {"rows":["........................................x.","............ooooooooooooooooooooooooooooo.","....ooooooooAAAAAAAACCCCCCCCCCCCCCCCEECCCo",".oooGGGEEGGGHHHHHpHHIIIIIIIIIIIIIIIIJJIIIo","oGGGMMMJJMMMNNNNNANNUUUUUVVVVVVUUUUUXXooo.","oMMMMYYXXYYYooZooooooooooaaaaaaooooooo....","oMMMMooooooo..o.........occcccco..........","oMMMMo...................oooooo...........","oYYYYo....................................",".oooo....................................."],"back":["........................................x.","............ooooooooooooooooooooooooooooo.","....ooooooooAAAAAAAACCCCCCCCCCCCCCCCEECCCo",".oooGGGEEGGGHHHHHpHHIIIIIIIIIIIIIIIIJJIIIo","oGGGMMMJJMMMNNNNNANNUVVVVVVUUUUUUUUUXXooo.","oMMMMYYXXYYYooZooooooaaaaaaooooooooooo....","oMMMMooooooo..o.....occcccco..............","oMMMMo...............oooooo...............","oYYYYo....................................",".oooo....................................."],"mid":["........................................x.","............ooooooooooooooooooooooooooooo.","....ooooooooAAAAAAAACCCCCCCCCCCCCCCCEECCCo",".oooGGGEEGGGHHHHHpHHIIIIIIIIIIIIIIIIJJIIIo","oGGGMMMJJMMMNNNNNANNUVVVVVVUUUUUUUUUXXooo.","oMMMMYYXXYYYooZooooooaaaaaaooooooooooo....","oMMMMooooooo..o.....occcccco..............","oMMMMo...............oooooo...............","oYYYYo....................................",".oooo....................................."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#6f93b0","C":"#aeb7bc","E":"#989ea6","G":"#bd8a4e","H":"#4c6d8a","I":"#5a636a","J":"#757b84","M":"#946336","N":"#354d63","U":"#b87145","V":"#a86c3a","X":"#535861","Y":"#6b4526","Z":"#45484e","a":"#7f4f2b","c":"#5c3820"},"grip":[11.5,5.5],"muzzle":[41,3],"port":[18,3],"magwell":[17,5],"support":[15.5,0.5]},
    "triplebarrel": {"rows":["....................................","...........oooooooooooooooooooooooo.","..........oAACCCCEEEEEEEGGEEEEEGEEEo","...........ooHHHHIIIIIIIJJIIIIIJIIIo","....oooooooooHHHHoooooooJJoooooJooo.",".oooMMMMMMMMMHHHHEEEEEEEJJEEEEEJEEEo","oMMMNNNNNNNNNHHHHUUUUUUUJJUUUUUJUUIo","oNNNNVVVVVVVVXXXXIIIIIIIYYIIIIIYIIo.","oNNNNoooooooAAooooMMMMMMMMoooooooo..","oNNNNo......oo....oooooooo..........","oVVVVo..............................",".oooo..............................."],"back":["..........oo........................",".........oAAooooooooooooooooooooooo.","..........oooCCCCEEEEEEEGGEEEEEGEEEo","............oHHHHIIIIIIIJJIIIIIJIIIo","....oooooooooHHHHoooooooJJoooooJooo.",".oooMMMMMMMMMHHHHEEEEEEEJJEEEEEJEEEo","oMMMNNNNNNNNNHHHHUUUUUUUJJUUUUUJUUIo","oNNNNVVVVVVVVXXXXIIIIIIIYYIIIIIYIIo.","oNNNNoooooooAAooooMMMMMMMMoooooooo..","oNNNNo......oo....oooooooo..........","oVVVVo..............................",".oooo..............................."],"mid":["..........oo........................",".........oAAooooooooooooooooooooooo.","..........oooCCCCEEEEEEEGGEEEEEGEEEo","............oHHHHIIIIIIIJJIIIIIJIIIo","....oooooooooHHHHoooooooJJoooooJooo.",".oooMMMMMMMMMHHHHEEEEEEEJJEEEEEJEEEo","oMMMNNNNNNNNNHHHHUUUUUUUJJUUUUUJUUIo","oNNNNVVVVVVVVXXXXIIIIIIIYYIIIIIYIIo.","oNNNNoooooooAAooooMMMMMMMMoooooooo..","oNNNNo......oo....oooooooo..........","oVVVVo..............................",".oooo..............................."],"pal":{"b":"#2b2e34","o":"#141519","A":"#45484e","C":"#b87145","E":"#aeb7bc","G":"#d6cfb4","H":"#8f5030","I":"#5a636a","J":"#b1a988","M":"#a86c3a","N":"#7f4f2b","U":"#808a91","V":"#5c3820","X":"#65371f","Y":"#8b8365"},"grip":[10,7.5],"muzzle":[35,5],"port":[15,5],"magwell":[16,5],"support":[12,0.5]},
    "blunderbuss": {"rows":["............oo.................ooo.","...........oAAo.............oooCCCo","...........oEEooooooooooooooCCCGGHo","............oIIIICCCCJJCCCCCGGGGGpo","....oooooooooMMMMHGGGNNGGGGGGGGGGpo",".oooUUUUUUUUUVVVVUHHHNNHHHHHGGGGGpo","oUUUXXXXXXXXXUUUUXoooYYoooooHHHGGCo","oXXXXXZZZZZZZZZZZZo..oo.....oooHHHo","oXXXXXooooooooAAoo.............ooo.","oXXXXXo.......oo...................","oZZZZZo............................",".ooooo............................."],"back":["...............................ooo.","...........oo...............oooCCCo","..........oAAoooooooooooooooCCCGGHo","...........ooIIIICCCCJJCCCCCGGGGGpo","....oooooooooMMMMHGGGNNGGGGGGGGGGpo",".oooUUUUUUUUUVVVVUHHHNNHHHHHGGGGGpo","oUUUXXXXXXXXXUUUUXoooYYoooooHHHGGCo","oXXXXXZZZZZZZZZZZZo..oo.....oooHHHo","oXXXXXooooooooAAoo.............ooo.","oXXXXXo.......oo...................","oZZZZZo............................",".ooooo............................."],"mid":["...............................ooo.","...........oo...............oooCCCo","..........oAAoooooooooooooooCCCGGHo","...........ooIIIICCCCJJCCCCCGGGGGpo","....oooooooooMMMMHGGGNNGGGGGGGGGGpo",".oooUUUUUUUUUVVVVUHHHNNHHHHHGGGGGpo","oUUUXXXXXXXXXUUUUXoooYYoooooHHHGGCo","oXXXXXZZZZZZZZZZZZo..oo.....oooHHHo","oXXXXXooooooooAAoo.............ooo.","oXXXXXo.......oo...................","oZZZZZo............................",".ooooo............................."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#45484e","C":"#d6a24a","E":"#202226","G":"#b07c2c","H":"#7e561c","I":"#b87145","J":"#d6cfb4","M":"#8f5030","N":"#b1a988","U":"#a86c3a","V":"#65371f","X":"#7f4f2b","Y":"#8b8365","Z":"#5c3820"},"grip":[11,7.5],"muzzle":[34,4.5],"port":[15,3],"magwell":[16,4],"support":[10,0]},
    "drumshotgun": {"rows":["..............oooooooo.............",".............oAAAAAAAAo............",".............oCCCCCCCCo............","..........ooooEEGEEGEEoooooooooooo.","...oooooooHHHHEEpGGpEEIIIIIJIIIIIIo",".ooMMMMMMMMNNNEECUUCEEVVVVVXVVVVVVo","oMMYYYYYYYYNNNEEGZZGEEaaaaacaaaaaao","oYYYdddddddfffEEpCCpEEooMMMMMMoooo.","oYYYooooooUUUoEECEECEEooddddddo....","oYYYo....ogggoGGGGGGGGo.oooooo.....","odddo....oZZZooooooooo.............",".ooo......ooo......................"],"back":["..............oooooooo.............",".............oAAAAAAAAo............",".............oCCCCCCCCo............","..........ooooEEGEEGEEoooooooooooo.","...oooooooHHHHEEpGGpEEIIIIIJIIIIIIo",".ooMMMMMMMMNNNEECUUCEEVVVVVXVVVVVVo","oMMYYYYYYYYNNNEEGZZGEEaaaaacaaaaaao","oYYYdddddddfffEEpCCpEEooMMMMMMoooo.","oYYYooooooUUUoEECEECEEooddddddo....","oYYYo....ogggoGGGGGGGGo.oooooo.....","odddo....oZZZooooooooo.............",".ooo......ooo......................"],"mid":["..............oooooooo.............",".............oAAAAAAAAo............",".............oCCCCCCCCo............","..........ooooEEGEEGEEoooooooooooo.","...oooooooHHHHEEpGGpEEIIIIIJIIIIIIo",".ooMMMMMMMMNNNEECUUCEEVVVVVXVVVVVVo","oMMYYYYYYYYNNNEEGZZGEEaaaaacaaaaaao","oYYYdddddddfffEEpCCpEEooMMMMMMoooo.","oYYYooooooUUUoEECEECEEooddddddo....","oYYYo....ogggoGGGGGGGGo.oooooo.....","odddo....oZZZooooooooo.............",".ooo......ooo......................"],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#6f93b0","C":"#e3e6ea","E":"#adb3bb","G":"#7f858e","H":"#b87145","I":"#aeb7bc","J":"#989ea6","M":"#a86c3a","N":"#8f5030","U":"#45484e","V":"#808a91","X":"#757b84","Y":"#7f4f2b","Z":"#202226","a":"#5a636a","c":"#535861","d":"#5c3820","f":"#65371f","g":"#2e3136"},"grip":[11,9.5],"muzzle":[34,5.5],"port":[18,5],"magwell":[18,10],"support":[15,-1]},
    "piperifle": {"rows":["................o..........................k.","...............oxooooooooooooooooooooooooooo.","........oooooooAAACCCEEEGGEEEHEEEEEEEEEEEEEEo","...oooooIIIIIIIIIIIIIIIIJJIIIMNNNNNNNNNNNNNNo",".ooIIIIIUUVVVVVVVVVVVVVVXXVVVYoooooooooooooo.","oIIUUUUUUUooooZZoooooooooooooo...............","oUUUVVVVVVo...oo.............................","oUUUoooooo...................................","oVVVo........................................",".ooo........................................."],"back":[".............o.............................k.","............oxo..ooooooooooooooooooooooooooo.","........ooooAAAooCCCCEEEGGEEEHEEEEEEEEEEEEEEo","...oooooIIIIIIIIIIIIIIIIJJIIIMNNNNNNNNNNNNNNo",".ooIIIIIUUVVVVVVVVVVVVVVXXVVVYoooooooooooooo.","oIIUUUUUUUooooZZoooooooooooooo...............","oUUUVVVVVVo...oo.............................","oUUUoooooo...................................","oVVVo........................................",".ooo........................................."],"mid":[".............o.............................k.","............oxo..ooooooooooooooooooooooooooo.","........ooooAAAooCCCCEEEGGEEEHEEEEEEEEEEEEEEo","...oooooIIIIIIIIIIIIIIIIJJIIIMNNNNNNNNNNNNNNo",".ooIIIIIUUVVVVVVVVVVVVVVXXVVVYoooooooooooooo.","oIIUUUUUUUooooZZoooooooooooooo...............","oUUUVVVVVVo...oo.............................","oUUUoooooo...................................","oVVVo........................................",".ooo........................................."],"pal":{"x":"#d7dbe0","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#b87145","E":"#aeb7bc","G":"#d6cfb4","H":"#989ea6","I":"#bd8a4e","J":"#b1a988","M":"#757b84","N":"#5a636a","U":"#946336","V":"#6b4526","X":"#8b8365","Y":"#535861","Z":"#45484e"},"grip":[11.5,5.5],"muzzle":[44,3],"port":[19,3],"magwell":[19,3],"support":[12,0]},
    "scrapcarbine": {"rows":["...............oo.................o....",".ooooooooooooooAAoooooxooooooo...oCo...","oEEEEEEEEEEGGGHHHHHHHHHIIIIIIIooooJooo.","oMMMNNNNNNNUUUVVVVppVVVXXXXXXXCCCCYCCCo","oMMMoooooooZZZaaaaHHaaacccccccoooooooo.","oMMMo......odddooodddooooooooo.........","oNNNo......offfo.ogggo.................",".ooo.......offfo.ohhho.................","...........ogggo.odddo.................","............ooo..ogggo.................","..................ooo.................."],"back":[".............oo...................o....",".ooooooooooooAAoooooooxooooooo...oCo...","oEEEEEEEEEEGGGHHHHHHHHHIIIIIIIooooJooo.","oMMMNNNNNNNUUUVVVVppVVVXXXXXXXCCCCYCCCo","oMMMoooooooZZZaaaaHHaaacccccccoooooooo.","oMMMo......odddooodddooooooooo.........","oNNNo......offfo.ogggo.................",".ooo.......offfo.ohhho.................","...........ogggo.odddo.................","............ooo..ogggo.................","..................ooo.................."],"mid":[".............oo...................o....",".ooooooooooooAAoooooooxooooooo...oCo...","oEEEEEEEEEEGGGHHHHHHHHHIIIIIIIooooJooo.","oMMMNNNNNNNUUUVVVVppVVVXXXXXXXCCCCYCCCo","oMMMoooooooZZZaaaaHHaaacccccccoooooooo.","oMMMo......odddooodddooooooooo.........","oNNNo......offfo.ogggo.................",".ooo.......offfo.ohhho.................","...........ogggo.odddo.................","............ooo..ogggo.................","..................ooo.................."],"pal":{"p":"#0b0c0e","x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#e3e6ea","C":"#aeb7bc","E":"#bd8a4e","G":"#b87145","H":"#6f93b0","I":"#a86c3a","J":"#808a91","M":"#946336","N":"#6b4526","U":"#8f5030","V":"#4c6d8a","X":"#7f4f2b","Y":"#5a636a","Z":"#65371f","a":"#354d63","c":"#5c3820","d":"#45484e","f":"#2e3136","g":"#202226","h":"#989ea6"},"grip":[13,7],"muzzle":[38,3.5],"port":[19,3],"magwell":[19.5,8.5],"support":[13,-1]},
    "plankrifle": {"rows":[".................o.......................k.","................oxoooooooooooooooooooooooo.",".oooooooooooooooAAAACCCCCCCEECCCCGCCCCCCCCo","oHHHHHHHHHHHHHHHHHHHHHHHHHHIIHHHHJHHoooooo.","oMMMMMMNNMMNMMNNNNNNNNNNNNNUUNNNNVNNo......","oMMMMMMooNNXNNooXXXooooooooooooooooo.......","oMMMMMMo.ooooo..ooo........................","oNNNNNNo...................................",".oooooo...................................."],"back":["..............o..........................k.",".............oxoo...oooooooooooooooooooooo.",".ooooooooooooAAAAoooCCCCCCCEECCCCGCCCCCCCCo","oHHHHHHHHHHHHHHHHHHHHHHHHHHIIHHHHJHHoooooo.","oMMMMMMNNMMNMMNNNNNNNNNNNNNUUNNNNVNNo......","oMMMMMMooNNXNNooXXXooooooooooooooooo.......","oMMMMMMo.ooooo..ooo........................","oNNNNNNo...................................",".oooooo...................................."],"mid":["..............o..........................k.",".............oxoo...oooooooooooooooooooooo.",".ooooooooooooAAAAoooCCCCCCCEECCCCGCCCCCCCCo","oHHHHHHHHHHHHHHHHHHHHHHHHHHIIHHHHJHHoooooo.","oMMMMMMNNMMNMMNNNNNNNNNNNNNUUNNNNVNNo......","oMMMMMMooNNXNNooXXXooooooooooooooooo.......","oMMMMMMo.ooooo..ooo........................","oNNNNNNo...................................",".oooooo...................................."],"pal":{"x":"#d7dbe0","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#7a808a","C":"#aeb7bc","E":"#d6cfb4","G":"#b87145","H":"#a86c3a","I":"#b1a988","J":"#8f5030","M":"#7f4f2b","N":"#5c3820","U":"#8b8365","V":"#65371f","X":"#45484e"},"grip":[9,5],"muzzle":[42,2.5],"port":[19,2.5],"magwell":[18,4],"support":[15,0]},
    "patchwork": {"rows":["...............oo......oooooo...o...","...ooooooooooooAAooooooCCCCCCo.oEo..",".ooGGGHHGGIIIIIIIIIIJJJJJoooooooMoo.","oNNNUUVVUUXXXXXXppXXYYYYYCCCCCCCCCCo","oZZZaaccaaddddddIIddfffffoooooooooo.","oZZZoooooooGGooooEEEooooo...........","ogggo.....oUUo..oMMMo...............",".ooo......oUUo...oHHHo..............","..........oaao...oEEEo..............","...........oo.....oMMEo.............","...................ooo.............."],"back":["............oo.........oooooo...o...","...oooooooooAAoooooooooCCCCCCo.oEo..",".ooGGGHHGGIIIIIIIIIIJJJJJoooooooMoo.","oNNNUUVVUUXXXXXXppXXYYYYYCCCCCCCCCCo","oZZZaaccaaddddddIIddfffffoooooooooo.","oZZZoooooooGGooooEEEooooo...........","ogggo.....oUUo..oMMMo...............",".ooo......oUUo...oHHHo..............","..........oaao...oEEEo..............","...........oo.....oMMEo.............","...................ooo.............."],"mid":["............oo.........oooooo...o...","...oooooooooAAoooooooooCCCCCCo.oEo..",".ooGGGHHGGIIIIIIIIIIJJJJJoooooooMoo.","oNNNUUVVUUXXXXXXppXXYYYYYCCCCCCCCCCo","oZZZaaccaaddddddIIddfffffoooooooooo.","oZZZoooooooGGooooEEEooooo...........","ogggo.....oUUo..oMMMo...............",".ooo......oUUo...oHHHo..............","..........oaao...oEEEo..............","...........oo.....oMMEo.............","...................ooo.............."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#e3e6ea","C":"#aeb7bc","E":"#45484e","G":"#a86c3a","H":"#989ea6","I":"#b87145","J":"#6f93b0","M":"#202226","N":"#c9483c","U":"#7f4f2b","V":"#757b84","X":"#8f5030","Y":"#4c6d8a","Z":"#a02f28","a":"#5c3820","c":"#535861","d":"#65371f","f":"#354d63","g":"#6e1e1b"},"grip":[11.5,7],"muzzle":[35,3.5],"port":[17,2.5],"magwell":[19,7.5],"support":[11,-1]},
    "leverrifle": {"rows":[".....................................k.","...........ooooooooooooooooooooooooooo.","....oooooooAAAAAAACCCCCCCCCCCCCECCCCCCo",".oooGGGGGGGHHHHpHHIIIIIIIIIIIIIJIIIIIIo","oGGGMMMMMMMNNNNANNAAAGGGGGGGAAAUAAAooo.","oMMMMVVVVVVXXXXooooooVVVVVVVooooooo....","oMMMMoooooXoooo......ooooooo...........","oVVVVo...oYXXXXo.......................",".oooo.....ooooo........................",".......................................","......................................."],"back":[".....................................k.","...........ooooooooooooooooooooooooooo.","....oooooooAAAAAAACCCCCCCCCCCCCECCCCCCo",".oooGGGGGGGHHHHpHHIIIIIIIIIIIIIJIIIIIIo","oGGGMMMMMMMNNNNANNAAAGGGGGGGAAAUAAAooo.","oMMMMVVVVVVXXXXooooooVVVVVVVooooooo....","oMMMMoooooooooo......ooooooo...........","oVVVVo.....oXo.........................",".oooo......oZoooo......................","...........oYXXXXo.....................","............ooooo......................"],"mid":[".....................................k.","...........ooooooooooooooooooooooooooo.","....oooooooAAAAAAACCCCCCCCCCCCCECCCCCCo",".oooGGGGGGGHHHHpHHIIIIIIIIIIIIIJIIIIIIo","oGGGMMMMMMMNNNNANNAAAGGGGGGGAAAUAAAooo.","oMMMMVVVVVVXXXXooooooVVVVVVVooooooo....","oMMMMoooooooooo......ooooooo...........","oVVVVo.....oXo.........................",".oooo......oZoooo......................","...........oYXXXXo.....................","............ooooo......................"],"pal":{"p":"#0b0c0e","k":"#1c1d22","b":"#2b2e34","o":"#141519","A":"#d6a24a","C":"#aeb7bc","E":"#989ea6","G":"#a86c3a","H":"#b07c2c","I":"#5a636a","J":"#757b84","M":"#7f4f2b","N":"#7e561c","U":"#535861","V":"#5c3820","X":"#45484e","Y":"#202226","Z":"#2e3136"},"grip":[10,5.5],"muzzle":[38,3],"port":[15,2.5],"magwell":[16,3.5],"support":[14,-0.5]},
    "longpipe": {"rows":[".................ooooooooo............................","................oAAAAAAAAqo...........................","................oCCCCCCCCqo...........................","..............ooooEoooooEoooooooooooooooooooooooooooo.",".oooooooooooooGGGHHHHHHHHHIHHHHHHJJHHHHHHHHHHHHHHHHHHo","oMMMMMMMMMMMMMMMMMMMMMMMMoNoooooooooooooooooooooooooo.","oUUUUVVVVVVVVVVVVVVVVVVVVoo...........................","oUUUUoooooooEEooooooooooo.............................","oUUUUo......oo........................................","oVVVVo................................................",".oooo................................................."],"back":[".................ooooooooo............................","................oAAAAAAAAqo...........................","................oCCCCCCCCqo...........................","...........ooo...oEoooooEoooooooooooooooooooooooooooo.",".ooooooooooGGGoooHHHHHHHHHIHHHHHHJJHHHHHHHHHHHHHHHHHHo","oMMMMMMMMMMMMMMMMMMMMMMMMoNoooooooooooooooooooooooooo.","oUUUUVVVVVVVVVVVVVVVVVVVVoo...........................","oUUUUoooooooEEooooooooooo.............................","oUUUUo......oo........................................","oVVVVo................................................",".oooo................................................."],"mid":[".................ooooooooo............................","................oAAAAAAAAqo...........................","................oCCCCCCCCqo...........................","...........ooo...oEoooooEoooooooooooooooooooooooooooo.",".ooooooooooGGGoooHHHHHHHHHIHHHHHHJJHHHHHHHHHHHHHHHHHHo","oMMMMMMMMMMMMMMMMMMMMMMMMoNoooooooooooooooooooooooooo.","oUUUUVVVVVVVVVVVVVVVVVVVVoo...........................","oUUUUoooooooEEooooooooooo.............................","oUUUUo......oo........................................","oVVVVo................................................",".oooo................................................."],"pal":{"q":"#5aa8d6","b":"#2b2e34","o":"#141519","A":"#d6a24a","C":"#7e561c","E":"#45484e","G":"#7a808a","H":"#aeb7bc","I":"#b87145","J":"#989ea6","M":"#a86c3a","N":"#65371f","U":"#7f4f2b","V":"#5c3820"},"grip":[10,7],"muzzle":[53,4.5],"port":[18,4.5],"magwell":[18,5],"support":[12,-0.5]},
    "giantkiller": {"rows":["................oooooooo...............................","...............oAAAAAAAqo..............................","...............oCCCCCCCAo..............................","..............oooEooooEo..........................oooo.",".ooooo.......oGGGHHGGGGGooooooooooooooooooooooooooIIIIo","oJJJJJooooooooMNNGGNMNNNUUUUUUVVUUUUUUUUUUUUUUUUUUXXXXo","oYYYYYJJJJJJJJJNNNNNpNNNZZZZZZaaZZZZZZZZZZZZZZZZZZXXXXo","occcccdddddddddNNNNNGNNNffffffggffffffZffZffffffffXXXXo","oJJJJJhhhhhhhhhMMMMMMMMMooooooooooooooZooZooooooooiiiio","odddddooooooooEEEooooooo.............oZooZo.......oooo.","odddddo......ojjjo...................oZooZo............","ohhhhho......olllo...................oZooZo............",".ooooo........ooo....................ofoofo............","......................................o..o............."],"back":["................oooooooo...............................","...............oAAAAAAAqo..............................","..............ooCCCCCCCAo..............................",".............oHHoEooooEo..........................oooo.",".ooooo.......oGGGGGGGGGGooooooooooooooooooooooooooIIIIo","oJJJJJooooooooMNNNNNMNNNUUUUUUVVUUUUUUUUUUUUUUUUUUXXXXo","oYYYYYJJJJJJJJJNNNNNpNNNZZZZZZaaZZZZZZZZZZZZZZZZZZXXXXo","occcccdddddddddNNNNNGNNNffffffggffffffZffZffffffffXXXXo","oJJJJJhhhhhhhhhMMMMMMMMMooooooooooooooZooZooooooooiiiio","odddddooooooooEEEooooooo.............oZooZo.......oooo.","odddddo......ojjjo...................oZooZo............","ohhhhho......olllo...................oZooZo............",".ooooo........ooo....................ofoofo............","......................................o..o............."],"mid":["................oooooooo...............................","...............oAAAAAAAqo..............................","..............ooCCCCCCCAo..............................",".............oHHoEooooEo..........................oooo.",".ooooo.......oGGGGGGGGGGooooooooooooooooooooooooooIIIIo","oJJJJJooooooooMNNNNNMNNNUUUUUUVVUUUUUUUUUUUUUUUUUUXXXXo","oYYYYYJJJJJJJJJNNNNNpNNNZZZZZZaaZZZZZZZZZZZZZZZZZZXXXXo","occcccdddddddddNNNNNGNNNffffffggffffffZffZffffffffXXXXo","oJJJJJhhhhhhhhhMMMMMMMMMooooooooooooooZooZooooooooiiiio","odddddooooooooEEEooooooo.............oZooZo.......oooo.","odddddo......ojjjo...................oZooZo............","ohhhhho......olllo...................oZooZo............",".ooooo........ooo....................ofoofo............","......................................o..o............."],"pal":{"p":"#0b0c0e","q":"#5aa8d6","b":"#2b2e34","o":"#141519","A":"#d6a24a","C":"#7e561c","E":"#45484e","G":"#c9483c","H":"#7a808a","I":"#b87145","J":"#a86c3a","M":"#6e1e1b","N":"#a02f28","U":"#aeb7bc","V":"#989ea6","X":"#8f5030","Y":"#d6cfb4","Z":"#808a91","a":"#757b84","c":"#8b8365","d":"#7f4f2b","f":"#5a636a","g":"#535861","h":"#5c3820","i":"#65371f","j":"#2e3136","l":"#202226"},"grip":[15,10],"muzzle":[54,6.5],"port":[20,6],"magwell":[20,7],"support":[14,-1]},
    "pipelauncher": {"rows":["............................ooo.","..........ooooooooooooooooooAAAo",".........oCCEEEEEGGEEEHEEEEEIIJo","....ooooooMMNUUUUVVUUUXUUUUUIIpo",".oooYYYYYYYYYUUUUVVUUUXUUUUUIIpo","oYYYZZZZZZZZZUUUUVVUUUXUUUUUIIpo","oZZZZaaaaaaaaUUUUVVUUUXUUUUUIIpo","oZZZZoooooooENNNNccNNNdNNNNNIIAo","oZZZZo......oCCCooooooYYYoooJJJo","oaaaao......offfo....oZZZo..ooo.",".oooo.......oMMMo....oaaao......",".............ooo......ooo......."],"back":["........oo..................ooo.",".......oCCo.ooooooooooooooooAAAo",".......oMMooEEEEEGGEEEHEEEEEIIJo","....ooooooooNUUUUVVUUUXUUUUUIIpo",".oooYYYYYYYYYUUUUVVUUUXUUUUUIIpo","oYYYZZZZZZZZZUUUUVVUUUXUUUUUIIpo","oZZZZaaaaaaaaUUUUVVUUUXUUUUUIIpo","oZZZZoooooooENNNNccNNNdNNNNNIIAo","oZZZZo......oCCCooooooYYYoooJJJo","oaaaao......offfo....oZZZo..ooo.",".oooo.......oMMMo....oaaao......",".............ooo......ooo......."],"mid":["........oo..................ooo.",".......oCCo.ooooooooooooooooAAAo",".......oMMooEEEEEGGEEEHEEEEEIIJo","....ooooooooNUUUUVVUUUXUUUUUIIpo",".oooYYYYYYYYYUUUUVVUUUXUUUUUIIpo","oYYYZZZZZZZZZUUUUVVUUUXUUUUUIIpo","oZZZZaaaaaaaaUUUUVVUUUXUUUUUIIpo","oZZZZoooooooENNNNccNNNdNNNNNIIAo","oZZZZo......oCCCooooooYYYoooJJJo","oaaaao......offfo....oZZZo..ooo.",".oooo.......oMMMo....oaaao......",".............ooo......ooo......."],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#b87145","C":"#45484e","E":"#aeb7bc","G":"#989ea6","H":"#c9483c","I":"#8f5030","J":"#65371f","M":"#202226","N":"#5a636a","U":"#808a91","V":"#757b84","X":"#a02f28","Y":"#a86c3a","Z":"#7f4f2b","a":"#5c3820","c":"#535861","d":"#6e1e1b","f":"#2e3136"},"grip":[14,9.5],"muzzle":[31,5],"port":[13,3],"magwell":[14,5],"support":[9,0]},
    "nailgun": {"rows":["..........oo.....",".oooooooooAAo....","oCCEEEGEEEEEEooo.","oHHIIIJIIIIIIMMpo","oHHIIIJIIIIIINNMo","oUUIIIVXXXXXXooo.",".ooIIIooGGooo....","..oIIIooJJo......","..oIIIooJJo......","..oXXXooJJo......","..oCCCCCVVo......","..oUUUUUCo.......","...oooooo........"],"back":["..........oo.....",".oooooooooAAo....","oCCEEEGEEEEEEooo.","oHHIIIJIIIIIIMMpo","oHHIIIJIIIIIINNMo","oUUIIIVXXXXXXooo.",".ooIIIooGGooo....","..oIIIooJJo......","..oIIIooJJo......","..oXXXooJJo......","..oCCCCCVVo......","..oUUUUUCo.......","...oooooo........"],"mid":["..........oo.....",".oooooooooAAo....","oCCEEEGEEEEEEooo.","oHHIIIJIIIIIIMMpo","oHHIIIJIIIIIINNMo","oUUIIIVXXXXXXooo.",".ooIIIooGGooo....","..oIIIooJJo......","..oIIIooJJo......","..oXXXooJJo......","..oCCCCCVVo......","..oUUUUUCo.......","...oooooo........"],"pal":{"p":"#0b0c0e","b":"#2b2e34","o":"#141519","A":"#c9483c","C":"#45484e","E":"#d6a24a","G":"#989ea6","H":"#2e3136","I":"#b07c2c","J":"#757b84","M":"#e3e6ea","N":"#7f858e","U":"#202226","V":"#535861","X":"#7e561c"},"grip":[4.5,8],"muzzle":[16,4],"port":[12,3],"magwell":[9,10],"support":[4,-3]},
    "crossbow": {"rows":[".........................oo....","........................oAAo...",".......................oxCEo...","......................o.ooEAo..",".....................oxo.oEEo..","....................o.o..oEEo..","..................ooxo...oEEo..",".................oxoooooooCCoo.","...ooooooooooooooGGGGGGGGGGGGxo",".ooHHHHHHHHHHHHHHHHHHHHHHHAAIIo","oHHJJJMMMMMMMMMMMMMMMMMMMMEENNo","oJJJJJoooooooUUoooooooooooEEVVo","oJJJJJo......oo..oxoo....oEEoo.","oMMMMMo...........ooxo...oEEo..",".ooooo..............o.o..oEEo..",".....................oxo.oECo..","......................o.oAEo...",".......................oxCCo...","........................ooo...."],"back":[".........................oo....","........................oAAo...",".......................oxCEo...",".......................oxoEAo..",".......................oxoEEo..",".......................oxoEEo..",".......................oxoEEo..",".................o.....oxoEEoo.","...ooooooooooooooXooooooxoEEIIo",".ooHHHHHHHHHHHHHHHHHHHHHxHEENNo","oHHJJJMMMMMMMMMMMMMMMMMMxMEENNo","oJJJJJoooooooUUoooooooooxoEEVVo","oJJJJJo......oo........oxoEEoo.","oMMMMMo................oxoEEo..",".ooooo.................oxoEEo..",".......................oxoECo..",".......................oxAEo...",".......................oxCCo...","........................ooo...."],"mid":[".........................oo....","........................oAAo...",".......................oxCEo...",".......................oxoEAo..",".......................oxoEEo..",".......................oxoEEo..",".......................oxoEEo..",".................o.....oxoEEoo.","...ooooooooooooooXooooooxoEEIIo",".ooHHHHHHHHHHHHHHHHHHHHHxHEENNo","oHHJJJMMMMMMMMMMMMMMMMMMxMEENNo","oJJJJJoooooooUUoooooooooxoEEVVo","oJJJJJo......oo........oxoEEoo.","oMMMMMo................oxoEEo..",".ooooo.................oxoEEo..",".......................oxoECo..",".......................oxAEo...",".......................oxCCo...","........................ooo...."],"pal":{"x":"#d7dbe0","b":"#2b2e34","o":"#141519","A":"#cfa86a","C":"#74532a","E":"#a67c42","G":"#bd8a4e","H":"#a86c3a","I":"#aeb7bc","J":"#7f4f2b","M":"#5c3820","N":"#808a91","U":"#45484e","V":"#5a636a","X":"#d6cfb4"},"grip":[11,11],"muzzle":[30,8.5],"port":[19,8],"magwell":[19,8.5],"support":[9,0]}
  };

  // ---------------------------------------------------------------- the guns, from their real numbers
  // Each gun below is its real calibre, muzzle velocity (m/s), rate of fire (rounds a minute), capacity, weight (kg),
  // fire modes and feed; the game numbers come from those. 1 tile = 16 px = 1 m, so a bullet's speed is m/s x 16.
  //   modes:  semi | auto | burst2 | burst3 (rounds a pull) | pump | bolt (work the action after each shot) |
  //           single | both (a double barrel: one barrel a pull, or both at once)
  //   feed:   mag (detachable magazine item), clip (en-bloc clip item, thrown out empty), tube (shells one by one),
  //           internal (rounds one by one, bolt open), cylinder (a revolver: speedloader or round by round),
  //           break (a double barrel: open, shells in, close)
  //   open: fires from an open bolt (nothing waits in the chamber, so no +1)
  // energy (J) gives the damage; recoil (0..1, felt recoil of the gun as a whole) gives kick, climb and bloom.
  const CAL = {
    '9mm':      {name: '9×19mm', short: '9×19mm', e: 500, knock: 80, pierce: [1, 0.4], wall: [0, 0], rico: 0.35, casing: 'brass', shake: 0.3, ammo: 'ammo9'},
    '.45 ACP':  {name: '.45 ACP', short: '.45 ACP', e: 560, knock: 95, pierce: [0, 0.3], wall: [0, 0], rico: 0.35, casing: 'brass', shake: 0.34, ammo: 'ammo45'},
    '.44 Mag':  {name: '.44 Magnum', short: '.44 Mag', e: 1600, knock: 170, pierce: [2, 0.6], wall: [0, 0], rico: 0.3, casing: 'big', shake: 0.55, ammo: 'ammo44'},
    '.50 AE':   {name: '.50 Action Express', short: '.50 AE', e: 2200, knock: 210, pierce: [2, 0.65], wall: [0, 0], rico: 0.28, casing: 'big', shake: 0.62, ammo: 'ammo50'},
    '12ga':     {name: '12 gauge 00 buck', short: '12 ga 00 buck', e: 300, knock: 45, pierce: [0, 0], wall: [0, 0], rico: 0.25, casing: 'shell', shake: 0.7, ammo: 'shells12'},
    '5.56':     {name: '5.56×45mm NATO', short: '5.56 NATO', e: 1750, knock: 80, pierce: [1, 0.55], wall: [0, 0], rico: 0.22, casing: 'brass', shake: 0.36, ammo: 'ammo556'},
    '7.62x39':  {name: '7.62×39mm', short: '7.62×39', e: 2050, knock: 110, pierce: [2, 0.6], wall: [0, 0], rico: 0.2, casing: 'brass', shake: 0.45, ammo: 'ammo762x39'},
    '7.62x51':  {name: '7.62×51mm NATO', short: '7.62 NATO', e: 3300, knock: 140, pierce: [2, 0.65], wall: [1, 0.4], rico: 0.18, casing: 'big', shake: 0.55, ammo: 'ammo308'},
    '7.62x54R': {name: '7.62×54mmR', short: '7.62×54R', e: 3600, knock: 145, pierce: [2, 0.65], wall: [1, 0.4], rico: 0.18, casing: 'big', shake: 0.58, ammo: 'ammo762x54'},
    '.30-06':   {name: '.30-06 Springfield', short: '.30-06', e: 3700, knock: 150, pierce: [2, 0.65], wall: [1, 0.42], rico: 0.18, casing: 'big', shake: 0.58, ammo: 'ammo3006'},
    '40mm':     {name: '40×46mm', short: '40×46mm', e: 90, knock: 120, pierce: [0, 0], wall: [0, 0], rico: 0, casing: 'none', shake: 0.4, ammo: 'shellhe'},
    '.338 LM':  {name: '.338 Lapua Magnum', short: '.338 Lapua', e: 6800, knock: 200, pierce: [3, 0.75], wall: [1, 0.55], rico: 0.12, casing: 'big', shake: 0.66, ammo: 'ammo338'},
    // not cartridges at all: nails, and bolts for a crossbow
    'nail':     {name: 'Nails', short: 'Nails', e: 170, knock: 45, pierce: [0, 0], wall: [0, 0], rico: 0.25, casing: 'none', shake: 0.1, ammo: 'nails'},
    'xbolt':    {name: 'Crossbow bolts', short: 'Bolts', e: 2300, knock: 120, pierce: [1, 0.55], wall: [0, 0], rico: 0, casing: 'none', shake: 0.12, ammo: 'xbolts'},
  };
  const CAL_SHAKE = Object.fromEntries(Object.entries(CAL).map(([k, c]) => [k, c.shake]));
  // what each kind of gun shares: crosshair, how far the sights let you look, and its accuracy from the hip
  const KIND = {
    pistol:  {stun: [0.08, 0.45], reach: 9, crosshair: 'ticks', look: 1.9, hip: 0.07, move: 0.1, adsMove: 0.03, range: 60, falloff: [20, 0.6], head: 2.4, limb: 0.7, headPop: 0.45},
    smg:     {stun: [0.03, 0.35], reach: 9, crosshair: 'ring', look: 1.8, hip: 0.08, move: 0.085, adsMove: 0.032, range: 100, falloff: [25, 0.55], head: 2.3, limb: 0.7, headPop: 0.3},
    shotgun: {stun: [0.13, 1.4, 0.5, 0.6], reach: 8, crosshair: 'spread', look: 1.5, hip: 0.05, move: 0.07, adsMove: 0.028, range: 40, falloff: [6, 0.3], head: 1.8, limb: 0.8, headPop: 0.35},
    sniper:  {stun: [0.8, 2.2], reach: 46, crosshair: 'scope', look: 3.6, hip: 0.16, move: 0.2, adsMove: 0.07, range: 190, falloff: [100, 0.85], head: 2.6, limb: 0.75, headPop: 0.95},
    launcher: {stun: [0.4, 1.2], reach: 14, crosshair: 'ring', look: 2.4, hip: 0.06, move: 0.08, adsMove: 0.03, range: 26, falloff: [26, 1], head: 1, limb: 1, headPop: 0},
    rifle:   {stun: [0.07, 0.6], reach: 14, crosshair: 'cross', look: 2.5, hip: 0.1, move: 0.13, adsMove: 0.04, range: 160, falloff: [50, 0.75], head: 2.5, limb: 0.7, headPop: 0.6},
  };
  const SPEC = {
    // pistols
    g17:      {name: 'Glock 17', kind: 'pistol', cal: '9mm', v: 375, rpm: 450, cap: 17, feed: 'mag', mag: 'g17mag', modes: ['semi'], w: 0.9, recoil: 0.35, ads: 0.006,
               flash: [6, 1.5, 2, 140], snd: {fire: 'g17fire', equip: 'g17equip', reload: 'g17reload', out: 'pistolmagout'}},
    magnum:   {stun: [0.35, 1.0], name: 'S&W Model 29', kind: 'pistol', cal: '.44 Mag', v: 450, rpm: 150, cap: 6, feed: 'cylinder', speedloader: 'speedloader44', modes: ['semi'], w: 1.4, recoil: 1, ads: 0.005,
               flash: [10, 2.6, 2, 220], crosshair: 'heavy', casing: 'none', snd: {fire: 'magnumfire', equip: 'magnumequip', reload: 'magnumreload', out: 'pistolmagout'}},
    // gas-operated with a rotating bolt, 2 kg, 6 inch barrel, 7 + 1: hits harder than the .44 and you feel all of it
    deagle:   {stun: [0.42, 1.15], name: 'Desert Eagle', kind: 'pistol', cal: '.50 AE', v: 470, rpm: 190, cap: 7, feed: 'mag', mag: 'deaglemag', modes: ['semi'], w: 2.0, recoil: 1.12, ads: 0.0055,
               flash: [11, 3, 3, 230], crosshair: 'heavy', snd: {fire: 'deaglefire', equip: 'deagleequip', reload: 'deaglereload', out: 'pistolmagout'}},
    colt:     {stun: [0.12, 0.55], name: 'Colt M1911A1', kind: 'pistol', cal: '.45 ACP', v: 253, rpm: 380, cap: 7, feed: 'mag', mag: 'coltmag', modes: ['semi'], w: 1.1, recoil: 0.45, ads: 0.006,
               flash: [6, 1.8, 2, 150], snd: {fire: 'coltfire', equip: 'coltequip', reload: 'coltreload', out: 'pistolmagout'}},
    beretta:  {name: 'Beretta 92FS', kind: 'pistol', cal: '9mm', v: 381, rpm: 450, cap: 15, feed: 'mag', mag: 'berettamag', modes: ['semi'], w: 0.95, recoil: 0.32, ads: 0.0055,
               flash: [6, 1.5, 2, 140], snd: {fire: 'berettafire', equip: 'berettaequip', reload: 'berettareload', out: 'pistolmagout'}},
    // submachine guns
    mp5:      {name: 'HK MP5A3', kind: 'smg', cal: '9mm', v: 400, rpm: 800, cap: 30, feed: 'mag', mag: 'mp5mag', modes: ['semi', 'burst3', 'auto'], w: 2.5, recoil: 0.22, ads: 0.011,
               flash: [5, 1.3, 0, 120], snd: {fire: 'mp5fire', equip: 'mp5equip', reload: 'mp5reload', out: 'smgmagout'}},
    uzi:      {name: 'IMI Uzi', kind: 'smg', cal: '9mm', v: 400, rpm: 600, cap: 32, feed: 'mag', mag: 'uzimag', open: true, modes: ['semi', 'auto'], w: 3.5, recoil: 0.24, ads: 0.02,
               flash: [5, 1.4, 0, 125], snd: {fire: 'uzifire', equip: 'uziequip', reload: 'uzireload', out: 'smgmagout'}},
    vector:   {name: 'KRISS Vector', kind: 'smg', cal: '.45 ACP', v: 290, rpm: 1200, cap: 25, feed: 'mag', mag: 'vectormag', modes: ['semi', 'burst2', 'auto'], w: 2.7, recoil: 0.17, ads: 0.012,
               flash: [5, 1.4, 0, 125], snd: {fire: 'krissvectorfire', equip: 'krissvectorequip', reload: 'krissvectorreload', out: 'smgmagout'}},
    thompson: {name: 'Thompson M1928A1', kind: 'smg', cal: '.45 ACP', v: 285, rpm: 700, cap: 50, feed: 'mag', mag: 'thompsondrum', open: true, modes: ['semi', 'auto'], w: 4.9, recoil: 0.3, ads: 0.016,
               flash: [6, 1.8, 2, 140], snd: {fire: 'tommygunfire', equip: 'tommygunequip', reload: 'tommygunreload', out: 'smgmagout'}},
    mac10:    {name: 'MAC-10', kind: 'smg', cal: '.45 ACP', v: 280, rpm: 1090, cap: 30, feed: 'mag', mag: 'mac10mag', open: true, modes: ['semi', 'auto'], w: 2.8, recoil: 0.42, ads: 0.03, hip: 0.1,
               flash: [7, 1.9, 0, 150], snd: {fire: 'mac10fire', equip: 'mac10equip', reload: 'mac10reload', out: 'smgmagout'}},
    // shotguns: nine 00 buckshot pellets a shell; choke = how tight they stay together
    doublebarrel: {stun: [0.15, 1.6, 0.5, 0.6], name: 'Double-barrel shotgun', kind: 'shotgun', cal: '12ga', v: 400, rpm: 400, cap: 2, feed: 'break', modes: ['single', 'both'], w: 3.4, recoil: 0.95, ads: 0.022, choke: 0.045,
               flash: [11, 3, 0, 240], casing: 'none', snd: {fire: 'doublebarrelfire', equip: 'doublebarrelequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    mossberg: {name: 'Mossberg 590A1', kind: 'shotgun', cal: '12ga', v: 400, rpm: 300, cap: 8, feed: 'tube', modes: ['pump'], w: 3.4, recoil: 0.85, ads: 0.026, choke: 0.08,
               flash: [10, 3, 0, 230], cycle: 0.5, snd: {fire: 'mossbergfire', equip: 'mossbergequip', pump: 'mossbergpump', shell: 'shotgunshellin', out: 'shotgunshellin'}},
    benelli:  {stun: [0.12, 1.3, 0.5, 0.6], name: 'Benelli M3 Super 90', kind: 'shotgun', cal: '12ga', v: 400, rpm: 330, cap: 7, feed: 'tube', modes: ['semi', 'pump'], w: 3.3, recoil: 0.75, ads: 0.024, choke: 0.07,
               flash: [10, 3, 0, 230], cycle: 0.5, snd: {fire: 'bennelifire', equip: 'benneliequip', pump: 'bennelipump', shell: 'shotgunshellin', out: 'shotgunshellin'}},
    remington: {name: 'Remington 870', kind: 'shotgun', cal: '12ga', v: 400, rpm: 300, cap: 6, feed: 'tube', modes: ['pump'], w: 3.6, recoil: 0.85, ads: 0.024, choke: 0.065,
               flash: [10, 3, 0, 230], cycle: 0.45, snd: {fire: 'remingtonfire', equip: 'remingtonequip', pump: 'remingtonpump', shell: 'shotgunshellin', out: 'shotgunshellin'}},
    aa12:     {stun: [0.07, 0.9, 0.5, 0.6], name: 'AA-12', kind: 'shotgun', cal: '12ga', v: 350, rpm: 300, cap: 20, feed: 'mag', mag: 'aa12drum', open: true, modes: ['auto'], w: 5.2, recoil: 0.42, ads: 0.03, choke: 0.09,
               flash: [8, 2.6, 0, 210], snd: {fire: 'aa12fire', equip: 'aa12equip', reload: 'aa12reload', out: 'shotgunmagout'}},
    // sniper rifles
    svd:      {stun: [0.6, 1.6], reach: 38, name: 'Dragunov SVD', kind: 'sniper', cal: '7.62x54R', v: 830, rpm: 150, cap: 10, feed: 'mag', mag: 'svdmag', modes: ['semi'], w: 4.3, recoil: 0.55, ads: 0.0018, look: 3.3,
               flash: [5, 1.6, 4, 200], snd: {fire: 'dragunovfire', equip: 'dragunovequip', reload: 'dragunovreload', out: 'snipermagout'}},
    m24:      {stun: [0.85, 2.3], reach: 46, name: 'M24 SWS', kind: 'sniper', cal: '7.62x51', v: 790, rpm: 60, cap: 5, feed: 'internal', modes: ['bolt'], w: 5.5, recoil: 0.62, ads: 0.001,
               flash: [8, 1.8, 4, 220], cycle: 0.95, snd: {fire: 'm24fire', equip: 'm24equip', reload: 'm24reload', bolt: 'sniperbolt', shell: 'shotgunshellin', out: 'sniperbolt'}},
    dsr1:     {stun: [0.85, 2.3], reach: 50, name: 'DSR-1', kind: 'sniper', cal: '7.62x51', v: 820, rpm: 60, cap: 5, feed: 'mag', mag: 'dsrmag', modes: ['bolt'], w: 5.9, recoil: 0.5, ads: 0.0008,
               flash: [6, 1.6, 2, 200], cycle: 0.85, snd: {fire: 'awmfire', fireRate: 1.07, equip: 'awmequip', reload: 'awmreload', bolt: 'sniperbolt', out: 'snipermagout'}},
    awm:      {stun: [1, 2.8], reach: 56, name: 'AI AWM', kind: 'sniper', cal: '.338 LM', v: 936, rpm: 55, cap: 5, feed: 'mag', mag: 'awmmag', modes: ['bolt'], w: 6.9, recoil: 0.8, ads: 0.0008, look: 4,
               flash: [7, 2, 2, 240], cycle: 1.05, snd: {fire: 'awmfire', equip: 'awmequip', reload: 'awmreload', bolt: 'sniperbolt', out: 'snipermagout'}},
    // rifles
    m16:      {name: 'M16A4', kind: 'rifle', cal: '5.56', v: 948, rpm: 800, cap: 30, feed: 'mag', mag: 'm16mag', modes: ['semi', 'burst3'], w: 3.6, recoil: 0.3, ads: 0.0035,
               flash: [5, 1.3, 4, 160], snd: {fire: 'm16fire', equip: 'm16equip', reload: 'm16reload', out: 'riflemagout'}},
    ak47:     {stun: [0.09, 0.65], name: 'AK-47', kind: 'rifle', cal: '7.62x39', v: 715, rpm: 600, cap: 30, feed: 'mag', mag: 'akmag', modes: ['auto', 'semi'], w: 4.3, recoil: 0.45, ads: 0.0065,
               flash: [8, 2, 4, 190], snd: {fire: 'ak47fire', equip: 'ak47equip', reload: 'ak47reload', out: 'riflemagout'}},
    // the 9 inch barrel gives away speed (and with it energy, e) and range; the gas piston and 850 rpm make it quick and controllable
    bren2:    {stun: [0.08, 0.6], name: 'CZ BREN 2', kind: 'rifle', cal: '7.62x39', v: 605, e: 1460, range: 130, falloff: [40, 0.55], rpm: 850, cap: 30, feed: 'mag', mag: 'brenmag', modes: ['auto', 'semi'], w: 3, recoil: 0.4, ads: 0.0045,
               flash: [10, 2.6, 3, 215], snd: {fire: 'bren2fire', equip: 'bren2equip', reload: 'bren2reload', out: 'riflemagout'}},
    aug:      {reach: 18, name: 'Steyr AUG A1', kind: 'rifle', cal: '5.56', v: 970, rpm: 700, cap: 30, feed: 'mag', mag: 'augmag', modes: ['semi', 'auto'], w: 3.6, recoil: 0.28, ads: 0.003, look: 2.9,
               flash: [5, 1.4, 4, 160], snd: {fire: 'augfire', equip: 'augequip', reload: 'augreload', out: 'riflemagout'}},
    garand:   {stun: [0.18, 0.9], name: 'M1 Garand', kind: 'rifle', cal: '.30-06', v: 853, rpm: 220, cap: 8, feed: 'clip', mag: 'garandclip', modes: ['semi'], w: 4.3, recoil: 0.55, ads: 0.0035,
               flash: [9, 2.2, 4, 210], snd: {fire: 'm1garandfire', equip: 'm1garandequip', reload: 'm1garandreload', ping: 'm1garandpump', out: 'riflemagout'}},
    fal:      {stun: [0.14, 0.8], name: 'FN FAL', kind: 'rifle', cal: '7.62x51', v: 840, rpm: 650, cap: 20, feed: 'mag', mag: 'falmag', modes: ['semi', 'auto'], w: 4.3, recoil: 0.5, ads: 0.004,
               flash: [5, 1.6, 4, 190], snd: {fire: 'falfire', equip: 'falequip', reload: 'falreload', out: 'riflemagout'}},
    // a six-shot 40 mm launcher: lobs whatever shell is up next (it.tubes); game.js throws it, boom.js says what it does
    mgl:      {reach: 14, name: 'Milkor MGL', kind: 'launcher', cal: '40mm', v: 76, rpm: 110, cap: 6, feed: 'shells', modes: ['semi'], w: 5.3, recoil: 0.7, ads: 0.012, look: 2.4,
               flash: [6, 2, 0, 110], casing: 'none', snd: {fire: 'glfire', equip: 'glequip', reload: 'glreload', out: 'fireselect'}},
    // ---- makeshift: what people build themselves (craft.js). life = how many shots one of ordinary quality lasts; the worse it gets the more it jams and scatters
    pipepistol: {name: 'Pipe pistol', kind: 'pistol', cal: '9mm', v: 290, rpm: 160, cap: 1, feed: 'break', modes: ['single'], w: 0.8, recoil: 0.5, ads: 0.013, hip: 0.09, life: 90,
               flash: [7, 1.8, 2, 150], casing: 'none', snd: {fire: 'g17fire', fireRate: 0.8, equip: 'coltequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    zipgun:   {name: 'Zip gun', kind: 'pistol', cal: '.45 ACP', v: 210, rpm: 150, cap: 1, feed: 'break', modes: ['single'], w: 0.6, recoil: 0.62, ads: 0.018, hip: 0.1, life: 60,
               flash: [8, 2, 2, 150], casing: 'none', snd: {fire: 'coltfire', fireRate: 0.86, equip: 'coltequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    tinrevolver: {stun: [0.26, 0.9], name: 'Tin revolver', kind: 'pistol', cal: '.44 Mag', v: 380, rpm: 110, cap: 4, feed: 'cylinder', modes: ['semi'], w: 1.5, recoil: 1.15, ads: 0.011, hip: 0.09, life: 110, crosshair: 'heavy',
               flash: [10, 2.8, 3, 210], casing: 'none', snd: {fire: 'magnumfire', fireRate: 0.9, equip: 'magnumequip', reload: 'magnumreload', out: 'pistolmagout'}},
    twinpistol: {name: 'Twin pistol', kind: 'pistol', cal: '9mm', v: 300, rpm: 260, cap: 2, feed: 'break', modes: ['single', 'both'], w: 1.1, recoil: 0.5, ads: 0.013, hip: 0.09, life: 110,
               flash: [7, 2, 2, 160], casing: 'none', snd: {fire: 'berettafire', fireRate: 0.84, equip: 'berettaequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    scrapsmg: {name: 'Scrap SMG', kind: 'smg', cal: '9mm', v: 340, rpm: 520, cap: 24, feed: 'mag', mag: 'mk9mag', open: true, modes: ['auto'], w: 3.1, recoil: 0.34, ads: 0.032, hip: 0.105, life: 420,
               flash: [6, 1.7, 0, 130], snd: {fire: 'uzifire', fireRate: 0.88, equip: 'uziequip', reload: 'uzireload', out: 'smgmagout'}},
    stovepipe: {name: 'Stovepipe', kind: 'smg', cal: '.45 ACP', v: 240, rpm: 400, cap: 20, feed: 'mag', mag: 'mk45mag', open: true, modes: ['auto'], w: 3.8, recoil: 0.36, ads: 0.026, hip: 0.1, life: 480,
               flash: [7, 2, 0, 140], snd: {fire: 'tommygunfire', fireRate: 0.85, equip: 'tommygunequip', reload: 'mac10reload', out: 'smgmagout'}},
    rattler:  {name: 'Rattler', kind: 'smg', cal: '9mm', v: 320, rpm: 1020, cap: 24, feed: 'mag', mag: 'mk9mag', open: true, modes: ['auto'], w: 2.2, recoil: 0.46, ads: 0.045, hip: 0.13, life: 360,
               flash: [7, 1.9, 0, 140], snd: {fire: 'mac10fire', fireRate: 1.08, equip: 'mac10equip', reload: 'mac10reload', out: 'smgmagout'}},
    nailgun:  {stun: [0.1, 0.4], name: 'Nail gun', kind: 'smg', cal: 'nail', v: 110, rpm: 420, cap: 30, feed: 'mag', mag: 'nailmag', open: true, modes: ['semi', 'auto'], w: 2.4, recoil: 0.14, ads: 0.02, hip: 0.07, range: 32, falloff: [12, 0.35], life: 700, loud: 210,
               flash: [1, 0.6, 0, 0], casing: 'none', snd: {fire: 'bladeflick', fireRate: 0.7, equip: 'uziequip', reload: 'uzireload', out: 'smgmagout'}},
    slampistol: {stun: [0.13, 1.4, 0.5, 0.6], name: 'Slam pistol', kind: 'shotgun', cal: '12ga', v: 330, rpm: 130, cap: 1, feed: 'break', modes: ['single'], w: 1.4, recoil: 1.35, ads: 0.05, hip: 0.08, choke: 0.15, life: 45,
               flash: [11, 3.2, 0, 230], casing: 'none', snd: {fire: 'doublebarrelfire', fireRate: 1.08, equip: 'doublebarrelequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    slamshotgun: {name: 'Slam shotgun', kind: 'shotgun', cal: '12ga', v: 380, rpm: 130, cap: 1, feed: 'break', modes: ['single'], w: 2.9, recoil: 0.95, ads: 0.028, choke: 0.075, life: 80,
               flash: [11, 3, 0, 230], casing: 'none', snd: {fire: 'mossbergfire', fireRate: 0.9, equip: 'doublebarrelequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    pipepump: {name: 'Pipe pump', kind: 'shotgun', cal: '12ga', v: 380, rpm: 210, cap: 4, feed: 'tube', modes: ['pump'], w: 3.7, recoil: 0.92, ads: 0.03, choke: 0.09, life: 130,
               flash: [10, 3, 0, 230], cycle: 0.72, snd: {fire: 'remingtonfire', fireRate: 0.9, equip: 'remingtonequip', pump: 'remingtonpump', shell: 'shotgunshellin', out: 'shotgunshellin'}},
    triplebarrel: {name: 'Triple barrel', kind: 'shotgun', cal: '12ga', v: 380, rpm: 340, cap: 3, feed: 'break', modes: ['single', 'both'], w: 4.8, recoil: 0.95, ads: 0.03, choke: 0.08, life: 110,
               flash: [12, 3.4, 0, 250], casing: 'none', snd: {fire: 'doublebarrelfire', fireRate: 0.92, equip: 'doublebarrelequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    blunderbuss: {stun: [0.16, 1.5, 0.6, 0.7], name: 'Blunderbuss', kind: 'shotgun', cal: '12ga', v: 260, rpm: 110, cap: 1, feed: 'break', modes: ['single'], w: 3.4, recoil: 1.45, ads: 0.05, choke: 0.17, pellets: 20, life: 60,
               flash: [15, 4.2, 0, 280], casing: 'none', snd: {fire: 'doublebarrelfire', fireRate: 0.74, equip: 'doublebarrelequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    drumshotgun: {name: 'Drum shotgun', kind: 'shotgun', cal: '12ga', v: 350, rpm: 120, cap: 5, feed: 'cylinder', modes: ['semi'], w: 4.6, recoil: 1, ads: 0.034, choke: 0.1, life: 120,
               flash: [11, 3.2, 0, 235], casing: 'none', snd: {fire: 'bennelifire', fireRate: 0.88, equip: 'benneliequip', reload: 'magnumreload', out: 'pistolmagout'}},
    longpipe: {stun: [0.7, 1.9], reach: 38, name: 'Long pipe', kind: 'sniper', cal: '7.62x51', v: 740, rpm: 60, cap: 1, feed: 'break', modes: ['single'], w: 5.2, recoil: 0.8, ads: 0.0032, look: 3.1, life: 70,
               flash: [9, 2, 4, 220], casing: 'none', snd: {fire: 'm24fire', fireRate: 0.93, equip: 'm24equip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    giantkiller: {stun: [1, 2.6], reach: 42, name: 'Giant killer', kind: 'sniper', cal: '.338 LM', v: 820, rpm: 45, cap: 1, feed: 'break', modes: ['single'], w: 9.5, recoil: 1.5, ads: 0.004, look: 3.3, e: 7600, life: 45,
               flash: [13, 3.4, 5, 280], casing: 'none', snd: {fire: 'awmfire', fireRate: 0.82, equip: 'awmequip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    piperifle: {stun: [0.09, 0.65], name: 'Pipe rifle', kind: 'rifle', cal: '7.62x39', v: 620, rpm: 90, cap: 1, feed: 'break', modes: ['single'], w: 3.2, recoil: 0.55, ads: 0.0075, life: 100,
               flash: [8, 2, 3, 190], casing: 'none', snd: {fire: 'ak47fire', fireRate: 0.86, equip: 'ak47equip', reload: 'doublebarrelreload', out: 'shotgunshellin'}},
    scrapcarbine: {name: 'Scrap carbine', kind: 'rifle', cal: '5.56', v: 800, rpm: 260, cap: 12, feed: 'mag', mag: 'mk556mag', modes: ['semi'], w: 3.3, recoil: 0.36, ads: 0.0085, life: 260,
               flash: [6, 1.6, 4, 170], snd: {fire: 'm16fire', fireRate: 0.9, equip: 'm16equip', reload: 'm16reload', out: 'riflemagout'}},
    plankrifle: {stun: [0.16, 0.9], reach: 20, name: 'Plank rifle', kind: 'rifle', cal: '7.62x51', v: 760, rpm: 60, cap: 4, feed: 'internal', modes: ['bolt'], w: 4.4, recoil: 0.66, ads: 0.0042, look: 2.7, life: 120, cycle: 1.15,
               flash: [8, 1.9, 4, 210], snd: {fire: 'falfire', fireRate: 0.88, equip: 'm24equip', reload: 'm24reload', bolt: 'sniperbolt', shell: 'shotgunshellin', out: 'sniperbolt'}},
    patchwork: {stun: [0.09, 0.65], name: 'Patchwork', kind: 'rifle', cal: '7.62x39', v: 640, rpm: 460, cap: 18, feed: 'mag', mag: 'mk762mag', modes: ['auto', 'semi'], w: 4.6, recoil: 0.58, ads: 0.0105, hip: 0.12, life: 340,
               flash: [9, 2.2, 4, 195], snd: {fire: 'ak47fire', fireRate: 0.9, equip: 'ak47equip', reload: 'ak47reload', out: 'riflemagout'}},
    leverrifle: {stun: [0.3, 0.95], name: 'Rattle rifle', kind: 'rifle', cal: '.44 Mag', v: 480, rpm: 260, cap: 6, feed: 'tube', modes: ['pump'], w: 3.5, recoil: 0.72, ads: 0.0065, life: 150, cycle: 0.6,
               flash: [9, 2.2, 3, 200], snd: {fire: 'magnumfire', fireRate: 1.08, equip: 'remingtonequip', pump: 'remingtonpump', shell: 'shotgunshellin', out: 'shotgunshellin'}},
    crossbow: {stun: [0.2, 0.9], name: 'Makeshift crossbow', kind: 'rifle', cal: 'xbolt', v: 75, rpm: 60, cap: 1, feed: 'break', modes: ['single'], w: 2.6, recoil: 0.16, ads: 0.006, range: 70, falloff: [45, 0.8], life: 160, loud: 90,
               flash: [1, 0.6, 0, 0], casing: 'none', snd: {fire: 'batswing', fireRate: 1.7, equip: 'uiopen', reload: 'trapset', out: 'wrap'}},
    pipelauncher: {reach: 14, name: 'Pipe launcher', kind: 'launcher', cal: '40mm', v: 66, rpm: 60, cap: 1, feed: 'shells', modes: ['semi'], w: 4.4, recoil: 0.95, ads: 0.02, look: 2.2, life: 40,
               flash: [8, 2.4, 0, 130], casing: 'none', snd: {fire: 'glfire', fireRate: 0.9, equip: 'glequip', reload: 'glreload', out: 'fireselect'}},
  };
  const CATS = {pistol: ['g17', 'magnum', 'colt', 'beretta', 'deagle', 'pipepistol', 'zipgun', 'tinrevolver', 'twinpistol'], smg: ['mp5', 'uzi', 'vector', 'thompson', 'mac10', 'scrapsmg', 'stovepipe', 'rattler', 'nailgun'],
    shotgun: ['doublebarrel', 'mossberg', 'benelli', 'remington', 'aa12', 'slampistol', 'slamshotgun', 'pipepump', 'triplebarrel', 'blunderbuss', 'drumshotgun'], sniper: ['svd', 'm24', 'dsr1', 'awm', 'longpipe', 'giantkiller'],
    rifle: ['m16', 'ak47', 'bren2', 'aug', 'garand', 'fal', 'piperifle', 'scrapcarbine', 'plankrifle', 'patchwork', 'leverrifle', 'crossbow'], launcher: ['mgl', 'pipelauncher']};
  const MODE_NAME = {semi: 'SEMI', auto: 'AUTO', burst2: '2-RD BURST', burst3: '3-RD BURST', pump: 'PUMP', bolt: 'BOLT', single: 'ONE BARREL', both: 'BOTH BARRELS'};

  /** the full game data for one gun, from its spec */
  function makeGun(key, s) {
    const K = KIND[s.kind], C = CAL[s.cal], A = ART[key], r = s.recoil, pellets = s.pellets || (s.cal === '12ga' ? 9 : 0);
    const speed = s.v * 16, dmg = Math.round(1.7 * Math.sqrt(s.e || C.e) * (s.cal === '.45 ACP' ? 1.05 : 1));
    const fast = Math.min(1, s.rpm / 900);
    return {
      key, name: s.name, life: s.life || 0, loud: s.loud || 0, art: key, kind: s.kind, cal: s.cal, caliber: s.cal, calName: C.name, crosshair: s.crosshair || K.crosshair,
      grip: A.grip, muzzle: A.muzzle, port: A.port, magwell: A.magwell, support: A.support,
      feed: s.feed, mag: s.mag || null, magSize: s.cap, cap: s.cap, open: !!s.open, speedloader: s.speedloader || null,
      modes: s.modes, auto: s.modes.includes('auto'), rpm: s.rpm, cycle: s.cycle || 0, weight: s.w,
      speed, range: (s.range || K.range) * 16, damage: dmg, falloff: s.falloff ? [s.falloff[0] * 16, s.falloff[1]] : [K.falloff[0] * 16, K.falloff[1]], head: K.head, limb: K.limb,
      // stun per hit (per pellet): chance and seconds; near = share of that chance for a pellet that only whizzes past,
      // splash = share for zombies standing next to the one that's hit (shotguns)
      stun: {chance: (s.stun || K.stun)[0], dur: (s.stun || K.stun)[1], near: (s.stun || K.stun)[2] || 0, splash: (s.stun || K.stun)[3] || 0},
      headPop: s.cal === '.50 AE' ? 0.92 : s.cal === '.44 Mag' ? 0.85 : K.headPop, knock: C.knock, stagger: Math.min(0.5, 0.1 + C.e / 9000),
      pierce: C.pierce[0], pierceKeep: C.pierce[1], wallPierce: C.wall[0], wallKeep: C.wall[1] || 0.4, ricochet: C.rico,
      pellets, pelletSpread: s.choke || 0,
      spread: {hip: s.hip || K.hip, ads: s.ads, move: K.move, adsMove: K.adsMove,
        shot: 0.018 + 0.075 * r * (1 - 0.4 * fast), adsShot: (0.018 + 0.075 * r * (1 - 0.4 * fast)) * 0.35, max: 0.12 + 0.16 * r, recover: 8 - 4.5 * r},
      recoil: {kick: 2 + 4 * r, flip: 0.1 + 0.36 * r, lift: 1 + 2.4 * r, jump: 0.018 + 0.08 * r, max: 0.1 + 0.14 * r, back: 12 - 6.5 * r,
        cam: 1.5 + 4.5 * r, shake: 0.03 + 0.13 * r, punch: 4 + 9 * r},
      reload: {tactical: 2, empty: 2.4}, checkHold: 0.25,
      ads: {look: s.look || K.look, reach: (s.reach || K.reach) * 16, move: Math.max(0.38, 0.74 - 0.045 * s.w), speed: 9.5 / (1 + 0.25 * s.w), recoil: s.kind === 'sniper' ? 0.5 : 0.45, push: s.kind === 'pistol' ? 3 : 2},
      flash: {len: s.flash[0], w: s.flash[1], jets: s.flash[2], light: s.flash[3]},
      casing: s.casing || C.casing, ammo: C.ammo,
      tracer: pellets ? {len: 55, head: '#fff2c8', mid: '#ffc96a', tail: '#c8702c'}
        : {len: Math.round(60 + speed * 0.008), head: C.e > 3000 ? '#ffffff' : '#fffbe6', mid: C.e > 3000 ? '#ffe8a8' : '#ffd27a', tail: C.e > 3000 ? '#e0882c' : '#d0782c'},
      snd: s.snd,
    };
  }
  const DEFS = {};
  for (const [k, s] of Object.entries(SPEC)) DEFS[k] = makeGun(k, s);
  /** how a gun compares with the rest (each 0..1 against the whole armoury), with a word or number for each:
   *  for the stat bars in the inventory. recoil: more is worse. */
  const RATINGS = {};
  function rating(G) {
    const rk0 = G.id || G.key; if (RATINGS[rk0]) return RATINGS[rk0];
    const all = Object.values(DEFS).filter(g => g.kind !== 'launcher'), hi = f => Math.max(...all.map(f)), lo = f => Math.min(...all.map(f));
    const span = (f, g) => { const a = lo(f), b = hi(f); return b > a ? (f(g) - a) / (b - a) : 1; };
    const dmg = g => g.damage * (g.pellets || 1), acc = g => -Math.log(g.spread.ads), hand = g => g.ads.speed, pierce = g => g.pierce + 1.5 * g.wallPierce;
    const rk = g => (g.recoil.kick - 2) / 4, stunShot = g => 1 - Math.pow(1 - Math.min(1, g.stun.chance), g.pellets || 1);
    const word = (v, words) => words[Math.max(0, Math.min(words.length - 1, Math.floor(v * words.length)))];
    const m = G.modes[0], manual = m === 'pump' || m === 'bolt';
    const r = {
      damage: {v: Math.sqrt(dmg(G) / hi(dmg)), t: G.pellets ? G.pellets + ' x ' + G.damage : String(G.damage)},
      rate: {v: manual ? 0.06 : G.rpm / hi(g => g.rpm), t: manual ? (m === 'pump' ? 'Pump' : 'Bolt') : G.rpm + ' rpm'},
      accuracy: {v: span(acc, G), t: word(span(acc, G), ['Poor', 'Fair', 'Good', 'High', 'Pinpoint'])},
      range: {v: G.range / hi(g => g.range), t: Math.round(G.range / 16) + ' m'},
      recoil: {v: rk(G), t: word(rk(G), ['Soft', 'Light', 'Medium', 'Heavy', 'Brutal']), bad: true},
      handling: {v: span(hand, G), t: word(span(hand, G), ['Slow', 'Heavy', 'Steady', 'Quick', 'Snappy'])},
      pierce: {v: pierce(G) / hi(pierce), t: !G.pierce && !G.wallPierce ? 'None' : (G.pierce ? G.pierce + (G.pierce > 1 ? ' bodies' : ' body') : '') + (G.wallPierce ? ' + wall' : '')},
      velocity: {v: G.speed / hi(g => g.speed), t: Math.round(G.speed / 16) + ' m/s'},
      // stun: the chance one shot stuns at close range (all the pellets hitting), and for how long
      stun: {v: Math.sqrt(stunShot(G) * G.stun.dur / hi(g => stunShot(g) * g.stun.dur)), t: Math.round(stunShot(G) * 100) + '% ' + G.stun.dur.toFixed(1) + ' s'},
    };
    for (const q of Object.values(r)) q.v = Math.max(0, Math.min(1, q.v)); return (RATINGS[rk0] = r);
  }

  // ---------------------------------------------------------------- RotSprite
  function scale2x(px, w, h) {
    const o = new Uint32Array(w * h * 4), W2 = w * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = px[y * w + x], A = y > 0 ? px[(y - 1) * w + x] : P, B = x < w - 1 ? px[y * w + x + 1] : P, C = x > 0 ? px[y * w + x - 1] : P, D = y < h - 1 ? px[(y + 1) * w + x] : P;
      o[2 * y * W2 + 2 * x] = C === A && C !== D && A !== B ? A : P;
      o[2 * y * W2 + 2 * x + 1] = A === B && A !== C && B !== D ? B : P;
      o[(2 * y + 1) * W2 + 2 * x] = D === C && D !== B && C !== A ? C : P;
      o[(2 * y + 1) * W2 + 2 * x + 1] = B === D && B !== A && D !== C ? D : P;
    }
    return o;
  }
  const hex = c => { const n = parseInt(c.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; };  // ABGR

  const ANGLES = 64;
  const sheets = {}; let sheetUse = 0;
  /** the size of one cell of a gun's sheet: big enough for the gun turned any way round its grip (both ways up) */
  function cellSize(def) {
    const A = ART[def.art], h = A.rows.length, w = A.rows[0].length;
    let R = 0;
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) for (const gy of [def.grip[1], h - def.grip[1]]) R = Math.max(R, Math.hypot(x - def.grip[0], y - gy));
    return 2 * Math.ceil(R + 1);
  }
  /** the gun at 64 angles x {slide forward, slide back} x {upright, upside down}; each cell has the grip at its centre.
   *  Cells are drawn one at a time, the first time each is needed (all of them at once took 15 ms: a visible hitch every
   *  time you switched weapons). .image(u, v) = one cell's pixels; .canvas = the whole sheet, only made if asked for */
  function sheet(def) {
    const had = sheets[def.art]; if (had) { had.used = ++sheetUse; return had; }
    const made = Object.keys(sheets);
    if (made.length >= 40) { let old = made[0]; for (const k of made) if (sheets[k].used < sheets[old].used) old = k; delete sheets[old]; }
    const A = ART[def.art], h = A.rows.length, w = A.rows[0].length, CELL = cellSize(def), NV = hasMid(def) ? 3 : 2, [gx, gy] = def.grip;
    const ups = [], cells = new Map(); let canvas = null, cg = null;
    // the art of one look, 8x bigger (scale2x three times), upright or upside down
    const upOf = v => {
      if (ups[v]) return ups[v];
      const st = v % NV, rows = st === 1 ? A.back : st === 2 ? A.mid : A.rows, flip = v >= NV; let px = new Uint32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = rows[y][x]; if (ch !== '.') px[(flip ? h - 1 - y : y) * w + x] = hex(A.pal[ch] || '#ff00ff'); }
      let uw = w, uh = h; for (let k = 0; k < 3; k++) { px = scale2x(px, uw, uh); uw *= 2; uh *= 2; }
      return (ups[v] = {px, uw, uh, py: flip ? h - gy : gy});
    };
    const S = {
      cell: CELL, angles: ANGLES, used: ++sheetUse,
      image(u, v) {
        const key = v / CELL * 32 + u / CELL; let im = cells.get(key); if (im) return im;
        const row = v / CELL, a = u / CELL + (row & 1) * 32, U = upOf(row >> 1), th = a / ANGLES * Math.PI * 2, ca = Math.cos(th), sa = Math.sin(th);
        im = typeof ImageData === 'function' ? new ImageData(CELL, CELL) : {width: CELL, height: CELL, data: new Uint8ClampedArray(CELL * CELL * 4)}; const o32 = new Uint32Array(im.data.buffer), {px, uw, uh, py} = U;
        for (let oy = 0; oy < CELL; oy++) for (let ox = 0; ox < CELL; ox++) {
          const dx = ox + 0.5 - CELL / 2, dy = oy + 0.5 - CELL / 2, X = Math.floor((gx + dx * ca + dy * sa) * 8), Y = Math.floor((py - dx * sa + dy * ca) * 8);
          if (X >= 0 && Y >= 0 && X < uw && Y < uh) { const p = px[Y * uw + X]; if (p >>> 24) o32[oy * CELL + ox] = p; }
        }
        cells.set(key, im); if (cg) cg.putImageData(im, u, v);
        return im;
      },
      get canvas() {
        if (!canvas) { canvas = document.createElement('canvas'); canvas.width = CELL * 32; canvas.height = CELL * 4 * NV; cg = canvas.getContext('2d'); for (const [k, im] of cells) cg.putImageData(im, (k % 32) * CELL, ((k / 32) | 0) * CELL); }
        return canvas;
      },
    };
    return (sheets[def.art] = S);
  }
  /** does the gun have a halfway look (a pump's fore-end on its way)? */
  const midCache = {};
  function hasMid(def) {
    if (!(def.art in midCache)) { const A = ART[def.art]; midCache[def.art] = !!A.mid && A.mid.join() !== A.back.join(); }
    return midCache[def.art];
  }
  /** cell of the gun's sheet for angle a: [u, v] (top-left, px). st: 0 / false normal, 1 / true action open, 2 halfway */
  function cellOf(def, a, st) {
    const CELL = sheet(def).cell, flip = Math.cos(a) < 0 ? 1 : 0, NV = hasMid(def) ? 3 : 2;
    let i = Math.round(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI * 2) * ANGLES) % ANGLES;
    const s = st === 2 ? (NV === 3 ? 2 : 1) : st ? 1 : 0, v = flip * NV + s;
    return [(i % 32) * CELL, (v * 2 + (i >> 5)) * CELL];
  }
  /** where point p of the gun (pixel-edge coords on the art) is relative to the hand, held at angle a */
  function point(def, p, a) {
    const flip = Math.cos(a) < 0;
    const lx = p[0] - def.grip[0], ly = (p[1] - def.grip[1]) * (flip ? -1 : 1);
    const ca = Math.cos(a), sa = Math.sin(a);
    return [lx * ca - ly * sa, lx * sa + ly * ca];
  }

  // ---------------------------------------------------------------- bullets
  /** first solid tile the ray (x0, y0) + t (dx, dy) enters for t <= maxT: {t, nx, ny, tx, ty} (normal points back out) */
  function castWall(x0, y0, dx, dy, maxT, T, solid) {
    let tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
    if (solid(tx, ty)) return {t: 0, nx: -Math.sign(dx) || 0, ny: dx ? 0 : -Math.sign(dy), tx, ty, inside: true};
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tdx = dx ? Math.abs(T / dx) : Infinity, tdy = dy ? Math.abs(T / dy) : Infinity;
    let tmx = dx > 0 ? ((tx + 1) * T - x0) / dx : dx < 0 ? (tx * T - x0) / dx : Infinity;
    let tmy = dy > 0 ? ((ty + 1) * T - y0) / dy : dy < 0 ? (ty * T - y0) / dy : Infinity;
    for (let n = 0; n < 4096; n++) {
      let t, nx = 0, ny = 0;
      if (tmx < tmy) { t = tmx; tx += sx; tmx += tdx; nx = -sx; } else { t = tmy; ty += sy; tmy += tdy; ny = -sy; }
      if (t > maxT) return null;
      if (solid(tx, ty)) return {t, nx, ny, tx, ty};
    }
    return null;
  }
  /** from inside a wall at (x0, y0), how far until the ray is out in the open again (and how many tiles it crossed) */
  function castOut(x0, y0, dx, dy, maxT, T, solid) {
    let tx = Math.floor(x0 / T), ty = Math.floor(y0 / T), tiles = 1;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tdx = dx ? Math.abs(T / dx) : Infinity, tdy = dy ? Math.abs(T / dy) : Infinity;
    let tmx = dx > 0 ? ((tx + 1) * T - x0) / dx : dx < 0 ? (tx * T - x0) / dx : Infinity;
    let tmy = dy > 0 ? ((ty + 1) * T - y0) / dy : dy < 0 ? (ty * T - y0) / dy : Infinity;
    for (let n = 0; n < 64; n++) {
      let t, nx = 0, ny = 0;
      if (tmx < tmy) { t = tmx; tx += sx; tmx += tdx; nx = sx; } else { t = tmy; ty += sy; tmy += tdy; ny = sy; }
      if (t > maxT) return null;
      if (!solid(tx, ty)) return {t, nx, ny, tiles};
      tiles++;
    }
    return null;
  }

  class Bullets {
    /** o: {max, tile, isSolid(tx, ty), hooks} — hooks (all optional):
     *   query(x0, y0, x1, y1, out, b) -> n   indices of who might be in the box (for bullet b)
     *   body(i, b) -> [x, y, r] | null       their hit circle (null if bullet b can't hit them)
     *   hit(b, i, x, y, dx, dy, dmg)         a bullet hits i (return 'stop' if it doesn't go on: armour)
     *   wall(b, x, y, nx, ny, kind)          kind: 'stop' | 'enter' (punching in) | 'exit' (out the far side) | 'glance'
     *   panel(x, y, dx, dy, len, b) -> {t, ...} | null   something thin on the way: a door, a pane of glass
     *   panelHit(b, p, x, y)                 the bullet meets it: return 'stop', 'glance', or how much of it is left (0..1) to go on
     *   end(b, x, y)                         out of range
     *   listener() -> [x, y] | null          whose ears hear the whiz
     *   whiz(b, x, y, d, side)               a bullet passing closer than whizR to the listener (once per bullet)
     *   pass(b, i, d, x, y, dmg)             a bullet passing close by i without hitting it (d = px from i's hit circle,
     *                                        under passR; once per body along a straight flight) */
    constructor(o = {}) {
      const n = this.max = o.max || 384;
      this.tile = o.tile || 16; this.isSolid = o.isSolid || (() => false); this.hooks = o.hooks || {};
      const F = () => new Float32Array(n);
      this.x = F(); this.y = F(); this.z = F(); this.dx = F(); this.dy = F(); this.speed = F(); this.left = F();
      this.dmg = F(); this.knock = F(); this.sx = F(); this.sy = F(); this.endT = F(); this.age = F(); this.dist = F();
      this.pierce = new Int8Array(n); this.wall = new Int8Array(n); this.owner = new Uint8Array(n); this.state = new Uint8Array(n);
      this.whizzed = new Uint8Array(n); this.gun = new Array(n); this.by = new Array(n); this.low = new Array(n); this.hitIds = new Int32Array(n * 6); this.hitN = new Uint8Array(n);
      this.count = 0; this.whizR = o.whizR || 34; this.passR = o.passR || 11; this._q = new Int32Array(512); this._near = [];
    }
    /** shoot one: {x, y, z, dir, owner, gun (def), dmg?, speed?} -> index */
    fire(o) {
      if (this.count >= this.max) this._kill(0);
      const i = this.count++, g = o.gun;
      this.x[i] = this.sx[i] = o.x; this.y[i] = this.sy[i] = o.y; this.z[i] = o.z || 13;
      this.dx[i] = Math.cos(o.dir); this.dy[i] = Math.sin(o.dir);
      this.speed[i] = o.speed || g.speed; this.left[i] = o.range || g.range; this.dist[i] = 0;
      // back: the flight starts this far behind the muzzle (from the shooter's body), so someone standing closer
      // than the barrel is long still gets hit; the trail still starts at the muzzle
      if (o.back > 0) { this.x[i] -= this.dx[i] * o.back; this.y[i] -= this.dy[i] * o.back; this.left[i] += o.back; }
      if (o.origin) { this.x[i] = o.origin[0]; this.y[i] = o.origin[1]; }       // or from right there (the trail still starts at the muzzle)
      this.dmg[i] = o.dmg || g.damage; this.knock[i] = g.knock;
      this.pierce[i] = o.pierce !== undefined ? o.pierce : g.pierce; this.wall[i] = o.wallPierce !== undefined ? o.wallPierce : g.wallPierce;
      this.by[i] = o.by || null; this.low[i] = o.low || null;                          // who fired it, and who on the ground it was aimed at
      this.owner[i] = o.owner || 0; this.state[i] = 0; this.whizzed[i] = 0; this.gun[i] = g; this.hitN[i] = 0;
      this.endT[i] = 0; this.age[i] = 0;
      return i;
    }
    update(dt) {
      const H = this.hooks, T = this.tile, solid = this.isSolid, q = this._q;
      const L = H.listener ? H.listener() : null;
      for (let i = 0; i < this.count; i++) {
        this.age[i] += dt;
        if (this.state[i]) {                                  // stopped: the trail runs into the impact, then it's gone
          this.endT[i] += dt;
          if (this.endT[i] * this.speed[i] > this.gun[i].tracer.len + 4) { this._kill(i); i--; }
          continue;
        }
        let step = Math.min(this.speed[i] * dt, this.left[i]);
        let guard = 0;
        while (step > 0.01 && !this.state[i] && guard++ < 8) {
          const x0 = this.x[i], y0 = this.y[i], dx = this.dx[i], dy = this.dy[i];
          const x1 = x0 + dx * step, y1 = y0 + dy * step;
          // near miss: closest pass to the listener on this stretch
          if (L && !this.whizzed[i] && this.owner[i] !== 0) {
            const ex = L[0] - x0, ey = L[1] - y0, tc = Math.max(0, Math.min(step, ex * dx + ey * dy));
            const cx = x0 + dx * tc, cy = y0 + dy * tc, d = Math.hypot(L[0] - cx, L[1] - cy);
            if (d < this.whizR) { this.whizzed[i] = 1; if (H.whiz) H.whiz(i, cx, cy, d, Math.sign(dx * ey - dy * ex)); }
          }
          // the wall this stretch runs into, if any
          const W = castWall(x0, y0, dx, dy, step, T, solid);
          const tp = H.panel ? H.panel(x0, y0, dx, dy, W ? W.t : step, i) : null, tw = tp ? tp.t : W ? W.t : Infinity;
          // bodies along the stretch, nearest first, before the wall
          let best = -1, bt = tw, nn = 0;
          const near = this._near, PR = H.pass ? this.passR : 0;
          if (H.query && H.body) {
            const n = H.query(Math.min(x0, x1) - 10 - PR, Math.min(y0, y1) - 10 - PR, Math.max(x0, x1) + 10 + PR, Math.max(y0, y1) + 10 + PR, q, i);
            for (let k = 0; k < n; k++) {
              const z = q[k]; if (this._hitBefore(i, z)) continue;
              const B = H.body(z, i); if (!B) continue;
              const fx = x0 - B[0], fy = y0 - B[1], b = fx * dx + fy * dy, c = fx * fx + fy * fy - B[2] * B[2], disc = b * b - c;
              if (disc < 0) {                                   // a miss: close enough to count as passing by?
                if (PR && -b >= 0 && -b < step) { const dd = Math.sqrt(Math.max(0, fx * fx + fy * fy - b * b)) - B[2]; if (dd < PR) { near[nn++] = z; near[nn++] = -b; near[nn++] = dd; } }
                continue;
              }
              const t = -b - Math.sqrt(disc);
              const tt = t < 0 ? (c <= 0 ? 0 : -1) : t;       // starting inside the circle counts as a hit at 0
              if (tt >= 0 && tt < bt) { bt = tt; best = z; }
            }
          }
          for (let k = 0; k < nn; k += 3) if (near[k + 1] < bt) H.pass(i, near[k], near[k + 2], x0 + dx * near[k + 1], y0 + dy * near[k + 1], this._damageAt(i));
          if (best >= 0) {
            this._advance(i, bt);
            const hx = this.x[i], hy = this.y[i];
            this._remember(i, best);
            const res = H.hit ? H.hit(i, best, hx, hy, dx, dy, this._damageAt(i)) : null;
            if (res === 'stop') { this.state[i] = 1; break; }          // (stopped by armour)
            if (this.pierce[i] > 0) { this.pierce[i]--; this.dmg[i] *= this.gun[i].pierceKeep; this.knock[i] *= 0.7; }
            else { this.state[i] = 1; break; }
            step -= bt; continue;
          }
          if (tp) {
            this._advance(i, tw);
            const res = H.panelHit(i, tp, this.x[i], this.y[i]);
            if (res === 'stop') { this.state[i] = 1; break; }
            if (res === 'glance') {
              const k = 2 * (dx * tp.nx + dy * tp.ny), ra = Math.atan2(dy - k * tp.ny, dx - k * tp.nx) + (Math.random() - 0.5) * 0.4;
              this.dx[i] = Math.cos(ra); this.dy[i] = Math.sin(ra); this.x[i] += tp.nx * 0.2; this.y[i] += tp.ny * 0.2;
              this.dmg[i] *= 0.35; this.knock[i] *= 0.4; this.left[i] *= 0.5; this.speed[i] *= 0.8; this.sx[i] = this.x[i]; this.sy[i] = this.y[i]; this.owner[i] = 2;
            } else { this.dmg[i] *= res; this.knock[i] *= res; this._advance(i, 0.05); }
            step -= tw + 0.05; continue;
          }
          if (W) {
            this._advance(i, tw);
            const hx = this.x[i], hy = this.y[i];
            const graze = Math.abs(dx * W.nx + dy * W.ny);
            // punch through a thin enough wall
            if (this.wall[i] > 0) {
              const out = castOut(hx + dx * 0.01, hy + dy * 0.01, dx, dy, T * (this.wall[i] + 1), T, solid);
              if (out && out.tiles <= this.wall[i]) {
                if (H.wall) H.wall(i, hx, hy, W.nx, W.ny, 'enter');
                this._advance(i, out.t + 0.02);
                this.wall[i] -= out.tiles; this.dmg[i] *= this.gun[i].wallKeep; this.knock[i] *= 0.5;
                if (H.wall) H.wall(i, this.x[i], this.y[i], out.nx, out.ny, 'exit');
                this.sx[i] = this.x[i]; this.sy[i] = this.y[i];          // the trail starts again on the far side
                step -= tw + out.t; continue;
              }
            }
            // glance off at a shallow angle
            if (graze < 0.35 && Math.random() < this.gun[i].ricochet && !W.inside) {
              const k = 2 * (dx * W.nx + dy * W.ny);
              let rx = dx - k * W.nx, ry = dy - k * W.ny;
              const ra = Math.atan2(ry, rx) + (Math.random() - 0.5) * 0.35;
              this.dx[i] = Math.cos(ra); this.dy[i] = Math.sin(ra);
              this.x[i] += W.nx * 0.05; this.y[i] += W.ny * 0.05;
              this.dmg[i] *= 0.35; this.knock[i] *= 0.4; this.left[i] *= 0.5; this.speed[i] *= 0.8;
              this.sx[i] = this.x[i]; this.sy[i] = this.y[i]; this.owner[i] = 2;       // a ricochet is anybody's
              if (H.wall) H.wall(i, hx, hy, W.nx, W.ny, 'glance');
              step -= tw; continue;
            }
            if (H.wall) H.wall(i, hx, hy, W.nx, W.ny, 'stop');
            this.state[i] = 1; break;
          }
          this._advance(i, step); step = 0;
        }
        if (!this.state[i] && this.left[i] <= 0.01) { this.state[i] = 1; if (H.end) H.end(i, this.x[i], this.y[i]); }
      }
    }
    _advance(i, t) { this.x[i] += this.dx[i] * t; this.y[i] += this.dy[i] * t; this.left[i] -= t; this.dist[i] += t; }
    _damageAt(i) {
      const g = this.gun[i], [d0, keep] = g.falloff, d = this.dist[i];
      if (d <= d0) return this.dmg[i];
      return this.dmg[i] * (1 - (1 - keep) * Math.min(1, (d - d0) / Math.max(1, g.range - d0)));
    }
    _hitBefore(i, z) { const o = i * 6; for (let k = 0; k < this.hitN[i]; k++) if (this.hitIds[o + k] === z) return true; return false; }
    _remember(i, z) { if (this.hitN[i] < 6) this.hitIds[i * 6 + this.hitN[i]++] = z; }
    /** the visible trail: [tailX, tailY, headX, headY] on the ground (draw at y - z) */
    trail(i, out) {
      const len = this.gun[i].tracer.len, run = Math.hypot(this.x[i] - this.sx[i], this.y[i] - this.sy[i]);
      const l = Math.max(0, Math.min(len, run) - (this.state[i] ? this.endT[i] * this.speed[i] : 0));
      out[0] = this.x[i] - this.dx[i] * l; out[1] = this.y[i] - this.dy[i] * l; out[2] = this.x[i]; out[3] = this.y[i];
      return l;
    }
    clear() { this.count = 0; }
    _kill(i) {
      const j = --this.count; if (i === j) return;
      for (const a of [this.x, this.y, this.z, this.dx, this.dy, this.speed, this.left, this.dmg, this.knock, this.sx, this.sy, this.endT, this.age, this.dist,
        this.pierce, this.wall, this.owner, this.state, this.whizzed, this.gun, this.hitN, this.by, this.low]) a[i] = a[j];
      this.hitIds.copyWithin(i * 6, j * 6, j * 6 + 6);
      if (this.onMove) this.onMove(j, i);
    }
  }

  // ---------------------------------------------------------------- spent cases
  class Casings {
    constructor(o = {}) {
      const n = this.max = o.max || 220;
      const F = () => new Float32Array(n);
      this.x = F(); this.y = F(); this.z = F(); this.vx = F(); this.vy = F(); this.vz = F(); this.rot = F(); this.spin = F(); this.age = F();
      this.bounces = new Uint8Array(n); this.kind = new Uint8Array(n); this.count = 0; this.life = o.life || 45;
      this.isSolid = o.isSolid || (() => false); this.tile = o.tile || 16; this.onLand = o.onLand || null;
    }
    spawn(x, y, z, vx, vy, vz, kind = 'brass') {
      if (this.count >= this.max) this._kill(0);
      const i = this.count++;
      this.kind[i] = kind === 'shell' ? 1 : kind === 'big' ? 2 : 0;
      this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
      this.rot[i] = Math.random() * Math.PI; this.spin[i] = (Math.random() - 0.5) * 40; this.age[i] = 0; this.bounces[i] = 0;
    }
    update(dt) {
      const T = this.tile;
      for (let i = 0; i < this.count; i++) {
        this.age[i] += dt;
        if (this.age[i] > this.life) { this._kill(i); i--; continue; }
        if (this.z[i] <= 0 && this.vz[i] === 0 && Math.abs(this.vx[i]) + Math.abs(this.vy[i]) < 0.5) continue;
        const nx = this.x[i] + this.vx[i] * dt, ny = this.y[i] + this.vy[i] * dt;
        if (this.isSolid(Math.floor(nx / T), Math.floor(this.y[i] / T))) this.vx[i] *= -0.4; else this.x[i] = nx;
        if (this.isSolid(Math.floor(this.x[i] / T), Math.floor(ny / T))) this.vy[i] *= -0.4; else this.y[i] = ny;
        this.vz[i] -= 520 * dt; this.z[i] += this.vz[i] * dt; this.rot[i] += this.spin[i] * dt;
        if (this.z[i] <= 0) {
          this.z[i] = 0;
          if (this.vz[i] < -25 && this.bounces[i] < 3) {
            this.vz[i] *= -0.38; this.vx[i] *= 0.55; this.vy[i] *= 0.55; this.spin[i] *= 0.6; this.bounces[i]++;
            if (this.onLand) this.onLand(this.x[i], this.y[i], this.bounces[i], this.kind[i]);
          } else { this.vz[i] = 0; const k = Math.pow(0.02, dt); this.vx[i] *= k; this.vy[i] *= k; this.spin[i] *= k; }
        }
      }
    }
    /** brass 2 px long, turned by its spin; darker once it has lain a while */
    draw(g, camX, camY) {
      const D = global.Dots.of().at(g);
      for (let i = 0; i < this.count; i++) {
        const x = Math.round(this.x[i] - camX), y = Math.round(this.y[i] - this.z[i] - camY);
        if (x < -4 || y < -4 || x > g.canvas.width + 4 || y > g.canvas.height + 4) continue;
        const fade = this.age[i] > this.life - 3 ? (this.life - this.age[i]) / 3 : 1;
        const r = ((this.rot[i] % Math.PI) + Math.PI) % Math.PI, d = r < 0.4 || r > 2.75 ? [1, 0] : r < 1.17 ? [1, 1] : r < 1.97 ? [0, 1] : [-1, 1];
        const old = this.age[i] > 8, K = this.kind[i];
        if (K === 1) {                                   // a shotgun shell: red hull, brass head, 3 px
           D.rect(x, y, 1, 1, old ? '#c99a3a' : '#e0b04a', fade);
           D.rect(x + d[0], y + d[1], 1, 1, old ? '#7a2224' : '#b02a2c', fade); D.rect(x + 2 * d[0], y + 2 * d[1], 1, 1, old ? '#7a2224' : '#b02a2c', fade);
        } else {
           D.rect(x, y, 1, 1, old ? '#a87d33' : '#e0b04a', fade);
           D.rect(x + d[0], y + d[1], 1, 1, old ? '#8a6428' : '#c4923a', fade);
          if (K === 2) D.rect(x + 2 * d[0], y + 2 * d[1], 1, 1, old ? '#8a6428' : '#c4923a', fade);
        }
      }
      D.done();
    }
    clear() { this.count = 0; }
    _kill(i) {
      const j = --this.count; if (i === j) return;
      for (const a of [this.x, this.y, this.z, this.vx, this.vy, this.vz, this.rot, this.spin, this.age, this.bounces, this.kind]) a[i] = a[j];
    }
  }

  // ---------------------------------------------------------------- drawing (top canvas, crisp pixels)
  function mixHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = (pa >> 16) + ((pb >> 16) - (pa >> 16)) * t, g = (pa >> 8 & 255) + ((pb >> 8 & 255) - (pa >> 8 & 255)) * t, bl = (pa & 255) + ((pb & 255) - (pa & 255)) * t;
    return `rgb(${r | 0},${g | 0},${bl | 0})`;
  }
  /** a tracer streak from tail to head (screen px): bright head, fading tail */
  /** a tracer streak from its tail (x0, y0) to its head (x1, y1). glow: in the dark it adds light; by day it gets a faint
   *  shadow so a bright streak still reads on bright ground */
  function drawTracer(g, x0, y0, x1, y1, tr, alpha = 1, glow = false) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const dx = (x1 - x0) / n, dy = (y1 - y0) / n, wide = Math.abs(dx) > Math.abs(dy) ? [0, 1] : [1, 0];
    if (!glow) {
      g.fillStyle = '#1a0e04';
      for (let k = Math.round(n * 0.35); k <= n; k++) {
        const t = k / n; g.globalAlpha = alpha * 0.22 * t;
        g.fillRect(Math.round(x0 + dx * k) + 1, Math.round(y0 + dy * k) + 1, 1, 1);
      }
    }
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = Math.round(x0 + dx * k), y = Math.round(y0 + dy * k);
      g.globalAlpha = alpha * (0.28 + 0.72 * Math.pow(t, 1.6));
      g.fillStyle = t > 0.82 ? tr.head : t > 0.4 ? tr.mid : tr.tail;
      g.fillRect(x, y, 1, 1);
      if (t > 0.6) { g.globalAlpha *= 0.6; g.fillStyle = tr.mid; g.fillRect(x + wide[0], y + wide[1], 1, 1); }   // a little thicker near the head
    }
    g.globalAlpha = alpha; g.fillStyle = tr.head; g.fillRect(Math.round(x1), Math.round(y1), 1, 1);
    g.globalAlpha = 1;
  }
  /** muzzle flash at (x, y) pointing at angle a: frame 0 is a bright star, frame 1 a smaller orange tongue */
  /** a muzzle flash seen from the side, pointing along a: a white-hot core at the muzzle, a ragged plume of burning gas
   *  that swells and tapers (white in the middle, yellow, orange at the edges), and short side jets where gas escapes
   *  sideways (a pair for a handgun, a 4-point star from a rifle's flash hider). Every shot is a little different.
   *  f = the gun's flash {len, w, jets}; frame 0 = the burst, 1 = what's left of it a moment later. */
  function drawFlash(g, x, y, a, frame, f, seed) {
    if (typeof f === 'number') f = {len: f, w: 1.6, jets: 2};
    let s = seed || 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const ca = Math.cos(a), sa = Math.sin(a);
    // work out every pixel's heat first (once), then draw coolest to hottest so the hot middle always wins
    const px = new Map();
    const heatAt = (fx, fy, h) => {
      const X = Math.round(x + fx * ca - fy * sa), Y = Math.round(y + fx * sa + fy * ca), k = X + ',' + Y, o = px.get(k);
      if (!o || o[2] < h) px.set(k, [X, Y, h]);
    };
    const big = frame === 0;
    const L = big ? Math.round(f.len * (1.05 + rnd() * 0.4)) + 2 : Math.max(2, Math.round(f.len * 0.55)), W = big ? f.w : f.w * 0.55;
    // the plume: swells quickly just past the muzzle, then tapers to a ragged point; it wavers a little sideways
    let bend = 0;
    for (let k = 0; k <= L; k++) {
      const t = k / L, hw = W * (t < 0.25 ? 0.55 + t / 0.25 * 0.45 : Math.pow(1 - (t - 0.25) / 0.75, 0.75)) + (rnd() - 0.5) * 0.5;
      if (t > 0.45) bend += (rnd() - 0.5) * 0.5;
      for (let o = -Math.ceil(hw + 0.4); o <= Math.ceil(hw + 0.4); o++) {
        const r = Math.abs(o - bend * t) / (hw + 0.5);
        if (r > 1) continue;
        if (r > 0.75 && rnd() < 0.3) continue;                   // ragged edges
        heatAt(k, o, (1 - r) * 0.6 + (1 - t) * 0.6 + (rnd() - 0.5) * 0.15);
      }
    }
    if (big) {
      // the white-hot core right at the muzzle
      for (const [cx, cy] of [[0, 0], [1, 0], [0, -1], [0, 1], [1, -1], [1, 1]]) heatAt(cx, cy * Math.min(1, W / 1.4), 1.3);
      // side jets: gas escaping at the muzzle, short and bright, swept a little forward
      const jets = f.jets === 4 ? [0.8, -0.8, 2.2, -2.2] : f.jets === 2 ? [1.1, -1.1] : [];
      for (const ja of jets) {
        const n = 2 + Math.round(rnd() * (f.jets === 4 ? 2 : 1.5)), dx = Math.cos(ja), dy = Math.sin(ja);
        for (let k = 1; k <= n; k++) heatAt(0.5 + dx * k, dy * k, 0.95 - k / n * 0.6);
      }
    }
    const shade = big ? h => h > 1.05 ? '#ffffff' : h > 0.85 ? '#fff4c4' : h > 0.62 ? '#ffd877' : h > 0.4 ? '#ffaa42' : '#e8752c'
                      : h => h > 0.9 ? '#ffe39a' : h > 0.65 ? '#ffb552' : h > 0.4 ? '#f08a34' : '#c85c22';
    const list = [...px.values()].sort((p, q) => p[2] - q[2]);
    for (const [X, Y, h] of list) { g.fillStyle = shade(h); g.fillRect(X, Y, 1, 1); }
  }
  /** the reactive crosshair: each kind of gun has its own. st: {style, gap, punch, adsK, hit, kill, head, reload, blocked,
   *  empty, enemy, t, cone}. gap = how wide the next shot can go (px at the aim), cone = a shotgun's pellet spread (px).
   *  From the hip and down the sights each style has its own look; the two fade into each other as the sights come up. */
  const DIGIT = {0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', m: '000111111101101'};
  function drawCrosshair(g, x, y, st) {
    x = Math.round(x); y = Math.round(y);
    const gap = Math.round(st.gap + st.punch), sh = 'rgba(0,0,0,.55)';
    let col = st.empty ? (Math.floor(st.t * 8) % 2 ? '#ff6a4a' : '#ffffff') : st.enemy ? '#ffb4a0' : '#ffffff';
    if (st.blocked) col = '#c9c3ae';
    // pixel helpers: everything gets a 1 px drop shadow so it reads on sand and in the dark
    const P = (a, b, w, h, c = col) => { g.fillStyle = sh; g.fillRect(a + 1, b + 1, w, h); g.fillStyle = c; g.fillRect(a, b, w, h); };
    // a circle of n dots (n rounded to a multiple of 4 and offsets rounded away from the centre the same way on every side,
    // so it mirrors exactly); dash > 0 draws 8 short dashes of that many dots instead of a full ring
    const sr = v => Math.sign(v) * Math.round(Math.abs(v));
    const ring = (r, n, c = col, dash = 0) => {
      n = Math.max(4, Math.round(n / 4) * 4);
      // work out one quarter and mirror it into the other three, so rounding can't make one side differ
      const q = [];
      if (dash) for (let j = 0; j < 2; j++) for (let s = -(dash >> 1); s <= dash >> 1; s++) q.push((j + 0.5) / 8 * Math.PI * 2 + s / n * Math.PI * 2);
      else for (let k = 0; k <= n / 4; k++) q.push(k / n * Math.PI * 2);
      const seen = new Set();
      for (const a of q) {
        const ox = Math.round(Math.cos(a) * r), oy = Math.round(Math.sin(a) * r);
        for (const [mx, my] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const k = (mx * ox) + ',' + (my * oy);
          if (!seen.has(k)) { seen.add(k); P(x + mx * ox, y + my * oy, 1, 1, c); }
        }
      }
    };
    // four ticks starting d px out from the centre. An even thickness has no middle pixel, so its centre sits between
    // pixels x-1 and x (and y-1 and y): the ticks on the left and top then start one pixel further out to stay even.
    const ticks = (d, len, th = 1) => {
      const o = th % 2 ? 0 : 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const w = dx ? len : th, h = dy ? len : th;
        const ax = dx > 0 ? x + d : dx < 0 ? x - o - d - len + 1 : x - (th >> 1), ay = dy > 0 ? y + d : dy < 0 ? y - o - d - len + 1 : y - (th >> 1);
        P(ax, ay, w, h);
      }
    };
    const corners = (r, len = 2) => {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = x + sx * r, cy = y + sy * r;
        P(sx < 0 ? cx : cx - len + 1, cy, len, 1); P(cx, sy < 0 ? cy : cy - len + 1, 1, len);
      }
    };
    const dot = (c = col) => P(x, y, 1, 1, c);
    if (st.blocked) {
      // aim stopped by a wall: a closed bracket at the wall (the same for every gun)
      corners(3); dot();
    } else {
      const k = Math.max(0, Math.min(1, st.adsK || 0)), style = st.style || 'ticks';
      const hip = () => {
        switch (style) {
          case 'heavy':                          // magnum: short, thick ticks and a fat dot
            ticks(gap + 3, 3);                   // (one pixel wide, so it shares the dot's centre pixel)
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) P(x + dx * (gap + 2) - (dy ? 1 : 0), y + dy * (gap + 2) - (dx ? 1 : 0), dy ? 3 : 1, dx ? 3 : 1);
            P(x - 1, y, 3, 1); P(x, y - 1, 1, 3); break;
          case 'ring':                           // SMG: a ring of dots the size of the spray
            ring(gap + 3, Math.max(8, Math.min(20, Math.round((gap + 3) * 1.4)))); dot(); break;
          case 'cross':                          // rifle: a long, thin cross with a gap
            ticks(gap + 2, 6); dot(); break;
          case 'spread': {                       // shotgun: a dashed circle where the pellets go, corner marks inside it
            const r = Math.max(6, Math.round(st.cone || gap)) + 2;
            ring(r, Math.max(24, Math.min(48, Math.round(r * 2.4))), col, 3); corners(3, 2); break;
          }
          case 'scope':                          // marksman rifle from the hip: four faint corners far out
            g.globalAlpha *= 0.7; corners(gap + 4, 3); g.globalAlpha /= 0.7; dot(); break;
          default:                               // pistol: four ticks at the edge of the spread
            ticks(gap + 1, 4); dot();
        }
      };
      // the sights you can fit each have their own picture (attach.js: G.reticle)
      const digits = (n, X, Y, c) => { for (const ch of String(n)) { const f = DIGIT[ch]; for (let q = 0; q < 15; q++) if (f[q] === '1') P(X + q % 3, Y + (q / 3 | 0), 1, 1, c); X += 4; } };
      const red = st.enemy ? '#ffd23a' : '#ff3b30', ink = 'rgba(20,22,26,.9)', hair = (a, b, w, h) => { g.fillStyle = ink; g.fillRect(a, b, w, h); };
      const SIGHTS = {
        dot() { P(x - 1, y, 3, 1, red); P(x, y - 1, 1, 3, red); g.globalAlpha *= 0.25; ring(4, 16, red); g.globalAlpha *= 4; },
        holo() { ring(7, 40, red); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) P(x + dx * 9 - (dx < 0 ? 1 : 0), y + dy * 9 - (dy < 0 ? 1 : 0), dx ? 2 : 1, dy ? 2 : 1, red); dot(red); },
        heat() { const c = st.enemy ? '#ffffff' : '#ffb03a'; for (const s of [-1, 1]) { P(s < 0 ? x - 9 : x + 4, y, 6, 1, c); } P(x, y + 4, 1, 5, c); dot(c); g.globalAlpha *= 0.7; corners(13, 4); g.globalAlpha /= 0.7; ['#fff2b0', '#ffc23a', '#ff7a2a', '#d63a4a', '#8a1f7e', '#3a1a6e'].forEach((q, i) => P(x + 17, y - 9 + i * 3, 2, 3, q)); },
        combat() { for (let i = 0; i < 5; i++) { P(x - i, y + i, 1, 1, red); P(x + i, y + i, 1, 1, red); } for (const [d, w] of [[8, 5], [12, 3], [16, 1]]) hair(x - (w >> 1), y + d, w, 1); hair(x, y + 7, 1, 12); hair(x - 16, y, 9, 1); hair(x + 8, y, 9, 1); if (st.range) digits(st.range, x + 12, y + 8, '#ffffff'); },
        duplex() { hair(x - 6, y, 5, 1); hair(x + 2, y, 5, 1); hair(x, y - 6, 1, 5); hair(x, y + 2, 1, 5); for (const [a, b, w, h] of [[-15, -1, 9, 3], [7, -1, 9, 3], [-1, -15, 3, 9], [-1, 7, 3, 9]]) P(x + a, y + b, w, h, ink); ring(19, 56, 'rgba(20,22,26,.55)'); if (st.enemy) dot(red); },
        mil() { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let d = 2; d <= 26; d++) hair(x + dx * d, y + dy * d, 1, 1); for (let d = 5; d <= 21; d += 4) P(x + dx * d - (dy ? 1 : 0), y + dy * d - (dx ? 1 : 0), dy ? 3 : 1, dx ? 3 : 1); } ring(30, 88, 'rgba(20,22,26,.55)'); dot(red); if (st.range) digits(st.range, x + 12, y + 8, '#ffffff'); if (st.lead) { const [a, b] = st.lead; for (const [i, j] of [[0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, 3], [-1, 2], [1, 2], [-2, 1], [2, 1]]) P(Math.round(a) + i, Math.round(b) + j, 1, 1, '#ffd23a'); } },
        post() { for (let d = 0; d < 20; d++) { const w = d < 2 ? 1 : d < 8 ? 3 : 5; hair(x - (w >> 1), y + d, w, 1); } hair(x - 20, y, 17, 1); hair(x + 4, y, 17, 1); ring(23, 68, 'rgba(20,22,26,.6)'); if (st.enemy) dot(red); },
      };
      const ads = () => {
        if (st.sight && SIGHTS[st.sight]) { SIGHTS[st.sight](); return; }
        switch (style) {
          case 'heavy': {                        // a chevron sight: the tip is where it goes
            for (let i = 0; i < 4; i++) { P(x - i, y + i + 1, 1, 1); P(x + i, y + i + 1, 1, 1); }
            dot(); break;
          }
          case 'ring':                           // a small ring round the dot
            ring(Math.max(3, gap + 2), 10); dot(); break;
          case 'cross':                          // holographic sight: a circle, four nubs on it, a dot
            ring(6, 28); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) P(x + dx * 8, y + dy * 8, 1, 1); dot(); break;
          case 'spread': {                       // tight brackets either side, showing the pellet cone
            const r = Math.max(3, Math.round(st.cone || gap));
            for (const sx of [-1, 1]) { P(x + sx * r, y - 2, 1, 5); P(x + sx * (r - 1), y - 2, 1, 1); P(x + sx * (r - 1), y + 2, 1, 1); }
            dot(); break;
          }
          case 'scope': {                        // scope: thin cross hairs with mil dots, thick posts outside, a gap in the middle
            const L = 16, c2 = 'rgba(20,22,26,.9)';
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              for (let d = 2; d <= L; d++) { g.fillStyle = c2; g.fillRect(x + dx * d, y + dy * d, 1, 1); }
              for (let d = 5; d <= 13; d += 4) P(x + dx * d - (dy ? 1 : 0), y + dy * d - (dx ? 1 : 0), dy ? 3 : 1, dx ? 3 : 1);
              // thick posts outside the fine hairs, 4 long and 3 across, centred on the hair
              const px0 = dx > 0 ? x + L + 1 : dx < 0 ? x - L - 4 : x - 1, py0 = dy > 0 ? y + L + 1 : dy < 0 ? y - L - 4 : y - 1;
              P(px0, py0, dx ? 4 : 3, dy ? 4 : 3, c2);
            }
            ring(L + 6, 40, 'rgba(20,22,26,.55)');
            dot(st.enemy ? '#ff5a3c' : '#ff3b30'); break;
          }
          default:                               // pistol: four small corners close round the dot
            corners(Math.max(2, gap) + 1); dot();
        }
      };
      const a0 = g.globalAlpha;
      if (k < 1) { g.globalAlpha = a0 * (1 - k); hip(); }
      if (k > 0) { g.globalAlpha = a0 * k; ads(); }
      g.globalAlpha = a0;
    }
    // hit marker: diagonal ticks, red and bigger for a kill, a ring of dots for a headshot
    if (st.hit > 0) {
      const r = (st.kill ? 4 : 3) + Math.round((1 - st.hit) * 2), c = st.kill ? '#ff3b30' : '#ffffff';
      g.globalAlpha = Math.min(1, st.hit * 1.6);
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 0; k < 2; k++) P(x + dx * (r + k), y + dy * (r + k), 1, 1, c);
      if (st.head) ring(r + 4, 12, '#ffd84a');
      g.globalAlpha = 1;
    }
    // reload: a ring of dots filling clockwise
    if (st.reload >= 0) {
      const R = Math.max(7, gap + 5), N = 20, on = Math.floor(st.reload * N);
      for (let k = 0; k < N; k++) {
        const a = -Math.PI / 2 + k / N * Math.PI * 2;
        P(x + sr(+(Math.cos(a) * R).toFixed(6)), y + sr(+(Math.sin(a) * R).toFixed(6)), 1, 1, k < on ? '#ffd84a' : 'rgba(255,255,255,.28)');
      }
    }
  }

  global.Guns = {DEFS, ART, ANGLES, CAL_SHAKE, CAL, CATS, MODE_NAME, SPEC, cellSize, rating, hasMid, sheet, cellOf, point, castWall, Bullets, Casings, drawTracer, drawFlash, drawCrosshair, mixHex};
})(typeof window !== 'undefined' ? window : globalThis);
