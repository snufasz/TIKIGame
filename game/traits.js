/*
 * traits.js: CHARACTERISTICS. Nine archetypes, four paths for each of them, and what every step of a path does. No picture here (traitui.js draws the tree, traitfx.js does what the steps say in the game).
 *   Traits.LIST -> [{k, n: name, d: what he is, good: [..], bad: [..], e: effects, c: colour, set: what he wears, hand: what he holds, paths: [{n, d, nodes: [{id, n, good, bad, e, icon, cost, need: [ids]}]}]}]      Traits.BY[k], Traits.NODE[id]
 *   a build is {a: archetype, n: [ids in the order they were taken]}; Traits.pack(build) / unpack(text)
 *   Traits.price(build, id) what the next step costs him, Traits.spent(build), Traits.why(build, id, points) -> '' (he can), 'have', 'need' (not connected yet), 'points'
 *   Traits.stats(build, has) -> {v: numbers the game multiplies with (BASE), f: {special things}, aura: [...]}      has(condition) -> is that so right now
 *   Purse: points() earned ever, buy(), worth(honor) the price of one, slot(), build(slot), keep(slot, build), seen()
 * An outfit place has a build of its own, and every one of them may spend all the points you have: nothing is ever lost by trying.
 *
 * Effects are written as 'stat*1.2', 'stat+0.3' or '#thing', one behind the other; '@when' in front of some of them: only while that is so; '~': for the others close to you instead of you.
 */
(function (global) {
  'use strict';
  /** hurt: everything that hurts you; gunHurt, clawHurt (claws and blades), boomHurt, fireHurt, gasHurt; bleed: how fast you lose blood; mend: health a second; heal, healT (how fast), healO (on others); run: only sprinting; stam: how long your arms last, stamR: how fast that comes back;
   *  kick: recoil; blade: by hand, swing: how fast; shove: how soon again, push: how hard; noise, seen: how far away you're noticed; reach: how far you throw; knock: how far you're thrown about; sup: how much near misses rattle you; cost: what making things takes; built: health of what you build; jam, wear: your guns */
  const BASE = {hurt: 1, gunHurt: 1, clawHurt: 1, boomHurt: 1, fireHurt: 1, gasHurt: 1, bleed: 1, mend: 0, heal: 1, healT: 1, healO: 1, speed: 1, run: 1, stam: 1, stamR: 1, reload: 1, dmg: 1, head: 1, spread: 1, kick: 1, blade: 1, swing: 1, shove: 1, push: 1, noise: 1, seen: 1, reach: 1, boomDmg: 1, food: 1, water: 1, craftT: 1, buildT: 1, cost: 1, built: 1, knock: 1, apart: 1, price: 1, carry: 1, cold: 1, sup: 1, jam: 1, wear: 1, cell: 1};
  const COST = [2, 3, 3, 5, 5, 9], DEAR = [1, 1.6, 2.4, 3.2];          // (a second path costs more than half again, a third one nearly two and a half times as much, a fourth more than three times)
  // name | what it is good for | what it costs you | what it does | icon
  const A = (k, n, c, set, hand, d, good, bad, e, ...paths) => ({k, n, c, set, hand, d, good, bad, e, paths}), P = (n, d, s) => ({n, d, s});
  const RAW = [
    A('doctor', 'Doctor', '#7ad8b0', 'medic', 'medkit', 'Keeps everybody going, himself too',
      ['Medicine heals you 1.5x as much', 'You use it 1.25x as fast', 'You heal others 1.75x as much', 'Mixes his own syringes', 'The defibrillator is easier', 'Sees how hurt everybody is'], [], 'heal*1.5 healT*1.25 healO*1.75 #mix #defib #vitals',
      P('Surgeon', 'Bringing people back', `Steady Hands|Getting hit no longer stops you from treating a wound||#sure|tweezers
        Walking Ward|You walk at full speed while you use medicine||#walkheal|bandage
        Deep Breaths|People you bring back get up with 70 health||#goodback|bloodbag
        Adrenaline|For 10 seconds after you bring somebody back you are 20% faster and take 30% less||@saved speed*1.2 hurt*0.7|syringe
        Late Call|You can bring people back twice as long after they died||#late|defib
        Second Heartbeat|When you would die you get up again by yourself. Once every 6 minutes||#second|aedmodule`),
      P('Chemist', 'What is in the needle', `Third Ingredient|You can put three things into one syringe, not two||#mix3|extract
        Clean Lab|Making medicine takes half as much||#medcheap|alcohol
        Fast Acting|Everything you take works 20% faster and 20% stronger||heal*1.2 healT*1.2|pills
        Careful Doses|One time in three the medicine you use is not used up||#thrift|antiseptic
        Strong Lungs|Gas does half as much to you||gasHurt*0.5|gasmask
        Overdose|For 15 seconds after any medicine you hit 25% harder with everything and run 10% faster||@dosed dmg*1.25 blade*1.25 speed*1.1|morphine`),
      P('Caretaker', 'Everybody close to you', `Good Company|Teammates close to you bleed half as fast||~bleed*0.5|tourniquet
        Shared Relief|Half of what you heal on others heals you too||#shared|salve
        Check-up|You always see where hurt teammates are, however far away||#farvitals|comms
        Safe Hands|Teammates close to you take 10% less||~hurt*0.9|medic_torso
        Bedside|Teammates close to you slowly heal||~mend+0.35|coffee
        Nobody Dies Today|A teammate close to you who would die stays alive. Once every 4 minutes for each of them||~#lifeline|medkit`)),
    A('engineer', 'Engineer', '#ffb03a', 'lumber', 'buildhammer', 'Builds, and lets what he built do the work',
      ['Starts with a crafting bench and a hammer', 'Builds and crafts 2x as fast', 'What he builds holds 1.75x as much', 'Making things takes a quarter less', 'Can build a sentry gun'], [], 'craftT*2 buildT*2 cost*0.75 built*1.75 #kit #sentry',
      P('Builder', 'Walls that hold', `Thick Planks|What you build holds 40% more||built*1.4|planks
        Quick Hammer|You build 50% faster still||buildT*1.5|hammer
        Home Ground|Close to something you built you take 15% less||@built hurt*0.85|rope
        Recycler|Taking things apart gives half as much again||apart*1.5|scrap
        Night Shift|What you built slowly repairs itself||#mendbuilt|repairkit
        Fortress|Close to something you built, you and your team take a quarter less and shoot 15% harder||@built hurt*0.75 dmg*1.15 ~hurt*0.8 dmg*1.1|steelplate`),
      P('Gunner', 'Your sentry guns', `Bigger Box|Sentries hold twice as many bullets||#sbox|ammo9
        Long Barrel|They see and shoot a third further||#sfar|barrel
        Fast Motor|They shoot 35% faster||#sfast|motor
        Hot Rounds|What they hit sometimes catches fire||#shot|coal
        Armour Plates|They hold twice as much||#sshell|sheet
        Twin Barrels|Every shot is two shots, and you can have three sentries||#stwin|twinpistol`),
      P('Tinkerer', 'Things nobody sells', `Good Tools|Guns in your hands jam and wear out half as much||jam*0.5 wear*0.5|oil
        Spare Parts|One time in four you get one more of what you make||#extra|gears
        Trap Maker|Your traps hurt half as much again||#traps|spikes
        Own Work|Guns you made yourself shoot 20% harder||#own|pipepistol
        Pocket Bench|What needs a crafting bench you can make anywhere||#bench|kit_bench
        Never Empty|Your traps and sentries fill themselves up again||#refill|battery`)),
    A('militant', 'Militant', '#c8d06a', 'carrier', 'm16', 'Lives by his gun',
      ['Reloads 1.225x as fast', 'Starts with a handgun', '1.1x health', 'Swaps a magazine in no time if it was not empty', 'His shove is a knife'], ['15% weaker with melee weapons'], 'reload*1.225 blade*0.85 hurt*0.91 #pistol #quickmag #knife',
      P('Rifleman', 'One shot at a time', `Held Breath|Standing still you shoot 20% straighter||@still spread*0.8|scope4
        Fresh Magazine|The first third of a magazine hits 20% harder||@fullmag dmg*1.2|m16mag
        Follow Up|For 5 seconds after a kill you reload 30% faster||@kill reload*1.3|spring
        Straight Through|Your bullets go through one more body||#pierce|ammo308
        Headhunter|Hits in the head do 35% more||head*1.35|skullmask
        Marksman|A kill with a hit in the head puts three bullets back into your gun||#headback|reddot`),
      P('Stormtrooper', 'Through the door first', `Ready Gun|Your gun is up at once after a sprint||#ready|mp5
        Firm Grip|Guns kick 30% less||kick*0.7|vgrip
        Point Blank|You hit 25% harder from close up||#close|mossberg
        Last Rounds|The last quarter of a magazine hits 35% harder||@lastmag dmg*1.35|ammo45
        Push On|For 4 seconds after you reload you are 12% faster||@reload speed*1.12|assaultpack
        Bullet Storm|Four kills in 6 seconds, and for 5 seconds you use no bullets||#storm|ammo556`),
      P('Knife', 'What your other hand does', `Quick Draw|The knife is ready 35% sooner||shove*1.35|switchblade
        Deep Cut|It hurts 50% more||#knife2|knife
        Blood Price|Every kill with it heals you||#knifeheal|bloodbag
        Wide Cut|Everybody in front of you gets all of it||#knifewide|machete
        Off Balance|Whoever it hits goes down||#knifefall|cleaverpole
        Executioner|It kills any ordinary tiki with less than two thirds of its health||#execute|katana`)),
    A('commander', 'Commander', '#6ab0ff', 'swat', 'comms', 'Sees everything, tells everybody',
      ['Sees his team on the map, up to 200 m away', 'Puts waypoints on everybody\u2019s map', 'Middle mouse button: gives orders', 'Takes 1.25x less damage'], [], 'hurt*0.8 #mates #order',
      P('Leader', 'Your orders are worth something', `Stay Close|Teammates close to you reload 12% faster||~reload*1.12|shellcarrier
        Hold The Line|Your team takes 15% less close to your order||#ohold|rope
        Double Time|Teammates close to you are 6% faster||~speed*1.06|energydrink
        Aim Here|Your team hits 15% harder close to your order||#oaim|laser
        Help Each Other|Teammates close to you treat wounds 50% faster||~healT*1.5|bandage
        Last Stand|When a teammate goes down, everybody close to you hits 30% harder and takes 30% less for 10 seconds||@fallen hurt*0.7 dmg*1.3 blade*1.3 ~hurt*0.7 dmg*1.3 blade*1.3|shellflare`),
      P('Radio', 'Ears everywhere', `Long Range|You see your team anywhere on the map||#farmap|walkie
        Spotter|Special tikis within 100 m show on your map||#spot|farsight
        Good Ears|Strangers and enemies within 80 m show on your map||#ears|circuit
        Supply Line|A new order: supplies. Bullets, food and medicine come down there. Once every 6 minutes||#supply|hikingpack
        Two Plans|Two orders at a time, and they last twice as long||#orders2|paper
        Mortar|A new order: mortar. Six shells come down there. Once every 5 minutes||#mortar|dynamite`),
      P('Veteran', 'You have seen worse', `Old Scars|You take 8% less||hurt*0.92|heavy_torso
        Haggler|Traders ask a quarter less||price*0.75|shells12
        From The Front|With teammates close to you, you hit 15% harder||@mates dmg*1.15 blade*1.15|ak47
        Unshaken|Near misses hardly rattle you, and nothing throws you far||sup*0.35 knock*0.7|chocolate
        Alone Is Fine|With nobody around you take 15% less||@alone hurt*0.85|flashlight
        Iron Will|Under a third of your health you take half||@low hurt*0.5|steelbar`)),
    A('assassin', 'Assassin', '#b48cff', 'recon', 'katana', 'Nobody sees him coming',
      ['1.12x as fast', 'Melee weapons hurt 30% more', 'Noticed from much closer', 'Hides by not running and not making noise', 'Gets his breath back faster'], ['0.9x health'], 'speed*1.12 blade*1.3 seen*0.65 hurt*1.11 stamR*1.35 #hide',
      P('Blade', 'One is enough', `Backstab|While you are hidden you hit 60% harder by hand||@hidden blade*1.6|knife
        Light Feet|Swings and shoves cost a quarter less breath||stam*1.34|recon_legs
        Flow|For 5 seconds after a kill you are 15% faster||@kill speed*1.15|redrush
        Quick Wrist|You swing 20% faster||swing*1.2|switchblade
        Clean Cut|With nearly full health you hit 25% harder by hand||@full blade*1.25|katana
        Reaper|Killing by hand does not give you away, and gives you all your breath back||#reaper|bone_head`),
      P('Ghost', 'Not there', `Soft Soles|Your steps are heard from half as far||noise*0.5|strips
        Quick To Vanish|You hide after half the time||#hidefast|smoke
        Night Owl|In the dark you are noticed from much closer||@night seen*0.6|nightvision
        Silent Work|Guns with a silencer do not give you away||#hideshot|suppistol
        Slip Away|Under a third of your health they lose sight of you||@low seen*0.3|balaclava
        Gone|Hit when you are low, you vanish for 5 seconds. Once every 90 seconds||#vanish|ghillie_torso`),
      P('Runner', 'Too fast to hold on to', `Long Legs|You sprint 8% faster||run*1.08|sports_legs
        Hard To Hit|While you sprint bullets do 30% less||@running gunHurt*0.7|desert_legs
        Second Wind|Your breath comes back 40% faster||stamR*1.4|energybar
        Shoulder Past|You can shove again 40% sooner||shove*1.4|sports_torso
        Slippery|Nothing holds you back for long||knock*0.5 #slip|oil
        Untouchable|Every 12 seconds one hit does nothing at all||#dodge|feather`)),
    A('specialist', 'Specialist', '#ff7a4a', 'flak', 'grenade', 'Has the right thing for it',
      ['Throws 1.4x as far', 'Cooks grenades', '2x less from blasts', '2x less from fire', 'One more slot to swap to'], [], 'reach*1.4 boomHurt*0.5 fireHurt*0.5 #cook #third',
      P('Grenadier', 'Loud answers', `Strong Arm|You throw a quarter further still||reach*1.25|grenade
        Deep Pockets|One grenade in four is not used up||#nadeback|slingbag
        Bigger Bang|Your blasts do 25% more||boomDmg*1.25|dynamite
        Quick Pin|You are ready to throw twice as fast||#pin|impact
        Ringing Ears|Whatever lives through your blast is stunned||#bstun|flashbang
        Cluster|Your frag grenades break up into three small ones||#cluster|shellcluster`),
      P('Firebug', 'It is warm here', `Fireproof|Fire does less than half of that to you||fireHurt*0.4|hazmat_torso
        Slow Burn|Fires you start burn half as long again||#longfire|fuel
        Warm Up|Close to a fire you are 12% faster||@fire speed*1.12|matches
        Fuel|Close to a fire you hit 20% harder with everything||@fire dmg*1.2 blade*1.2|molotov
        Hot Hands|What you hit by hand sometimes catches fire||#hothands|torch
        Walking Fire|Tikis that claw you catch fire||#firethorn|incendiary`),
      P('Quartermaster', 'Always one more', `Big Pockets|You carry 30% more||carry*1.3|hikingpack
        Loaded Hands|For 4 seconds after you swap weapons you hit 20% harder||@swap dmg*1.2 blade*1.2|deagle
        Ammo Belt|You reload 15% faster||reload*1.15|ammo762x39
        Scrounger|Tikis you kill sometimes drop bullets for your gun||#ammofind|shells12
        Gas Kit|Gas does less than half to you||gasHurt*0.4|gasmask
        One Man Army|The guns you swapped away reload themselves||#stowload|kit93r`)),
    A('brawler', 'Brawler', '#ff5a5a', 'sports', 'bat', 'Hits first, falls last',
      ['1.65x health', '1.35x less from claws and blades', 'Shoves 1.5x as often', 'His arms last 1.4x as long', 'Hits 1.2x as fast and 1.25x as hard'], ['Guns do 15% less and are harder to aim', 'Only ever one slot to swap to'], 'hurt*0.606 clawHurt*0.74 dmg*0.85 spread*1.35 shove*1.5 stam*1.4 blade*1.25 swing*1.2 #one',
      P('Boxer', 'Bare hands', `Bare Knuckles|With nothing in your hand your shove hits like a hammer||#fists|leather_torso
        Jab|You shove a third more often||shove*1.33|knuckles
        Haymaker|Your shoves are 40% harder||push*1.4|brick
        Combo|Every hit by hand makes the next one 6% harder, up to 30%||#combo|chain
        Wall Slam|Tikis you shove into a wall take twice as much||#slam|hammerhead
        Knockout|Your shove knocks down every ordinary tiki||#ko|sledgehammer`),
      P('Tank', 'Let them come', `Thick Skin|Claws and blades do 15% less||clawHurt*0.85|leather
        Big Heart|When nothing has hurt you for 8 seconds you slowly heal||@safe mend+0.6|coconut
        Walk Through|Bullets do 15% less and hardly rattle you||gunHurt*0.85 sup*0.35|steelplate
        Unmovable|Nothing throws you far||knock*0.35|leadbar
        Bad Temper|For 4 seconds after you are hit you hit 25% harder by hand||@hit blade*1.25|stonejaw
        Too Angry To Die|When you would die you go on for 6 seconds. Kill something in that time and you live. Once every 3 minutes||#angry|lastwind`),
      P('Berserker', 'Do not stop', `Blood Up|For 5 seconds after a kill you swing 15% faster||@kill swing*1.15|rawmeat
        Crowd Pleaser|With four or more of them around you, you hit 20% harder by hand||@crowd blade*1.2|spikedbat
        Feast|Kills by hand heal you a little||#killheal|oxblood
        Charge|You sprint 10% faster||run*1.1|energydrink
        On The Edge|Under a third of your health you hit 40% harder by hand||@low blade*1.4|glassshiv
        Rampage|Five kills by hand in 8 seconds, and for 8 seconds you swing 35% faster and never get tired||#rampage|fireaxe`)),
    A('survivor', 'Survivor', '#d8c090', 'hoodie', 'bat', 'Good at staying alive, free to become anything',
      ['Hunger and thirst come 40% slower'], [], 'food*0.6 water*0.6',
      P('Scavenger', 'Nothing goes to waste', `Full Pockets|Tikis you kill drop something useful now and then||#scav|drawbag
        Take It Apart|Taking things apart gives 40% more||apart*1.4|screws
        Old Friends|Traders ask a fifth less||price*0.8|banana
        Strong Back|You carry a quarter more||carry*1.25|duffel
        Made To Last|Guns wear half as fast, batteries last twice as long||wear*0.5 cell*0.5|battery
        Lucky Find|What they drop is something good more often: medicine, grenades, magazines||#lucky|medkit`),
      P('Hardy', 'Made for bad weather', `Iron Stomach|Hunger and thirst come 30% slower still||food*0.7 water*0.7|beans
        Weatherproof|Cold and gas do far less to you||cold*0.4 gasHurt*0.7|hoodie_head
        Good Blood|You bleed half as fast||bleed*0.5|bandage
        Well Fed|Fed and watered you take 15% less and hit 10% harder||@fed hurt*0.85 dmg*1.1 blade*1.1|stew
        Slow Mend|You always heal a little||mend+0.25|herbs
        Last One Standing|With nobody around you take 30% less, hit 20% harder and are 5% faster||@alone hurt*0.7 dmg*1.2 blade*1.2 speed*1.05|torch`),
      P('Jack Of All Trades', 'A bit of everything', `Some Medicine|Medicine works 20% better and faster||heal*1.2 healT*1.2 healO*1.2|pills
        Some Steel|You hit 12% harder by hand and swing 8% faster||blade*1.12 swing*1.08|machete
        Some Lead|You shoot 8% harder and reload 10% faster||dmg*1.08 reload*1.1|g17
        Some Shadow|You are heard and noticed from a quarter closer||noise*0.75 seen*0.75|bandana
        Some Armour|You take 10% less||hurt*0.9|soft_torso
        Master Of None|Everything on this path gets better once more: medicine, steel, lead and armour||heal*1.2 healT*1.15 blade*1.12 dmg*1.1 reload*1.1 hurt*0.9 speed*1.04|matches`)),
    A('guard', 'Guard', '#8ab0c0', 'riot', 'riotshield', 'A wall with legs',
      ['2x less knockback', '1.35x less from bullets', '1.75x less from claws and blades', 'Never falls over while he lives'], ['15% slower'], 'knock*0.5 gunHurt*0.74 clawHurt*0.57 speed*0.85 #stand',
      P('Bulwark', 'Nothing gets past', `Wide Stance|You are thrown about even less||knock*0.5|riot_legs
        Long Breath|Your arms last 30% longer||stam*1.3|energybar
        Still As Stone|Standing still you take 20% less||@still hurt*0.8|brick
        Spikes|Tikis that claw you hurt themselves||#thorns|nails
        Good Straps|Your armour wears out half as fast||#armour|straps
        Second Skin|A shield takes the next 30 damage. It comes back when nothing has hit you for 12 seconds||#shield|jugg_torso`),
      P('Protector', 'Behind you it is safe', `Over Here|Tikis close to you go for you and not for your team||#taunt|shellflare
        Cover|Teammates close to you take 10% less||~hurt*0.9|riot_torso
        Body Block|With teammates close to you claws do 20% less||@mates clawHurt*0.8|heavy_legs
        Shoulder Carry|Carrying somebody does not slow you down||#carry|rope
        Payback|For 4 seconds after you are hit you hit 20% harder with everything||@hit dmg*1.2 blade*1.2|hammer
        Stand Behind Me|While you stand still everybody close to you takes a quarter less||@still ~hurt*0.75|eod_torso`),
      P('Heavy', 'Slow and loud', `Dug In|Guns kick 30% less||kick*0.7|stock
        Pack Mule|You carry 30% more||carry*1.3|hikingpack
        Walking Fort|Standing still you shoot 25% straighter||@still spread*0.75|bipod
        Big Belts|You reload 20% faster||reload*1.2|ammo308
        Used To It|You are 10% faster||speed*1.1|jugg_legs
        Red Barrel|The longer you keep shooting the harder it hits, up to 35%||#heat|m16drum60`)),
  ];
  const num = s => +s, read = t => { const L = []; let g = null; for (const w of t.trim().split(/\s+/)) { if (!w) continue; if (w[0] === '@' || w[0] === '~' || !g) { const when = w[0] === '@' ? w.slice(1) : ''; if (w[0] === '~') { g = {when: g ? g.when : '', near: true, v: {}, f: []}; L.push(g); } else { g = {when, near: false, v: {}, f: []}; L.push(g); } if (when) continue; } const q = w.replace(/^~/, ''), m = /^([a-zA-Z]+)([*+])([\d.]+)$/.exec(q); if (q[0] === '#') g.f.push(q.slice(1)); else if (m) g.v[m[1]] = [m[2], num(m[3])]; } return L; };
  const LIST = [], BY = {}, NODE = {};
  const {MORE, FOURTH, SHAPE, SIGN} = global.TraitMap, COST4 = [2, 3, 4, 7], costOf = (p, j) => p === 3 ? COST4[j] : j < 6 ? COST[j] : j === 6 ? 3 : 4;
  for (const r of RAW) {
    const a = {...r, fx: read(r.e), paths: []}, S = SHAPE[r.k], I = SIGN[r.k].split('|').map(q => q.split(' ')); a.line = S.line; a.node = S.node;
    [...r.paths, FOURTH[r.k]].forEach((p, i) => { const q = {n: p.n, d: p.d, i, nodes: []}, L = (p.s.trim() + (i < 3 ? '\n' + MORE[r.k][i] : '')).split('\n'), W = S.at[i].split(' '); L.forEach((line, j) => { const [n, good, bad, e] = line.trim().split('|'), [x, y, on] = W[j].split(','), need = on === '-' ? [] : on.split('+').map(z => r.k + (z.includes('.') ? z.replace('.', '') : i + z)), o = {id: `${r.k}${i}${j}`, a: r.k, p: i, j, n, good, bad, fx: read(e), e, icon: I[i][j], cost: costOf(i, j), need, x: +x, y: +y, last: j === (i < 3 ? 5 : 3)}; q.nodes.push(o); NODE[o.id] = o; }); a.paths.push(q); });
    LIST.push(a); BY[r.k] = a;
  }
  // ------------------------------------------------------------ builds
  const fair = b => { if (!b || !BY[b.a]) return null; const n = []; for (let more = true; more;) { more = false; for (const id of Array.isArray(b.n) ? b.n.slice(0, 40) : []) { const q = NODE[id]; if (q && q.a === b.a && !n.includes(id) && (!q.need.length || q.need.some(x => n.includes(x)))) { n.push(id); more = true; } } } return {a: b.a, n}; };
  const pack = b => b && BY[b.a] ? LIST.indexOf(BY[b.a]) + ':' + b.n.map(id => id.slice(-2)).join('') : '', unpack = s => { const m = /^(\d):((?:[0-3][0-7])*)$/.exec(typeof s === 'string' ? s : ''); if (!m || !LIST[m[1]]) return null; const a = LIST[m[1]].k; return fair({a, n: (m[2].match(/../g) || []).map(x => a + x)}); };
  /** how dear a path is for him: the first one he went down costs what it says, every other one more */
  const order = b => { const L = []; for (const id of b ? b.n : []) { const p = NODE[id].p; if (!L.includes(p)) L.push(p); } return L; }, dear = (b, p) => { const L = order(b), i = L.indexOf(p); return DEAR[i < 0 ? L.length : i]; };
  const price = (b, id) => Math.ceil(NODE[id].cost * dear(b, NODE[id].p)), spent = b => { let s = 0; const w = {a: b && b.a, n: []}; for (const id of b ? b.n : []) { s += price(w, id); w.n.push(id); } return s; };
  const why = (b, id, points) => { const q = NODE[id]; return !b || !q || q.a !== b.a ? 'need' : b.n.includes(id) ? 'have' : q.need.length && !q.need.some(x => b.n.includes(x)) ? 'need' : spent(b) + price(b, id) > points ? 'points' : ''; };
  const all = b => b ? [...BY[b.a].fx, ...b.n.flatMap(id => NODE[id].fx)] : [], mul = (v, g) => { for (const k in g.v) v[k] = g.v[k][0] === '*' ? v[k] * g.v[k][1] : v[k] + g.v[k][1]; };
  /** what it comes to right now. near: what the others close to him give him: [[group, from]..] */
  function stats(b, has = () => false, near = []) { const v = {...BASE}, f = {}, aura = []; for (const g of all(b)) { if (g.when && !has(g.when)) continue; if (g.near) { aura.push(g); continue; } mul(v, g); for (const k of g.f) f[k] = true; } for (const g of near) { mul(v, g); for (const k of g.f) f[k] = true; } return {v, f, aura}; }
  // ------------------------------------------------------------ what you have: kept on your own computer
  const get = (k, d) => { try { const s = localStorage.getItem(k); return s === null ? d : JSON.parse(s); } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } };
  const PER = 16, PITY = 120;          // one Point for every 16 Honor a run is worth; with less Honor than PITY in your pocket a Point is cheap
  const Purse = {PER, points: () => Math.floor(Math.max(0, +get('tikiPoints', 0) || 0)), part: () => { const p = Math.max(0, +get('tikiPoints', 0) || 0); return p - Math.floor(p); }, add: n => { if (n > 0) put('tikiPoints', Math.round(((+get('tikiPoints', 0) || 0) + n) * 1000) / 1000); }, bought: () => Math.max(0, +get('tikiPtBought', 0) || 0),
    /** what one Point costs in Honor: a base price, a bit more for every one you bought before, and more the more Honor you have. Hardly any Honor: the pity price */
    worth(honor, n = Purse.bought()) { const full = 40 + 1.5 * n + 0.08 * honor; return honor < PITY ? Math.round(Math.min(full, 15 + Math.min(35, 0.5 * n))) : Math.round(full / 5) * 5; }, pity: honor => honor < PITY,
    buy(U) { const p = Purse.worth(U.left()); if (U.left() < p || !U.pay(p)) return false; put('tikiPtBought', Purse.bought() + 1); Purse.add(1); return true; },
    slot: () => Math.max(0, Math.min(9, get('tikiSlot', 0) | 0)), wear: i => put('tikiSlot', i | 0), build: i => fair((get('tikiBuilds', {}) || {})[i]), keep(i, b) { const q = get('tikiBuilds', {}) || {}; if (b) q[i] = {a: b.a, n: b.n.slice()}; else delete q[i]; put('tikiBuilds', q); }, now: () => Purse.build(Purse.slot()), seen: () => !!get('tikiChSeen', 0), see: () => put('tikiChSeen', 1)};
  global.Traits = {LIST, BY, NODE, BASE, COST, DEAR, MODES: {standard: 1, endless: 1, warfield: 1}, fair, pack, unpack, price, spent, why, order, stats, all, Purse};
})(typeof window !== 'undefined' ? window : globalThis);
