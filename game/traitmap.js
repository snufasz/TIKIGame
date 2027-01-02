/*
 * traitmap.js: the rest of the characteristics (traits.js reads it): the branches that break off every path, a fourth path for everybody, where every step stands, what it hangs on, and its sign.
 */
(function (global) {
  'use strict';
  // name | what it is good for | what it costs you | what it does
  const MORE = {
    doctor: [`Clean Hands|Your wounds never get infected||#clean
        Stitches|You bleed half as fast||bleed*0.5`, `Antidote|Spores can not grow in you||#nospore
        Steady Dose|With nearly full health you hit 12% harder with everything||@full dmg*1.12 blade*1.12`, `Stretcher|Carrying somebody does not slow you down||#carry
        On My Way|For 10 seconds after a teammate goes down you are 20% faster||@fallen speed*1.2`],
    engineer: [`Packed Lunch|Building does not make you hungry||#nofood
        Soft Hammer|Nobody hears you build||#quietbuild`, `Good Aim|You shoot 15% straighter yourself||spread*0.85
        Covering Fire|Close to something you built you reload 25% faster||@built reload*1.25`, `Watch Your Step|Traps do nothing to you||#trapsafe
        Good Batteries|Your batteries last three times as long||cell*0.33`],
    militant: [`Cold Blood|Near misses hardly rattle you||sup*0.35
        Long Shot|You hit 20% harder from far away||#farshot`, `Strong Throw|You throw a quarter further||reach*1.25
        Shock And Awe|Your blasts do 20% more||boomDmg*1.2`, `Bare Steel|You hit 20% harder by hand||blade*1.2
        Soft Steps|Your steps are heard from much closer||noise*0.6`],
    commander: [`Follow Me|Your team is 12% faster close to your order||#ogo
        Shared Rations|Teammates close to you get hungry and thirsty half as fast||~food*0.5 water*0.5`, `Night Watch|In the dark you are noticed from closer||@night seen*0.7
        Spare Cells|Your batteries last twice as long||cell*0.5`, `Medals|15% more Honor at the end of a run||#honor
        Teacher|Your Points come in 25% faster||#learn`],
    assassin: [`Bleed Out|What you cut keeps losing health for a while||#bleedhit
        Butcher|Kills by hand heal you a little||#killheal`, `Light Clothes|In light armour (under 12) you are noticed and heard from closer||@light seen*0.7 noise*0.7
        Thin Air|Gas does a third less to you||gasHurt*0.66`, `Nothing On Me|In light armour (under 12) you are 6% faster||@light speed*1.06
        Keep Running|Broken bones and sprains do not slow you down||#nolimp`],
    specialist: [`Ear Plugs|Blasts never leave your ears ringing||#noring
        Blast Suit|Blasts do half of that again to you||boomHurt*0.5`, `Tracers|One bullet in twelve sets what it hits on fire||#hotshot
        Heat Haze|Close to a fire you take 20% less||@fire hurt*0.8`, `Quick Sling|For 4 seconds after you swap weapons you reload 30% faster||@swap reload*1.3
        Gunsmith|Your guns jam and wear out half as much||jam*0.5 wear*0.5`],
    brawler: [`Footwork|You are 5% faster||speed*1.05
        Bob And Weave|Every 12 seconds one hit does nothing at all||#dodge`, `Scar Tissue|You bleed half as fast||bleed*0.5
        Bear Hug|Tikis that claw you hurt themselves||#thorns`, `Big Eater|Eating heals you||#eatheal
        Liquid Courage|With alcohol in you, you hit 25% harder by hand and take 10% less||@drunk blade*1.25 hurt*0.9`],
    survivor: [`Night Shift|In the dark you are 6% faster and quieter||@night speed*1.06 noise*0.7
        Storyteller|15% more Honor at the end of a run||#honor`, `Camp Cook|Eating heals you||#eatheal
        Clean Water|Your wounds never get infected||#clean`, `Some Building|You build and craft 30% faster, for 10% less||craftT*1.3 buildT*1.3 cost*0.9
        Some Throwing|You throw 15% further, and your blasts do 15% more||reach*1.15 boomDmg*1.15`],
    guard: [`Deep Roots|Standing still you slowly heal||@still mend+0.3
        Plate On Plate|In heavy armour (30 or more) you take 15% less||@heavy hurt*0.85`, `First Aid|You heal others 1.5x as much, and everything 20% faster||healO*1.5 healT*1.2
        Alarm Bell|For 10 seconds after a teammate goes down you take 40% less||@fallen hurt*0.6`, `Unbothered|Near misses hardly rattle you||sup*0.3
        Long Burst|The last quarter of a magazine hits 25% harder||@lastmag dmg*1.25`],
  };
  const P = (n, d, s) => ({n, d, s}), FOURTH = {
    doctor: P('Combat Medic', 'Still dangerous', `Sidearm|You reload 12% faster||reload*1.12
        Anatomy|Hits in the head do 20% more||head*1.2
        Scalpel|You hit 15% harder by hand and swing 10% faster||blade*1.15 swing*1.1
        Not My Patient|Under a third of your health you take 40% less||@low hurt*0.6`),
    engineer: P('Machinist', 'Heavy things', `Tool Belt|You carry 20% more||carry*1.2
        Good Swing|You hit 15% harder by hand||blade*1.15
        Work Gloves|Fire and blasts do a quarter less to you||fireHurt*0.75 boomHurt*0.75
        Iron Man|In heavy armour (30 or more) you take 20% less||@heavy hurt*0.8`),
    militant: P('Old Soldier', 'Boots and bread', `Good Boots|You sprint 6% faster||run*1.06
        Bandolier|You carry 20% more||carry*1.2
        Field Training|You treat wounds 25% faster||healT*1.25
        Die Hard|Under a third of your health you take 40% less and reload 30% faster||@low hurt*0.6 reload*1.3`),
    commander: P('Officer', 'A pistol of your own', `Drill|You reload 12% faster||reload*1.12
        Steady Hand|You shoot 15% straighter||spread*0.85
        Target Practice|Hits in the head do 20% more||head*1.2
        Calm Voice|While you stand still, you and everybody close to you shoot 20% straighter and reload 15% faster||@still spread*0.8 reload*1.15 ~spread*0.8 reload*1.15`),
    assassin: P('Marksman', 'From far away', `Patience|Standing still you shoot 25% straighter||@still spread*0.75
        Hollow Points|Hits in the head do 25% more||head*1.25
        One Breath|The first third of a magazine hits 25% harder||@fullmag dmg*1.25
        Out Of Nowhere|While you are hidden your shots hit 40% harder||@hidden dmg*1.4`),
    specialist: P('Sapper', 'Eyes on the ground', `Careful Feet|Traps do nothing to you||#trapsafe
        Mean Traps|Your traps hurt half as much again||#traps
        Breacher|Your shoves are 30% harder||push*1.3
        Minefield|Your traps fill themselves up again||#refill`),
    brawler: P('Wrestler', 'Nobody gets up', `Strong Arms|Your shoves are 25% harder||push*1.25
        Big Lungs|Your breath comes back 30% faster||stamR*1.3
        Shake It Off|Broken bones and sprains do not slow you down||#nolimp
        Last In The Ring|With nobody around you, you hit 25% harder by hand and take 15% less||@alone blade*1.25 hurt*0.85`),
    survivor: P('Learner', 'Every day a lesson', `Curious|Your Points come in 25% faster||#learn
        Early Bird|By day you are 5% faster and reload 10% faster||@day speed*1.05 reload*1.1
        Home Body|Under a roof you take 12% less||@inside hurt*0.88
        Nine Lives|When you would die you get up again by yourself. Once every 6 minutes||#second`),
    guard: P('Warden', 'With the shield up', `Swinging Gate|You hit 20% harder by hand||blade*1.2
        Ram|Your shoves are 35% harder, and you shove 20% more often||push*1.35 shove*1.2
        Hot Coals|Fire does half to you, blasts a third less||fireHurt*0.5 boomHurt*0.67
        Hold The Door|Under a roof you take 20% less and hit 15% harder with everything||@inside hurt*0.8 dmg*1.15 blade*1.15`),
  };
  // where every step stands (x,y from the middle) and what it hangs on: '-' the middle itself, 3 or 3+4 (one of them is enough) of the same path, 1.6 of another path
  const SHAPE = {
    doctor: {line: 'pulse', node: 'round', at: ['0,-170,- -66,-275,0 66,-275,0 -66,-390,1 66,-390,2 0,-505,3+4 -195,-390,3 -310,-390,6', '180,0,- 300,-62,0 300,62,0 425,-62,1 425,62,2 550,0,3+4 425,-190,3 545,-190,6', '-180,0,- -300,-62,0 -300,62,0 -425,-62,1 -425,62,2 -550,0,3+4 -425,190,4 -545,190,6', '0,170,- -66,275,0 66,275,0 0,385,1+2']},
    engineer: {line: 'elbow', node: 'square', at: ['-125,-170,- -250,-170,0 -125,-290,0 -375,-170,1 -250,-290,1+2 -500,-290,3+4 -125,-410,2 -250,-410,6', '125,-170,- 125,-290,0 250,-170,0 250,-290,1 375,-170,2 500,-290,3+4 250,-410,3 375,-410,6', '-190,0,- -315,0,0 -190,120,0 -440,0,1 -315,120,2 -565,120,3+4 -190,240,2 -315,240,6', '190,40,- 315,40,0 315,165,1 440,165,2']},
    militant: {line: 'straight', node: 'hexagon', at: ['0,-165,- 0,-285,0 0,-405,1 -120,-225,1 120,-225,1 0,-545,2 -120,-345,2 120,-345,2', '165,60,- 285,105,0 400,148,1 290,-25,1 205,205,1 535,198,2 405,18,2 320,250,2', '-165,60,- -285,105,0 -400,148,1 -290,-25,1 -205,205,1 -535,198,2 -405,18,2 -320,250,2', '0,175,- 0,290,0 -110,360,1 110,360,1']},
    commander: {line: 'double', node: 'star', at: ['0,-165,- 0,-285,0 -165,-270,1+2.6 -64,-395,1 64,-395,1 0,-515,3+4 165,-270,1 290,-345,6', '180,0,- 310,0,0 295,-150,1+0.6 435,-62,1 435,62,1 565,0,3+4 295,150,1 420,215,6', '-180,0,- -310,0,0 -295,150,1+3.2 -435,-62,1 -435,62,1 -565,0,3+4 -295,-150,1 -420,-215,6', '0,165,- 0,285,0 -165,270,1+1.6 0,410,1']},
    assassin: {line: 'web', node: 'diamond', at: ['-135,-110,- -205,-235,0 -270,-75,0 -330,-325,1 -365,-175,1+2 -490,-300,3+4 -225,-390,3 -345,-465,6', '135,-110,- 205,-235,0 270,-75,0 330,-325,1 365,-175,1+2 490,-300,3+4 480,-110,4 600,-180,6', '135,110,- 205,235,0 270,75,0 330,325,1 365,175,1+2 490,300,3+4 480,80,2 600,150,6', '-135,110,- -205,235,0 -290,85,0 -355,225,1+2']},
    specialist: {line: 'spark', node: 'burst', at: ['0,-165,- -125,-265,0 0,-295,0 125,-265,0 -185,-385,1 0,-540,6+7 -62,-415,2 62,-415,2', '170,45,- 250,-75,0 300,95,0 235,195,0 370,-120,1 565,90,6+7 425,40,2 425,160,2', '-170,45,- -250,-75,0 -300,95,0 -235,195,0 -370,-120,1 -565,90,6+7 -425,40,2 -425,160,2', '0,170,- -85,275,0 85,275,0 0,385,1+2']},
    brawler: {line: 'thick', node: 'rough', at: ['-170,-40,- -300,-60,0 -425,-115,1 -520,-215,2 -300,-190,1 -540,-360,3 -380,40,1 -505,60,6', '170,-40,- 300,-60,0 425,-115,1 520,-215,2 300,-190,1 540,-360,3 380,40,1 505,60,6', '0,165,- -120,230,0 120,230,0 -235,310,1 235,310,2 0,330,1+2 -355,250,3 355,250,4', '0,-165,- -90,-275,0 90,-275,0 0,-385,1+2']},
    survivor: {line: 'branch', node: 'leaf', at: ['-165,-55,- -290,-120,0 -285,25,0 -400,-215,1 -430,-60,1+2 -560,-150,4 -395,105,2 -525,85,6', '15,-165,- -60,-280,0 90,-290,0 -165,-370,1 -10,-400,1+2 -75,-525,3+4 175,-395,2 240,-505,6', '165,-45,- 285,-135,0 300,30,0 385,-245,1 430,-50,2 555,-130,4 400,135,2 530,110,6', '-10,170,- -140,235,0 125,245,0 -15,330,0']},
    guard: {line: 'chain', node: 'shield', at: ['0,-165,- -125,-200,0 125,-200,0 -65,-310,0+1 65,-310,0+2 0,-430,3+4 -190,-310,1 -255,-420,6', '-175,0,- -300,-65,0 -300,65,0 -425,0,1+2 -425,-130,1 -550,-65,3+4 -425,130,2 -330,235,6', '175,0,- 300,-65,0 300,65,0 425,0,1+2 425,-130,1 550,-65,3+4 425,130,2 330,235,6', '0,175,- -110,240,0 110,240,0 0,350,1+2']},
  };
  // the sign of every step (traiticons.js), path after path
  const SIGN = {
    doctor: 'hand.shield cross.boot pulse.up bolt.clock clock.two heart.back bandage.shield drop.half|flask.plus flask.half pill.up pill.inf gasmask.shield syringe.bolt lungs.shield target.heart|drop.people heart.people eye.people shield.people bed.people lifebuoy.star bed.boot boot.people|gun.up skull.plus knife.plus shield.low',
    engineer: 'wall.up hammer.clock house.shield recycle.plus wrench.moon fort.star meat.bag hammer.no|mag.two scope.wide turret.clock turret.flame plate.up turret.two target.eye mag.roof|gun.shield gear.plus trap.up gun.star bench.bag battery.inf boot.shield battery.up|belt.up axe.up hand.flame vest.up',
    militant: 'target.clock mag.up swap.skull pierce.wide skull.up target.star wind.no scope.up|gun.boot recoil.down door.gun mag.low boot.clock bullet.inf grenade.wide burst.up|knife.clock knife.up drop.plus slash.wide fall.fist axe.skull slash.up print.no|boot.up bag.up cross.clock skull.low',
    commander: 'swap.people shield.ring boot.ring target.ring bandage.people flag.skull flag.boot fork.people|radio.wide skull.eye ear.up crate.down flag.two mortar.star moon.eye battery.two|plate.heart coin.down star.people anchor.shield lock.shield helmet.star medal.up book.people|mag.clock target.plus skull.gun bell.people',
    assassin: 'knife.back wind.up boot.skull slash.clock heart.fist hood.star drop.skull meat.skull|print.down hood.clock moon.skull gun.no ghost.low ghost.star feather.eye gasmask.half|boot.wide bullet.boot lungs.up arm.boot drop.boot jump.star feather.boot bone.boot|target.lock skull.bolt mag.star hood.gun',
    specialist: 'arm.wide bag.two burst.plus pin.clock ear.bolt grenade.star ear.no vest.flame|flame.shield flame.clock boot.flame flame.fist fist.flame teeth.flame bullet.flame flame.heart|bag.plus swap.fist belt.clock bullet.bag gasmask.down swap.star swap.clock wrench.gun|trap.no trap.fist door.fist trap.inf',
    brawler: 'fist.star fist.clock fist.up chain.fist wall.skull fall.star boot.fist jump.shield|helmet.up heart.clock vest.gun weight.shield rage.bolt rage.star drop.down claws.shield|axe.clock people.skull meat.heart horns.boot rage.low axe.star fork.heart beer.fist|arm.up lungs.plus bone.no anchor.star',
    survivor: 'bag.skull recycle.up coin.people weight.up battery.clock crate.star moon.boot book.star|meat.clock leaf.shield drop.no fork.shield heart.plus tent.star fork.plus bottle.shield|pill.plus knife.bolt gun.plus hood.down shield.plus star.star hammer.plus grenade.plus|book.up sun.boot roof.shield heart.two',
    guard: 'anchor.plus lungs.clock shield.lock trap.shield vest.inf shield.star leaf.heart vest.two|bell.fist shield.wide claws.people bed.up fist.back wall.people cross.people bell.shield|recoil.no weight.plus scope.lock belt.plus boot.plus flame.gun ear.shield mag.bolt|door.up horns.up flame.no door.shield',
  };
  global.TraitMap = {MORE, FOURTH, SHAPE, SIGN};
})(typeof window !== 'undefined' ? window : globalThis);
