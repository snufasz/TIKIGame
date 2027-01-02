/*
 * items.js — what every item is (name, weight, stack size, where it can be worn) and the inventory rules:
 * one hand, four body slots (head, torso, legs, back), pockets, and the containers that worn items bring with them
 * (a backpack, a chest rig's pouches). No drawing here: invui.js shows it, game.js puts items in the world.
 *
 *   const inv = new Inv.Inventory();
 *   inv.add(Inv.make('coconut', 3));              // stacks first, then the first free slot; returns what didn't fit
 *   inv.move({k: 'c', c: 'pockets', i: 0}, {k: 'hand'});
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- item definitions
  const DEFS = {
    flashlight: {name: 'Flashlight', cat: 'Tool', w: 0.4, cell: true, desc: 'A beam ahead of you. Needs a battery: drag one onto it. Click with it in hand to switch it.', stats: [['Beam', '40 m']]},
    battery: {name: 'Battery', cat: 'Tool', w: 0.1, battery: true, desc: 'A D cell. Drag it onto a flashlight, goggles or a defib to put it in; the old one comes out.', stats: [['Fits', 'Lamps, goggles, defibs'], ['Lasts', 'About 6 min of light']]},
    comms: {name: 'Headset radio', cat: 'Tool', w: 0.3, desc: 'A small radio on your vest with a microphone at your mouth. You talk to everybody who has a radio with both hands free, whatever you are holding. It passes on your voice and nothing of the noise round you.', stats: [['Talk', 'Always'], ['Listen', 'Always'], ['Range', 'Any']]},
    walkie: {name: 'Walkie talkie', cat: 'Tool', w: 0.35, desc: 'Hold it and every other one hears you and whatever is loud around you, however far off. Yours listens from inside your bags. A click with it in your hand switches it on or off.', stats: [['Talk', 'Held'], ['Listen', 'Bags'], ['Range', 'Any']]},
    torch: {name: 'Tiki torch', cat: 'Tool', w: 1.2, desc: 'Bamboo pole, oil basket, open flame. The tikis do not like it.', stats: [['Burn', '6 min']]},
    coconut: {name: 'Coconut', cat: 'Food', w: 0.6, stack: 5, use: 'drink', fx: ['#f2ece0', '#d9e6e8'], eff: {water: 15, food: 5}, desc: 'Hard shell, sweet water inside. Crack it on a rock, or on a zombie.'},
    beans: {name: 'Canned beans', cat: 'Food', w: 0.45, stack: 3, use: 'eat', fx: ['#8a3b1c', '#b5532c'], eff: {food: 25}, desc: 'Cold beans. Better than nothing, barely.'},
    energybar: {name: 'Energy bar', cat: 'Food', w: 0.08, stack: 6, use: 'eat', time: 1.6, fx: ['#c99a5a', '#8a5a2b'], eff: {food: 12}, desc: 'Oats, honey and a lot of sugar. Quick to eat.'},
    // more to eat and drink (foodart.py). uses: servings in it. Salty and dry things make you thirstier
    apple: {name: 'Apple', cat: 'Food', w: 0.18, stack: 4, use: 'eat', time: 2, fx: ['#f3e6b8', '#cf2f2c'], eff: {food: 9, water: 7}, desc: 'Somebody\u2019s orchard is still going without them.'},
    banana: {name: 'Banana', cat: 'Food', w: 0.15, stack: 4, use: 'eat', time: 1.6, fx: ['#f7ecc0', '#e8d27a'], eff: {food: 12, water: 2}, desc: 'Brown spots, still good.'},
    pineapple: {name: 'Pineapple', cat: 'Food', w: 1.1, stack: 2, use: 'eat', time: 4.5, fx: ['#f2c84a', '#e0a02c'], eff: {food: 22, water: 18}, desc: 'A lot of work with a knife, and worth it.'},
    bread: {name: 'Loaf of bread', cat: 'Food', w: 0.5, uses: 4, use: 'eat', time: 2, fx: ['#f3dcae', '#b8702c'], eff: {food: 12}, desc: 'Four thick slices, only a little stale.'},
    pizza: {name: 'Cold pizza', cat: 'Food', w: 0.2, stack: 2, use: 'eat', time: 2.4, fx: ['#f0b83c', '#b3702c'], eff: {food: 24, water: -3}, desc: 'Nobody asks how long it has been in the box.'},
    donut: {name: 'Donut', cat: 'Food', w: 0.08, stack: 4, use: 'eat', time: 1.4, fx: ['#e8749c', '#c98a44'], eff: {food: 13}, desc: 'Pink icing, sprinkles, gone in four bites.'},
    chocolate: {name: 'Chocolate bar', cat: 'Food', w: 0.1, stack: 5, use: 'eat', time: 1.4, fx: ['#5a301a', '#7a4426'], eff: {food: 14}, desc: 'Melted once and set again. Still chocolate.'},
    cookies: {name: 'Cookies', cat: 'Food', w: 0.2, uses: 3, use: 'eat', time: 1.3, fx: ['#d09a52', '#4a2612'], eff: {food: 8, water: -1}, desc: 'Three left in the packet.'},
    chips: {name: 'Bag of chips', cat: 'Food', w: 0.12, stack: 3, use: 'eat', time: 2.6, fx: ['#f0bd4a', '#d99a2c'], eff: {food: 15, water: -5}, desc: 'Mostly air, and very salty.'},
    jerky: {name: 'Beef jerky', cat: 'Food', w: 0.1, stack: 4, use: 'eat', time: 3, fx: ['#7a2f20', '#9a4a34'], eff: {food: 20, water: -4}, desc: 'Weighs nothing, keeps for ever, chews like a belt.'},
    peanutbutter: {name: 'Peanut butter', cat: 'Food', w: 0.45, uses: 4, use: 'eat', time: 1.8, fx: ['#b8803c', '#d9a868'], eff: {food: 14, water: -2}, desc: 'Straight from the jar. Four big spoonfuls.'},
    tuna: {name: 'Tinned tuna', cat: 'Food', w: 0.2, stack: 4, use: 'eat', fx: ['#e8d0b8', '#c9a890'], eff: {food: 21, water: 2}, desc: 'In its own water. Small, light and filling.'},
    soup: {name: 'Tomato soup', cat: 'Food', w: 0.45, stack: 3, use: 'drink', time: 2.6, fx: ['#c8382c', '#e0603c'], eff: {food: 16, water: 16}, desc: 'Cold, out of the tin. Food and drink in one.'},
    peaches: {name: 'Canned peaches', cat: 'Food', w: 0.45, stack: 3, use: 'eat', fx: ['#f4a04a', '#f7c47a'], eff: {food: 18, water: 12}, desc: 'Halves in syrup. People have fought over less.'},
    noodles: {name: 'Cup noodles', cat: 'Food', w: 0.1, stack: 3, use: 'eat', time: 3, fx: ['#f0cd6a', '#e0b04a'], eff: {food: 23, water: -6}, desc: 'Meant to have hot water on them. Crunchy like this.'},
    ration: {name: 'Field ration', cat: 'Food', w: 0.7, stack: 2, use: 'eat', time: 5, fx: ['#b08a5a', '#8a5a2b'], eff: {food: 55, water: 10}, desc: 'A whole army meal in a bag. Takes a while to get through.'},
    juice: {name: 'Orange juice', cat: 'Drink', w: 0.25, stack: 4, use: 'drink', time: 1.4, fx: ['#f08a24', '#f7b04a'], eff: {water: 24, food: 4}, desc: 'A small carton with a straw.'},
    coffee: {name: 'Coffee', cat: 'Drink', w: 0.3, use: 'drink', fx: ['#4a2814', '#6b3a1c'], eff: {water: 12, rush: 20}, desc: 'Stone cold. Steadies your hands for a bit all the same.'},
    energydrink: {name: 'Energy drink', cat: 'Drink', w: 0.35, stack: 3, use: 'drink', time: 1.5, fx: ['#a8e23a', '#d8f07a'], eff: {water: 14, food: 3, rush: 30}, desc: 'Tastes like batteries. Your heart will let you know.'},
    beer: {name: 'Bottle of beer', cat: 'Drink', w: 0.55, stack: 2, use: 'drink', time: 2.4, fx: ['#d9a83a', '#f6eccb'], eff: {water: 12, food: 4, pain: 25}, desc: 'Warm. Takes the edge off what hurts.'},
    bottle: {name: 'Water bottle', cat: 'Drink', w: 0.5, use: 'drink', eff: {water: 40}, desc: 'Clean water. Mostly.'},
    emptybottle: {name: 'Empty bottle', cat: 'Drink', w: 0.05, stack: 4, desc: 'Press E with it at a sink, a toilet, a bathtub, a well or any water outside, and it is full again.'},
    soda: {name: 'Soda', cat: 'Drink', w: 0.35, stack: 4, use: 'drink', time: 1.6, fx: ['#6b3a1c', '#a0582a'], eff: {water: 18, food: 4}, desc: 'Warm and flat. Still tastes like summer.'},
    bandage: {name: 'Bandage', cat: 'Medical', w: 0.05, stack: 5, use: 'bandage', part: true, eff: {hp: 15}, desc: 'Stops bleeding, or straps up a sprain so it heals faster.'},
    syringe: {name: 'Adrenaline shot', cat: 'Medical', w: 0.05, stack: 3, use: 'inject', eff: {hp: 30, rush: 8}, desc: 'One jab in the thigh. Your heart will tell you it worked.'},
    mixsyringe: {name: 'Mixed syringe', cat: 'Medical', w: 0.05, use: 'inject', eff: {hp: 10}, mix: true, desc: 'Somebody mixed this himself.'},
    pills: {name: 'Painkillers', cat: 'Medical', w: 0.1, stack: 1, uses: 6, use: 'swallow', eff: {regen: 20, pain: 60}, desc: 'Six doses. Dulls sprains and a ringing head for a minute, and healing creeps back.'},
    medkit: {name: 'First aid kit', cat: 'Medical', w: 0.9, uses: 4, use: 'patch', eff: {hp: 45}, fix: {bleed: 'all', parts: 35}, facts: [['Health', '+45'], ['Stops', 'All bleeding']], desc: 'Dressings, scissors, the lot. Slow, but sees to every wound at once. Four goes in it.'},
    tourniquet: {name: 'Tourniquet', cat: 'Medical', w: 0.1, stack: 3, use: 'tourniquet', part: true, eff: {}, fix: {bleed: 'limb'}, facts: [['Stops', 'Artery bleeds'], ['Takes', '1.2 s']], desc: 'Twist it tight above the wound. The fastest way to stop a bad bleed in an arm or a leg. No use anywhere else.'},
    splint: {name: 'Splint', cat: 'Medical', w: 0.3, stack: 2, use: 'splint', part: true, eff: {}, fix: {sprain: 0.35, frac: true}, facts: [['Holds', 'Fractures, sprains'], ['Takes', '3.6 s']], desc: 'Two boards and some cloth. Most of a sprain is gone at once and the rest heals fast.'},
    morphine: {name: 'Morphine injector', cat: 'Medical', w: 0.05, stack: 3, use: 'inject', time: 1.2, eff: {hp: 8, pain: 180}, facts: [['Pain relief', '180s'], ['Takes', '1.2 s']], desc: 'One jab and nothing hurts for three minutes: steady hands, no limp. The wounds are still there.'},
    bloodbag: {name: 'Blood bag', cat: 'Medical', w: 0.5, use: 'drip', eff: {hp: 30, regen: 45}, facts: [['Health', '+30, then +45'], ['On others', 'Twice as fast']], desc: 'Brings back someone who has lost a lot. Awkward to do on yourself, much quicker on somebody else.'},
    salts: {name: 'Smelling salts', cat: 'Medical', w: 0.08, uses: 5, use: 'sniff', eff: {}, fix: {head: 0.5}, facts: [['Clears', 'Head, ears, eyes'], ['Doses', '5']], desc: 'Vile. Clears a ringing head after a blast, a flash or a knock.'},
    antiseptic: {name: 'Antiseptic', cat: 'Medical', w: 0.25, uses: 5, use: 'dab', part: true, eff: {}, fix: {antiseptic: true}, facts: [['Cures', 'Early infection'], ['Cleans', 'Wounds']], desc: 'Stings. Stops an infection while it is still only red. Once it has set in, it is too late for this.'},
    antibiotics: {name: 'Antibiotics', cat: 'Medical', w: 0.1, uses: 3, use: 'swallow', eff: {anti: 75}, facts: [['Beats back', 'Any infection'], ['Slows', 'Spores']], desc: 'For an infection that has got away from you. Works on the whole body, for a minute or so a dose.'},
    antifungal: {name: 'Antifungal pills', cat: 'Medical', w: 0.1, uses: 3, use: 'swallow', eff: {fung: 40}, facts: [['Cures', 'Spores'], ['Doses', '3']], desc: 'Kills what the spores are growing into. Take them as soon as you see it on your skin.'},
    burnkit: {name: 'Burn kit', cat: 'Medical', w: 0.4, uses: 3, use: 'dress', part: true, eff: {}, fix: {burn: true}, facts: [['Cures', 'Burns'], ['Doses', '3']], desc: 'Cooling gel and clean film. A burn left open is an infection waiting to happen.'},
    tweezers: {name: 'Tweezers', cat: 'Medical', w: 0.03, use: 'pluck', part: true, keep: true, eff: {}, fix: {shrap: true}, facts: [['Removes', 'Shrapnel'], ['Wear out', 'Never']], desc: 'Splinters out, one by one. You can do it with your fingers. You will wish you had not.'},
    bonegrow: {name: 'Bone regrow syringe', cat: 'Medical', w: 0.06, stack: 2, use: 'inject', time: 1.8, eff: {regrow: 12, pain: 14}, facts: [['Cures', 'Every fracture'], ['Takes', '12 s']], desc: 'Knits broken bones in seconds. You can hear it working.'},
    defib: {name: 'Defibrillator', cat: 'Medical', w: 1.8, use: 'shock', revive: true, panel: true, keep: true, cell: true, late: 300, cell2: 0.25, eff: {}, facts: [['Revives', 'Up to 5 min after'], ['Uses', 'A battery, 4 shocks']], desc: 'Brings somebody back who has died. Needs a battery: drag one onto it. Charge it, then shock when the beat is in the bright bar. If you miss, charge it and try again.'},
    aed: {name: 'Emergency defib', cat: 'Medical', w: 0.8, use: 'aed', revive: true, auto: true, keep: true, cell: true, takes: 'aedmodule', late: 60, cell2: 1, odds: 0.9, back: 18, self: 2.9, eff: {}, facts: [['You die', 'It brings you back'], ['Others', 'Up to 60 s after'], ['Uses', 'A battery each time']], desc: 'With a battery and a module in it, it brings you back by itself when you die, wherever it is on you. Without a module you can still click on somebody who has just died and stay beside him. The battery is empty afterwards: put in a new one.'},
    aedmodule: {name: 'Defib module', cat: 'Medical', w: 0.15, module: true, desc: 'Drag it onto an emergency defib. With it in, the defib works by itself when you die. It wears out after two times.', stats: [['For', 'Emergency defib'], ['Lasts', '2 times']]},
    grenade: {name: 'Frag grenade', cat: 'Throwable', w: 0.4, stack: 4, boom: 'grenade', desc: 'Pull the pin, hold it as long as you like, let go to throw. Just over three seconds later it is a cloud of splinters. Blows doors in.'},
    impact: {name: 'Impact grenade', cat: 'Throwable', w: 0.35, stack: 4, boom: 'impact', desc: 'Goes off on the first thing it touches: a wall, the ground, a face. Nowhere to run, no time to throw it back. Blows doors in.'},
    smoke: {name: 'Smoke bomb', cat: 'Throwable', w: 0.5, stack: 3, boom: 'smoke', desc: 'Fills a room with thick smoke for fifteen seconds. Zombies lose you in it unless they are right on top of you.'},
    flashbang: {name: 'Flashbang', cat: 'Throwable', w: 0.25, stack: 4, boom: 'flashbang', desc: 'A flash and a bang. Zombies stand there dazed for seconds. So do you if you look at it: turn away.'},
    dynamite: {name: 'Dynamite', cat: 'Throwable', w: 0.6, stack: 3, boom: 'dynamite', desc: 'Three sticks and a short fuse that burns from the moment you light it, in your hand or not. Brings down any door there is.'},
    molotov: {name: 'Molotov', cat: 'Throwable', w: 0.6, stack: 2, boom: 'molotov', desc: 'A bottle of petrol with a burning rag in it. Breaks where it lands and sets the ground on fire, and whoever is standing on it.'},
    incendiary: {name: 'Incendiary grenade', cat: 'Throwable', w: 0.6, stack: 3, boom: 'incendiary', desc: 'Goes off after two seconds: a blast, black smoke, burning bits flying everywhere, then a fire hotter, wider and longer than petrol. Eats through wooden doors.'},
    sporebomb: {name: 'Spore bomb', cat: 'Throwable', w: 0.4, stack: 3, boom: 'sporebomb', desc: 'A cloud of fungus. Whoever breathes it has it growing in them. Tikis choke on it and burst into more of it.'},
    shellhe: {name: 'Explosive shell', cat: 'Shell', w: 0.23, stack: 6, shell: 'shellhe', desc: 'The ordinary kind: a grenade that goes off on what it hits.'},
    shellstun: {name: 'Stun shell', cat: 'Shell', w: 0.2, stack: 6, shell: 'shellstun', desc: 'A flash and an electric bang. Tikis stand there for seconds, people see white.'},
    shellsmoke: {name: 'Smoke shell', cat: 'Shell', w: 0.2, stack: 6, shell: 'shellsmoke', desc: 'A smoke bomb, delivered.'},
    shellcluster: {name: 'Cluster shell', cat: 'Shell', w: 0.26, stack: 4, shell: 'shellcluster', desc: 'Breaks up into seven small bombs that hop away and go off one after another.'},
    shellshrap: {name: 'Shrapnel shell', cat: 'Shell', w: 0.25, stack: 4, shell: 'shellshrap', desc: 'Little blast, a great many splinters. Whoever it hits will be picking them out for a while.'},
    shellhigh: {name: 'High explosive shell', cat: 'Shell', w: 0.3, stack: 3, shell: 'shellhigh', desc: 'All of it is explosive. Takes down any door and most of what is behind it. Do not fire it at your feet.'},
    shellflare: {name: 'Flare shell', cat: 'Shell', w: 0.18, stack: 6, shell: 'shellflare', desc: 'Burns bright for half a minute where it lands and lights up everything around it. Hot, too.'},
    tape: {name: 'Duct tape', cat: 'Material', w: 0.25, stack: 3, desc: 'Fixes everything, for a while.', stats: []},
    scrap: {name: 'Scrap metal', cat: 'Material', w: 0.4, stack: 10, desc: 'Bent plates and bolts. Someone will want it.', stats: []},
    rope: {name: 'Rope', cat: 'Material', w: 0.8, stack: 3, desc: 'Ten metres of strong rope.', stats: []},
    planks: {name: 'Planks', cat: 'Material', w: 0.25, stack: 20, desc: 'Rough boards. Most of what you can build starts with these.', stats: []},
    nails: {name: 'Nails', cat: 'Material', w: 0.003, stack: 100, desc: 'A handful of bent and rusty nails.', stats: []},
    cloth: {name: 'Cloth', cat: 'Material', w: 0.05, stack: 20, desc: 'Old sheets, torn into squares. Good for sandbags and torches.', stats: []},
    wire: {name: 'Wire', cat: 'Material', w: 0.15, stack: 12, desc: 'A coil of stiff wire.', stats: []},
    // on the face. view: what the world looks like through it (optics.js); toggle: X raises and lowers it; flash: how much of a flash gets through;
    // guard: what it keeps out of you
    nightvision: {name: 'Night vision goggles', cat: 'Face', slot: 'face', w: 0.6, cell: true, view: 'night', toggle: true, flash: 1.7, desc: 'Makes day out of the dark, in green. By day, or next to a lamp, they blind you. X switches them.', stats: [['Runs on', 'Battery'], ['Lasts', '8 min']]},
    heatvision: {name: 'Heat vision goggles', cat: 'Face', slot: 'face', w: 0.8, cell: true, view: 'heat', toggle: true, flash: 0.35, desc: 'Shows what is warm: people, tikis, fire. Smoke and darkness hide nobody. Everything else turns to mud. X switches them.', stats: [['Runs on', 'Battery'], ['Sees through', 'Smoke, dark']]},
    farsight: {name: 'Distance goggles', cat: 'Face', slot: 'face', w: 0.7, view: 'far', toggle: true, flash: 1.3, desc: 'Brass and good glass. Push the mouse to the edge of the screen to look a long way off, and read how far it is. X lifts them up.', stats: [['Look ahead', '34 m']]},
    digivisor: {name: 'Digital visor', cat: 'Face', slot: 'face', w: 0.5, cell: true, view: 'digital', toggle: true, flash: 0.45, desc: 'Redraws the world and boxes in everything that moves, with the distance. What stands still, it says nothing about. X switches it.', stats: [['Runs on', 'Battery'], ['Marks', 'Movement']]},
    gasmask: {name: 'Gas mask', cat: 'Face', slot: 'face', w: 0.9, view: 'gas', flash: 0.8, clean: true, keeps: {spore: 1, dirt: 0.8}, desc: 'Nothing gets in: no spores, no filth, and you see much more in smoke and gas. The glass is small and fogs up when you run.', stats: [['Spores', 'None'], ['In smoke', 'See further'], ['Fogs up', 'When you run']]},
    surgmask: {name: 'Surgical mask', cat: 'Face', slot: 'face', w: 0.02, keeps: {spore: 0.5, dirt: 0.75}, desc: 'Paper and two loops. Keeps half the spores out, and most of what would infect a head wound.', stats: [['Spores', '-50%'], ['Infection', '-75%']]},
    bandana: {name: 'Bandana', cat: 'Face', slot: 'face', w: 0.05, keeps: {spore: 0.3, dirt: 0.4}, calm: 0.25, desc: 'Something between you and the dust. You keep a steadier hand when they shoot at you.', stats: [['Spores', '-30%'], ['Under fire', 'Steadier']]},
    balaclava: {name: 'Balaclava', cat: 'Face', slot: 'face', w: 0.1, hide: 0.62, keeps: {dirt: 0.2}, desc: 'No pale face to give you away. In the dark, other people make you out from much closer only.', stats: [['Seen in the dark', '-38%']]},
    skullmask: {name: 'Skull mask', cat: 'Face', slot: 'face', w: 0.4, dread: 1.8, armour: 2, desc: 'Nobody likes being shot at by that. Enemies keep their heads down longer when you fire at them.', stats: [['Armour', '2'], ['Suppresses', '+80%']]},
    weldmask: {name: 'Welding mask', cat: 'Face', slot: 'face', w: 0.7, view: 'weld', toggle: true, flash: 0.04, clean: true, armour: 5, keeps: {burn: 0.8}, desc: 'You can stare into a flashbang. You can hardly see anything else. X flips it up.', stats: [['Armour', '5'], ['Flashes', 'Nothing']]},
    sunglasses: {name: 'Sunglasses', cat: 'Face', slot: 'face', w: 0.03, view: 'shades', flash: 0.45, desc: 'Take the worst off a flash, and the light off everything else.', stats: [['Flashes', '-55%']]},
    swimgoggles: {name: 'Swimming goggles', cat: 'Face', slot: 'face', w: 0.05, view: 'swim', flash: 0.9, clean: true, desc: 'A little blue. No dirt or blood in your eyes after a blast.', stats: [['Blast dirt', 'None']]},
    buildhammer: {name: 'Construction hammer', cat: 'Tool', w: 1.1, build: true, desc: 'Right click with it in hand to choose what to build, then click where it should go. Building takes materials and makes you hungry.', stats: []},
    matches: {name: 'Matches', cat: 'Tool', w: 0.05, stack: 3, desc: 'Strike-anywhere. A few left in the box.', stats: []},
    // backpacks. enc: how much it gets in the way, as % of your speed when it's full (a third of that empty); carry: kg more before you slow down
    slingbag: {name: 'Sling bag', cat: 'Backpack', w: 0.4, slot: 'back', cap: 6, enc: 0, carry: 1, desc: 'One strap across the chest. You forget it is there.'},
    drawbag: {name: 'Drawstring bag', cat: 'Backpack', w: 0.2, slot: 'back', cap: 8, enc: 2, carry: 0, desc: 'A sack with two strings. They cut into your shoulders.'},
    daypack: {name: 'Daypack', cat: 'Backpack', w: 0.7, slot: 'back', cap: 12, enc: 2, carry: 3, desc: 'Small school-run backpack. Better than pockets.'},
    medbag: {name: 'Medic backpack', cat: 'Backpack', w: 1.0, slot: 'back', cap: 14, enc: 3, carry: 4, desc: 'Red with a white cross. Everybody knows what is in it.'},
    basket: {name: 'Woven basket', cat: 'Backpack', w: 1.1, slot: 'back', cap: 16, enc: 7, carry: 2, desc: 'Island-made, palm leaves on top. Roomy, but it swings about.'},
    assaultpack: {name: 'Assault pack', cat: 'Backpack', w: 1.2, slot: 'back', cap: 16, enc: 3, carry: 7, desc: 'Flat, tight to the back, pockets everywhere. Made to run in.'},
    duffel: {name: 'Duffel bag', cat: 'Backpack', w: 0.9, slot: 'back', cap: 20, enc: 9, carry: 2, desc: 'Lots of room for its price. Bangs against your legs all the way.'},
    hikingpack: {name: 'Hiking pack', cat: 'Backpack', w: 1.6, slot: 'back', cap: 24, enc: 5, carry: 9, desc: 'Big frame pack with a sleeping mat on top. Holds a lot.'},
    rucksack: {name: 'Army rucksack', cat: 'Backpack', w: 2.6, slot: 'back', cap: 30, enc: 8, carry: 14, desc: 'Canvas, buckles and a rolled poncho. Marches well, turns badly.'},
    expedition: {name: 'Expedition pack', cat: 'Backpack', w: 3.4, slot: 'back', cap: 36, enc: 13, carry: 20, desc: 'Steel frame, ropes, a bedroll at each end. Room for a whole camp, and it feels like one.'},
  }; const STUFF = global.STUFF; if (STUFF) Object.assign(DEFS, STUFF.items); DEFS.nails.cal = 'nail';          // (what crafting needs and makes: stuff.js)
  // worn pieces: [name, description, armour, speed %, pockets, weight] for head, torso, legs
  const SETS = {
    carrier: [['Tactical helmet', 'Bump helmet with a night-vision mount.', 8, 0, 0, 1.1], ['Plate carrier', 'Ranger green plates with magazine pouches.', 20, -2, 6, 4.2], ['Combat trousers', 'Ranger green, knee pads sewn in.', 6, 0, 0, 0.9]],
    rig: [['Boonie hat', 'Keeps the sun off. Not much else.', 2, 0, 0, 0.1], ['Chest rig', 'Open harness, lots of belly pouches.', 6, 0, 8, 1.2], ['Cargo trousers', 'Tan cargos with knee pads.', 3, 0, 0, 0.8]],
    soft: [['Beanie', 'Black knit beanie.', 1, 0, 0, 0.1], ['Soft vest', 'Low-profile black vest with a velcro panel.', 14, 0, 2, 2.0], ['Work trousers', 'Dark grey, black knee pads.', 4, 0, 0, 0.8]],
    heavy: [['Assault helmet', 'Full-cut helmet with a rail mount.', 12, -1, 0, 1.6], ['Heavy assault vest', 'Plates, shoulder guards and a groin flap.', 26, -4, 4, 7.5], ['Armoured leg guards', 'Thigh plates and knee caps.', 12, -3, 0, 3.0]],
    flak: [['Steel pot helmet', 'Old army helmet with a chin strap.', 9, 0, 0, 1.4], ['Flak jacket', 'Bulky quilted olive jacket.', 16, -2, 4, 4.5], ['Quilted trousers', 'Padded olive trousers.', 6, -1, 0, 1.4]],
    riot: [['Riot helmet', 'Visor helmet. Fogs up when you run.', 12, -1, 0, 1.5], ['Riot chest guard', 'Chest plate with shoulder and forearm guards.', 20, -2, 0, 4.0], ['Riot shin guards', 'Knee caps and hard shin shells.', 10, -2, 0, 2.2]],
    eod: [['Bomb suit helmet', 'Huge visor helmet. You can hear your own breathing.', 18, -4, 0, 3.5], ['Bomb suit jacket', 'Fully padded. Very slow, very tough.', 30, -8, 0, 12.0], ['Bomb suit trousers', 'Padded to the boots.', 18, -6, 0, 6.0]],
    scrap: [['Pot helmet', 'A cooking pot with a cord strap. Rusty.', 6, -1, 0, 1.0], ['Scrap plate armour', 'Car panels, duct tape, rope and a hubcap.', 14, -3, 2, 5.0], ['Scrap shin plates', 'Metal strips tied over jeans.', 8, -2, 0, 2.0]],
    bamboo: [['Tiki mask', 'Carved wooden mask with a leaf crown.', 5, 0, 0, 0.8], ['Bamboo cuirass', 'Bamboo slats, coconut shoulders, a shark tooth.', 10, -1, 0, 2.2], ['Grass skirt', 'Grass skirt over bamboo shin wraps.', 4, 0, 0, 0.6]],
    sports: [['Football helmet', 'Shell and a face cage.', 8, 0, 0, 1.4], ['Shoulder pads', 'Football pads and a chest guard.', 12, -1, 0, 2.5], ['Hockey pads', 'White pants and shin pads.', 8, -1, 0, 1.8]],
    // tactical
    swat: [['SWAT helmet', 'Ballistic shell, ear cups and goggles.', 10, 0, 0, 1.5], ['SWAT vest', 'Black, with white lettering front and back.', 22, -3, 4, 5.0], ['SWAT trousers', 'Navy blue with hard knee pads.', 8, -1, 0, 1.6]],
    recon: [['Recon cap', 'Camo cap and a headset. Nobody on the radio.', 2, 0, 0, 0.3], ['Recon carrier', 'A slim plate on narrow straps.', 12, 0, 6, 2.4], ['Recon trousers', 'Light camo ripstop.', 4, 1, 0, 0.7]],
    ghillie: [['Ghillie hood', 'Burlap and leaves. Itches.', 1, 0, 0, 0.5], ['Ghillie jacket', 'Looks like a bush. Behaves like a bush.', 6, -1, 2, 2.2], ['Ghillie trousers', 'Strands down to the boots.', 3, -1, 0, 1.4]],
    medic: [['Medic helmet', 'Red cross on the front and the sides.', 8, 0, 0, 1.2], ['Medic vest', 'Every pouch is for something that bleeds.', 15, -1, 10, 3.2], ['Medic trousers', 'Olive, with worn knees.', 4, 0, 0, 0.9]],
    gunner: [['Gunner helmet', 'Netting and a red band.', 8, 0, 0, 1.4], ['Gunner vest', 'Brass across the chest, ammo box at the belt.', 18, -3, 8, 6.5], ['Gunner trousers', 'Heavy canvas and hard knees.', 6, -1, 0, 1.3]],
    jugg: [['Juggernaut mask', 'Welded steel with two slits to look through.', 18, -4, 0, 4.5], ['Juggernaut plates', 'More tank than vest.', 32, -9, 2, 15.0], ['Juggernaut legs', 'Steel down to the toes.', 20, -6, 0, 8.0]],
    hazmat: [['Hazmat hood', 'Sealed hood with a window and two filters. You see more in smoke and gas.', 4, 0, 0, 0.9], ['Hazmat suit', 'Yellow rubber, an air tank and a harness.', 8, -2, 2, 3.6], ['Hazmat trousers', 'Taped into the boots.', 5, -1, 0, 1.4]],
    desert: [['Checked scarf', 'Wrapped twice round, goggles on top.', 2, 0, 0, 0.3], ['Desert carrier', 'Sun-bleached plates and pouches.', 16, -1, 6, 3.4], ['Desert trousers', 'Sand-coloured, made for running.', 4, 1, 0, 0.8]],
    // ordinary clothes
    hoodie: [['Hood', 'Up, obviously.', 1, 0, 0, 0.1], ['Hoodie', 'Red, washed too often. Big front pocket.', 3, 1, 3, 0.6], ['Jeans', 'Blue jeans and white trainers.', 2, 1, 0, 0.7]],
    leather: [['Bike helmet', 'Red with a white stripe. Open face.', 8, 0, 0, 1.2], ['Leather jacket', 'Thick black hide with a skull on the back.', 9, 0, 4, 2.2], ['Biker jeans', 'Tucked into heavy boots.', 4, 0, 0, 1.1]],
    lumber: [['Trapper hat', 'Fur flaps. Far too warm for here.', 2, 0, 0, 0.3], ['Flannel shirt', 'Red check, braces and work gloves.', 4, 0, 2, 0.8], ['Work jeans', 'Faded, over leather boots.', 3, 0, 0, 0.8]],
    tourist: [['Straw hat', 'Wide brim, flower band.', 1, 0, 0, 0.1], ['Loud shirt', 'Flowers, parrots, a bit of blood.', 1, 1, 3, 0.2], ['Shorts', 'Shorts, socks and sandals.', 1, 2, 0, 0.3]],
  };
  // what each set is good against: g = the share of each kind of injury it keeps off the part it covers (dirt: germs getting in; below 0:
  // worse than nothing), and what the chest piece does for you besides (p: read by game.js; t: how the card says it)
  const GUARD = {
    carrier: {g: {artery: 0.55, shrap: 0.5, bleed: 0.3}, p: 'plates', t: 'Plates: stops more rifle rounds than any other vest its weight'},
    rig: {g: {joint: 0.25, dirt: 0.35}, p: 'hands', t: 'Everything to hand: reload and treat wounds 30% faster'},
    soft: {g: {bleed: 0.65, artery: 0.6, dirt: 0.3}, p: 'light', t: 'Light: swings, shoves and blocks cost 25% less stamina'},
    heavy: {g: {frac: 0.6, shrap: 0.55, artery: 0.45, bleed: 0.35}, p: 'solid', t: 'Solid: hits stagger you half as long'},
    flak: {g: {shrap: 0.9, bleed: 0.35, burn: 0.35}, p: 'flak', t: 'Flak: blasts do 35% less'},
    riot: {g: {frac: 0.85, joint: 0.75, conc: 0.6}, p: 'steady', t: 'Braced: knocked off your feet 60% less often'},
    eod: {g: {burn: 0.85, shrap: 0.85, conc: 0.75, spore: 0.6, frac: 0.5}, p: 'bomb', t: 'Bomb suit: blasts do 65% less, and you keep your hearing'},
    scrap: {g: {burn: 0.6, frac: 0.5, bleed: 0.45, dirt: -0.5}, p: 'thorns', t: 'Sharp edges: tikis that claw you cut themselves'},
    bamboo: {g: {spore: 0.9, dirt: 0.6, joint: 0.3}, p: 'kin', t: 'One of them: from a distance tikis take no notice of you'},
    sports: {g: {joint: 0.85, conc: 0.7, frac: 0.4}, p: 'push', t: 'Shoulder in: shoves hit 40% harder'},
    swat: {g: {conc: 0.5, shrap: 0.5, bleed: 0.35, artery: 0.3}, p: 'calm', t: 'Drilled: near misses rattle you half as much'},
    recon: {g: {dirt: 0.3, bleed: 0.25, artery: 0.25}, p: 'aim', t: 'Sharp eye: shots down the sights are 30% tighter'},
    ghillie: {g: {dirt: 0.4, spore: 0.3, burn: -0.6}, p: 'ghost', t: 'Hidden: enemies notice you from half as far, less if you keep still. Burns easily'},
    medic: {g: {dirt: 0.7, bleed: 0.4, artery: 0.35}, p: 'aid', t: 'Trained: everything medical takes 40% less time'},
    gunner: {g: {shrap: 0.4, bleed: 0.3, joint: 0.3}, p: 'grip', t: 'Braced: guns kick 35% less'},
    jugg: {g: {frac: 0.8, shrap: 0.8, artery: 0.7, bleed: 0.6, conc: 0.6, joint: 0.5}, p: 'wall', t: 'Immovable: blows and bullets never knock you down'},
    hazmat: {g: {spore: 1, dirt: 0.9, burn: 0.4}, p: 'sealed', t: 'Sealed: no spores get in at all'},
    desert: {g: {burn: 0.3, shrap: 0.35, bleed: 0.3, artery: 0.3}, p: 'runner', t: 'Used to the heat: you sprint 8% faster'},
    hoodie: {g: {dirt: 0.2, joint: 0.15}, p: 'quick', t: 'Nothing in the way: shoves and kicks are ready 35% sooner'},
    leather: {g: {bleed: 0.55, dirt: 0.5, artery: 0.35, burn: 0.3}, p: 'hide', t: 'Thick hide: claws and bites do 30% less'},
    lumber: {g: {joint: 0.35, frac: 0.25, dirt: 0.25}, p: 'strong', t: 'Strong arms: melee hits 20% harder'},
    tourist: {g: {dirt: -0.2, burn: 0.15}, p: 'easy', t: 'On holiday: hunger and thirst come 40% slower'},
  };
  if (STUFF) { Object.assign(SETS, STUFF.SETS); Object.assign(GUARD, STUFF.GUARD); }
  const GUARD_NAME = {bleed: 'Bleeds', artery: 'Arteries', shrap: 'Shrapnel', frac: 'Fractures', joint: 'Joints', burn: 'Burns', dirt: 'Infection', spore: 'Spores', conc: 'Head blows'};
  // ---------------------------------------------------------------- guns, their magazines and rounds (numbers from guns.js)
  // A gun item holds what's in it: a magazine item (it.mag) and a round in the chamber (it.chamber) for magazine guns;
  // rounds in the tube / internal magazine / cylinder / barrels (it.rounds), and fired cases still in a revolver's
  // cylinder or a double barrel (it.spent). it.mode = which fire mode it's on.
  const GDESC = {
    g17: 'Austrian polymer pistol. Seventeen rounds, a safe trigger and nothing to snag.',
    magnum: 'Six-inch .44 Magnum revolver. Six shots, a huge kick, goes through two of them. Reloads from a speedloader, or a round at a time.',
    colt: 'The old army .45. Seven fat rounds, steel and walnut.',
    deagle: 'Desert Eagle in .50 AE. Seven rounds and two kilos of steel. Hits harder than the .44, goes through two of them, and nearly breaks your wrists.',
    beretta: 'Italian 9mm with the open-top slide. Fifteen rounds, smooth and heavy.',
    mp5: 'German 9mm submachine gun. Accurate, gentle, and the trigger pack has semi, 3-round burst and auto.',
    uzi: 'Israeli 9mm, all steel. Fires from an open bolt: no round waits in the chamber. Slow, steady 600 rpm.',
    vector: '.45 submachine gun that pushes its recoil down. 1200 rounds a minute; a 2-round burst setting tames it.',
    thompson: 'The Tommy gun. Fifty .45 rounds in a drum, wood and steel, heavy as a sack of rice.',
    mac10: 'A steel box that throws .45 at 1100 rounds a minute. Empties a magazine in under two seconds.',
    doublebarrel: 'Side-by-side twelve gauge. One barrel a pull, or both at once. Breaks open to reload two shells.',
    mossberg: 'Eight shells in the tube and one in the chamber. Pump it after every shot. Reloads a shell at a time.',
    benelli: 'Seven-shot twelve gauge that can be a semi-auto or a pump: V switches. Loads a shell at a time.',
    remington: 'The classic wooden pump gun. Six shells in the tube, loaded one at a time.',
    aa12: 'Fully automatic shotgun from a 20-round drum. Only fires on auto, but slowly (300 rpm) and with very little kick.',
    svd: 'Soviet semi-automatic marksman rifle with the skeleton stock and a 4x scope. Ten rounds of 7.62x54R.',
    m24: 'Army bolt-action sniper rifle. Five rounds loaded one by one through the top, work the bolt after each shot.',
    dsr1: 'German bullpup bolt-action: short, heavy and very accurate. Five-round magazine behind the grip.',
    awm: '.338 Lapua Magnum. Goes through three of them and a wall. Work the bolt after every shot.',
    m16: 'US service rifle. 5.56, accurate, semi or 3-round burst.',
    bren2: 'Czech, short and light. Fires the same round as the AK, faster and steadier, but the 9 inch barrel costs it punch and range. Selector goes auto, then semi.',
    ak47: 'Wood, stamped steel and 7.62x39. Works dirty, hits hard, climbs on auto. Selector goes auto, then semi.',
    aug: 'Austrian bullpup with a built-in 1.5x scope and a see-through magazine.',
    garand: 'Eight .30-06 rounds in an en-bloc clip. When it runs dry the empty clip flies out with a ping.',
    mgl: 'Six-shot 40 mm grenade launcher. Shells go in one at a time, by hand: drag them onto it in the inventory, any mix you like. V turns the cylinder to the next one.',
    fal: 'Belgian battle rifle. Twenty rounds of 7.62 NATO, semi or auto, and it kicks on auto.',
  };
  const MAGS = {   // magazine item: [name, weight kg]
    g17mag: ['Glock 17 magazine', 0.07], berettamag: ['Beretta 92 magazine', 0.08], coltmag: ['M1911 magazine', 0.07],
    deaglemag: ['Desert Eagle magazine', 0.12],
    mp5mag: ['MP5 magazine', 0.13], uzimag: ['Uzi magazine', 0.14], vectormag: ['Vector magazine (25)', 0.12], thompsondrum: ['Thompson 50-round drum', 1.1],
    mac10mag: ['MAC-10 magazine', 0.15], aa12drum: ['AA-12 drum', 1.2], svdmag: ['SVD magazine', 0.11], dsrmag: ['DSR-1 magazine', 0.1],
    awmmag: ['AWM magazine', 0.14], m16mag: ['STANAG magazine', 0.12], akmag: ['AK-47 magazine', 0.33], brenmag: ['BREN 2 magazine', 0.2], augmag: ['AUG magazine', 0.13],
    falmag: ['FAL magazine', 0.25], garandclip: ['En-bloc clip', 0.02], speedloader44: ['.44 speedloader', 0.04],
  };
  const ROUNDS = {  // loose rounds: [name, weight of one, stack]
    ammo9: ['9mm rounds', 0.012, 90], ammo45: ['.45 ACP rounds', 0.021, 60], ammo44: ['.44 Magnum rounds', 0.025, 48], ammo50: ['.50 AE rounds', 0.03, 42], shells12: ['12 gauge buckshot', 0.04, 32],
    ammo556: ['5.56 rounds', 0.012, 90], ammo762x39: ['7.62x39 rounds', 0.016, 80], ammo308: ['7.62x51 rounds', 0.025, 60], ammo762x54: ['7.62x54R rounds', 0.022, 60],
    ammo3006: ['.30-06 rounds', 0.026, 48], ammo338: ['.338 Lapua rounds', 0.046, 30],
  };
  const GN = global.Guns; if (STUFF) { Object.assign(MAGS, STUFF.MAGS); Object.assign(GDESC, STUFF.GUNS); }
  if (GN) {
    const FEED_WORD = {mag: 'magazine', clip: 'en-bloc clip', tube: 'tube, shell by shell', internal: 'internal, round by round', cylinder: 'cylinder', break: 'break-open'};
    const fits = {};
    for (const [key, g] of Object.entries(GN.DEFS)) {
      const C = GN.CAL[g.cal], cap = g.feed === 'mag' && !g.open || g.feed === 'tube' || g.feed === 'internal' ? g.cap + ' + 1' : String(g.cap);
      const modes = g.modes.map(m => GN.MODE_NAME[m].toLowerCase()).join(', ');
      const stats = [['Calibre', C.short], ['Capacity', cap]];
      void modes;
      void FEED_WORD;
      if (g.modes.some(m => m === 'auto' || m.startsWith('burst'))) stats.push(['Rate', g.rpm + ' rpm']);
      stats.push(['Velocity', Math.round(g.speed / 16) + ' m/s'], ['Damage', g.pellets ? g.pellets + ' x ' + g.damage : String(g.damage)]);
      if (g.pierce || g.wallPierce) stats.push(['Pierce', (g.pierce ? g.pierce + (g.pierce > 1 ? ' bodies' : ' body') : '') + (g.wallPierce ? (g.pierce ? ', ' : '') + g.wallPierce + ' wall' : '')]);
      DEFS[key] = {name: g.name, cat: 'Weapon', w: g.weight, gun: key, magKey: g.mag, life: g.life || 0, desc: GDESC[key] || '', stats}; if (g.life) stats.push(['Lasts', 'About ' + g.life + ' shots']);
      if (g.mag) (fits[g.mag] = fits[g.mag] || []).push(g.name);
      if (g.speedloader) (fits[g.speedloader] = fits[g.speedloader] || []).push(g.name);
    }
    for (const [key, [name, w]] of Object.entries(MAGS)) {
      const g = Object.values(GN.DEFS).find(d => d.mag === key || d.speedloader === key);
      if (!g) continue;
      DEFS[key] = {name, cat: 'Ammo', w, mag: {cal: g.cal, size: g.cap}, clip: key === 'garandclip', loader: key === 'speedloader44',
        desc: key === 'garandclip' ? 'Eight rounds of .30-06 when full. Fill it from loose rounds; it goes into the rifle whole and flies out empty.'
          : key === 'speedloader44' ? 'Holds six .44 rounds in a ring, so a whole cylinder goes in at once. Fill it from loose rounds.'
          : `${g.cap} rounds of ${GN.CAL[g.cal].name} when full. Load it from loose rounds; it goes in on R.`,
        stats: [['Fits', fits[key].join(', ')], ['Holds', String(g.cap)]]};
    }
    // home-made guns take every magazine of their calibre, and the other way round: it says so on both
    if (STUFF) for (const k of Object.keys(MAGS)) { const D = DEFS[k]; if (!D || !D.mag || D.loader || D.clip) continue; const home = k in STUFF.MAGS, L = Object.values(GN.DEFS).filter(g => g.mag && g.cal === D.mag.cal && g.feed === 'mag' && (g.mag === k || home || g.mag in STUFF.MAGS)).map(g => g.name); D.stats[0][1] = L.join(', '); }
    if (global.Attach) global.Attach.items(DEFS);
    for (const k of ['nails', 'xbolts']) if (DEFS[k]) DEFS[k].stats = [['Fits', Object.values(GN.DEFS).filter(d => GN.CAL[d.cal].ammo === k).map(d => d.name).join(', ')]];
    for (const [key, [name, w, stack]] of Object.entries(ROUNDS)) {
      const cal = Object.keys(GN.CAL).find(c => GN.CAL[c].ammo === key);
      const users = Object.values(GN.DEFS).filter(d => d.cal === cal).map(d => d.name);
      DEFS[key] = {name, cat: 'Ammo', w, stack, cal, desc: `${GN.CAL[cal].name}. Load magazines with it, or feed it straight in.`, stats: [['Fits', users.join(', ')]]};
    }
  }

  /** what goes into a gun: {mag: the name of its magazine ('' if it takes loose rounds), ammo: the name of its rounds} */
  const feeds = key => { const g = GN && GN.DEFS[key]; if (!g) return null; const C = GN.CAL[g.cal], a = C && DEFS[C.ammo], home = g.mag && STUFF && g.mag in STUFF.MAGS, m = g.mag && DEFS[g.mag] ? DEFS[g.mag].name : ''; return {mag: home ? `Any ${C.short} magazine` : m, ammo: g.feed === 'shells' ? '40 mm shells' : a ? a.name : C ? C.name : ''}; };
  // ---------------------------------------------------------------- using things
  // One table per kind of use: every item that eats, drinks, ... shares the same animation, and a new item only
  // names its kind (use: 'eat') and what it does (eff). pose = the survivor's arm pose ('mouth', 'wrap', 'jab');
  // frames: how the pose's two frames alternate (rate per second) or switch at a point (at, 0..1);
  // hold = item angle in degrees for facing right / down / up (clockwise, the ground sprite points right);
  // fx = particles at the mouth / hands; per-item fx colours and time override the defaults.
  const USES = {
    eat: {verb: 'Eat', ing: 'Eating', done: 'Ate', pose: 'mouth', time: 2.4, rate: 4, hold: [0, 0, 0], fx: 'crumbs', every: 0.35, colors: ['#c9a46a', '#8a5a2b']},
    drink: {verb: 'Drink', ing: 'Drinking', done: 'Drank', pose: 'mouth', time: 2.0, rate: 1.5, hold: [45, 90, 90], fx: 'drips', every: 0.3, colors: ['#bfe3f3', '#7cc4ea']},
    swallow: {verb: 'Take', ing: 'Taking', done: 'Took', pose: 'mouth', time: 1.1, rate: 3, hold: [0, 0, 0], fx: null},
    bandage: {verb: 'Bandage', ing: 'Bandaging', done: 'Bandaged with', pose: 'wrap', time: 3.2, rate: 3, hold: [0, 0, 0], fx: 'fibres', every: 0.4, colors: ['#ece6d6', '#b9ae96']},
    patch: {verb: 'Patch up', ing: 'Patching up', done: 'Patched up with', pose: 'wrap', time: 4.5, rate: 3, hold: [0, 0, 0], fx: 'fibres', every: 0.5, colors: ['#ece6d6', '#c8372f']},
    tourniquet: {verb: 'Tighten', ing: 'Tightening', done: 'Used', pose: 'wrap', time: 1.2, rate: 5, hold: [0, 0, 0], fx: null},
    splint: {verb: 'Splint', ing: 'Splinting', done: 'Used', pose: 'wrap', time: 3.6, rate: 2.6, hold: [0, 0, 0], fx: 'fibres', every: 0.6, colors: ['#ece6d6', '#b98348']},
    drip: {verb: 'Hook up', ing: 'Hooking up', done: 'Used', pose: 'wrap', time: 6, rate: 1.6, hold: [0, 0, 0], fx: null},
    sniff: {verb: 'Sniff', ing: 'Sniffing', done: 'Used', pose: 'mouth', time: 0.8, rate: 5, hold: [0, 0, 0], fx: null},
    aed: {verb: 'Revive', ing: 'Reviving', done: 'Used', pose: 'wrap', time: 4.4, rate: 1.2, hold: [0, 0, 0], fx: null},
    shock: {verb: 'Revive', ing: 'Reviving', done: 'Used', pose: 'wrap', time: 2.6, rate: 1.2, hold: [0, 0, 0], fx: null},
    dab: {verb: 'Clean', ing: 'Cleaning the wound', done: 'Cleaned with', pose: 'wrap', time: 1.8, rate: 4, hold: [0, 0, 0], fx: 'drips', every: 0.4, colors: ['#dff2f6', '#8fd0e0']},
    dress: {verb: 'Dress', ing: 'Dressing the burn', done: 'Used', pose: 'wrap', time: 3, rate: 2.5, hold: [0, 0, 0], fx: 'fibres', every: 0.6, colors: ['#ece6d6', '#cfe6ea']},
    pluck: {verb: 'Pull out', ing: 'Pulling out splinters', done: 'Used', pose: 'wrap', time: 2.4, rate: 3, hold: [0, 0, 0], fx: null},
    pull: {verb: 'Pull out', ing: 'Pulling out splinters by hand', done: '', pose: 'wrap', time: 7, rate: 3, hold: [0, 0, 0], fx: null},
    reset: {verb: 'Put back', ing: 'Putting the joint back', done: '', pose: 'wrap', time: 5.5, rate: 2, hold: [0, 0, 0], fx: null},
    knock: {verb: 'Knock back', ing: 'Knocking the joint back in', done: '', pose: 'wrap', time: 1.6, rate: 2, hold: [0, 0, 0], fx: null},
    wash: {verb: 'Wash', ing: 'Washing', done: '', pose: 'wrap', time: 2.4, rate: 4, hold: [90, 90, 90], fx: 'drips', every: 0.12, colors: ['#bfe3f3', '#7cc4ea', '#ffffff']},
    build: {verb: 'Build', ing: 'Building', done: '', pose: 'wrap', time: 2, rate: 5, hold: [0, 0, 0], fx: null},
    inject: {verb: 'Inject', ing: 'Injecting', done: 'Injected', pose: 'jab', time: 1.6, at: 0.55, hold: [90, 90, 90], fx: 'spark', fxAt: 0.6, colors: ['#ffe58a', '#d23b52']},
  };
  const EFF_LABEL = {food: 'Hunger', water: 'Thirst', hp: 'Health', regen: 'Heal over time', rush: 'Rush', pain: 'Pain relief', anti: 'Infection', fung: 'Spores', regrow: 'Bones'};
  // how each item sits in the hand: angle for facing right / down / up and where the hand grips it
  // (pixels on the ground sprite); anything not listed is held flat by its middle
  const HOLD = {
    buildhammer: {a: [-35, -50, -50], grip: [2, 4]}, planks: {a: [0, 0, 0], grip: [6, 2]}, nails: {a: [0, 0, 0], grip: [4, 3]}, cloth: {a: [0, 0, 0], grip: [4, 1]}, wire: {a: [0, 0, 0], grip: [4, 1]},
    flashlight: {a: [15, 70, 110], grip: [3, 2]}, battery: {a: [0, 60, 90], grip: [2, 1]}, torch: {a: [-68, -80, -80], grip: [5, 3]},
    bottle: {a: [90, 90, 90], grip: [6, 2]}, emptybottle: {a: [90, 90, 90], grip: [6, 2]}, beer: {a: [90, 90, 90], grip: [7, 2]}, grenade: {a: [-70, -70, -70], grip: [4, 4]}, impact: {a: [-70, -70, -70], grip: [5, 3]}, smoke: {a: [-80, -80, -80], grip: [4, 3]}, flashbang: {a: [-80, -80, -80], grip: [4, 3]}, molotov: {a: [0, 0, 0], grip: [2, 6]}, incendiary: {a: [0, 0, 0], grip: [3, 6]}, sporebomb: {a: [0, 0, 0], grip: [3, 6]}, bonegrow: {a: [20, 70, 110], grip: [3, 1]}, tweezers: {a: [20, 70, 110], grip: [2, 1]}, antiseptic: {a: [0, 0, 0], grip: [3, 4]}, dynamite: {a: [-75, -80, -80], grip: [3, 4]},
    medkit: {a: [0, 0, 0], grip: [5, 1]}, defib: {a: [0, 0, 0], grip: [5, 1]}, aed: {a: [0, 0, 0], grip: [4, 1]}, aedmodule: {a: [0, 0, 0], grip: [3, 1]}, morphine: {a: [20, 70, 110], grip: [3, 1]}, syringe: {a: [20, 70, 110], grip: [3, 1]},
    rope: {a: [0, 0, 0], grip: [4, 1]}, hikingpack: {a: [0, 0, 0], grip: [5, 1]}, daypack: {a: [0, 0, 0], grip: [4, 1]}, slingbag: {a: [0, 0, 0], grip: [3, 1]}, drawbag: {a: [0, 0, 0], grip: [4, 1]}, medbag: {a: [0, 0, 0], grip: [5, 1]}, basket: {a: [0, 0, 0], grip: [5, 1]}, assaultpack: {a: [0, 0, 0], grip: [5, 1]}, duffel: {a: [0, 0, 0], grip: [6, 1]}, rucksack: {a: [0, 0, 0], grip: [6, 1]}, expedition: {a: [0, 0, 0], grip: [6, 1]},
  };
  // melee weapons (melee.js): what they are, and how one lies in the hand of the figure in the inventory
  if (global.Melee) for (const key of global.Melee.ORDER) {
    const m = global.Melee.W[key], A = global.MELEE_ART[key], k = Math.min(1, 22 / A.rows[0].length), rate = 1 / (m.wind + m.live + m.rec * 0.3);
    const word = (v, a) => { for (const [n, t] of a) if (v < n) return t; return a[a.length - 1][1]; };
    DEFS[key] = {name: m.name, cat: 'Weapon', w: m.w, melee: key, life: m.life || 0, desc: m.desc, stats: [['Damage', String(m.d)], ['Heavy', String(m.heavy.d)], ['Speed', word(rate, [[2.2, 'Slow'], [3.4, 'Mid'], [5, 'Quick'], [99, 'Rapid']])],
      ['Reach', word(m.reach, [[24, 'Short'], [31, 'Mid'], [99, 'Long']])], ['Stun', Math.round(m.stun * 100) + '%'], ['Stamina', String(Math.round(m.cost))]]};
    HOLD[key] = m.flat ? {a: [0, 0, 0], grip: [8, 11]} : {a: m.two ? [-55, -70, -70] : [40, 95, 95], grip: [A.grip[0] * k - 0.5, A.grip[1] - 0.5]};
  }
  const PIECES = ['head', 'torso', 'legs'];
  const PIECE_CAT = {head: 'Head', torso: 'Torso', legs: 'Legs'};
  for (const [key, d] of Object.entries(DEFS)) {
    if (!d.use) continue;
    if (d.facts) { d.stats = d.facts; continue; }
    d.stats = Object.entries(d.eff).map(([k, v]) => [EFF_LABEL[k], k === 'regen' || k === 'rush' || k === 'pain' ? v + 's' : (v > 0 ? '+' : '') + v]);
    if (d.uses) d.stats.push([d.cat === 'Food' ? 'Servings' : 'Doses', String(d.uses)]);
    void key;
  }
  for (const id of Object.keys(SETS)) {
    SETS[id].forEach((p, k) => {
      const [name, desc, ar, sp, cap, w, life] = p, slot = PIECES[k];
      const stats = [['Armour', String(ar)]];
      if (sp) stats.push(['Speed', sp + '%']);
      if (cap) stats.push(['Slots', String(cap)]);
      DEFS[id + '_' + slot] = {name, guard: GUARD[id].g, perk: slot === 'torso' ? GUARD[id].p : '', perkText: slot === 'torso' ? GUARD[id].t : '', cat: PIECE_CAT[slot], w, slot, set: id, armour: ar, speed: sp, cap: cap || 0, life: life || 0, desc, stats};
    });
  }
  const ENC = [[0, 'None'], [2, 'Light'], [5, 'Medium'], [8, 'Heavy'], [99, 'Very heavy']], encName = e => ENC.find(q => e <= q[0])[1];
  for (const d of Object.values(DEFS)) if (d.slot === 'back') d.stats = [['Slots', String(d.cap)], ['Encumbrance', encName(d.enc)], ['Speed, full', d.enc ? '-' + d.enc + '%' : '0%'], ['Extra kg', d.carry ? '+' + d.carry : '0']];
  const SLOTS = ['head', 'torso', 'legs', 'back', 'face'], COVERS = {riot: 1, eod: 1, bamboo: 1, sports: 1, jugg: 1, hazmat: 1};       // (helmets with a face of their own: nothing goes under them)
  if (STUFF) for (const id of STUFF.COVERS) COVERS[id] = 1; for (const id of Object.keys(COVERS)) DEFS[id + '_head'].covers = true;
  const POCKETS = 4, CARRY = 25;     // kg before you slow down
  // the loose-round item for each calibre
  const AMMO = {};
  for (const [key, d] of Object.entries(DEFS)) if (d.cal && !d.mag) AMMO[d.cal] = key;

  let uid = 1; const ids = n => { uid = Math.max(uid, n); };          // (every computer counts from somewhere else)
  function make(key, n = 1) {
    const d = DEFS[key];
    if (!d) throw new Error('unknown item ' + key);
    const it = {key, n: Math.max(1, Math.min(n, d.stack || 1)), id: uid++};
    if (d.life) { it.q = Math.round((0.3 + Math.random() * 0.35) * 100) / 100; it.c = Math.round((0.45 + Math.random() * 0.5) * 100) / 100; it.cx = 1; }          // somebody made it: how well (q), how it's holding up (c), and the best it can be mended to (cx)
    if (d.uses) it.left = d.uses;               // doses left (painkillers)
    if (d.mag) it.rounds = d.mag.size;          // a magazine comes full
    if (d.gun) {                                // a new gun comes loaded: full magazine (or tube...) and one chambered
      const g = global.Guns && global.Guns.DEFS[d.gun];
      it.mode = 0;
      if (!g || g.feed === 'mag' || g.feed === 'clip') {
        it.mag = make(d.magKey); it.chamber = !(g && g.open);
        if (g && g.feed === 'clip') { it.mag.rounds--; }            // the clip's top round is the one in the chamber
      } else if (g.feed === 'shells') { it.tubes = new Array(g.cap).fill(null); it.at = 0; it.chamber = false; }
      else if (g.feed === 'cylinder' || g.feed === 'break') { it.rounds = g.cap; it.spent = 0; it.chamber = false; }
      else { it.rounds = g.cap; it.chamber = true; }
    }
    if (d.battery) it.charge = 1;               // a fresh battery
    if (d.module) it.good = 2;                  // times it still works
    if (d.cell) it.cell = d.slot === 'face' ? make('battery') : null;                 // a flashlight comes without one
    if (d.cap) it.slots = new Array(d.cap).fill(null);
    return it;
  }
  // a syringe somebody mixed himself (characteristics, the Doctor): what is in it makes what it does. kind: [name, what it says, what goes in (any one of them, how many), effect]
  const MIX = {heal: ['Blood', '+25 health, and 20 more slowly', {bandage: 1, strips: 2, cloth: 1, medkit: 1}, {hp: 25, regen: 20}], calm: ['Calm', 'No pain for 2 minutes', {pills: 1, herbs: 2, beer: 1, morphine: 1}, {pain: 120}], rush: ['Kick', 'Faster for 25 seconds', {energydrink: 1, coffee: 1, soda: 1, sugar: 1, syringe: 1}, {rush: 25}], clean: ['Clean', 'Beats infections', {alcohol: 1, antiseptic: 1, antibiotics: 1, soap: 1, salt: 1}, {anti: 60}],
    lungs: ['Lungs', 'Kills spores', {driedspores: 1, antifungal: 1, herbs: 2, mouldcaps: 1}, {fung: 40}], bones: ['Bones', 'Knits broken bones', {bones: 2, bonegrow: 1, splint: 1}, {regrow: 12}], stop: ['Stop', 'Ends all bleeding', {tourniquet: 1, tape: 1, glue: 1, resin: 1}, null, {bleed: 'all', parts: 8}], fists: ['Steel', 'Takes half the pain of blows for 20 seconds', {steelbar: 1, scrap: 2, rawmeat: 1, energybar: 1}, null, null, ['stonejaw', 20, 5]]};
  const mixed = new Map(), mixDef = L => { const id = L.join(); let d = mixed.get(id); if (!d) { const q = L.map(k => MIX[k]).filter(Boolean); d = {...DEFS.mixsyringe, name: q.map(e => e[0]).join(' + ') + ' syringe', eff: Object.assign({}, ...q.map(e => e[3] || {})), desc: q.map(e => e[1]).join('. ') + '.', facts: q.map(e => [e[0], e[1]])}; for (const e of q) { if (e[4]) d.fix = e[4]; if (e[5]) d.boost = e[5]; } mixed.set(id, d); } return d; };
  const def = it => it.mix && it.key === 'mixsyringe' ? mixDef(it.mix) : DEFS[it.key];
  const isEmpty = it => !it.slots || it.slots.every(s => !s);
  const ROUND_W = 0.012;
  const itemWeight = it => def(it).w * it.n + (it.slots ? it.slots.reduce((a, s) => a + (s ? itemWeight(s) : 0), 0) : 0)
    + (it.rounds || 0) * ROUND_W + (it.spent || 0) * ROUND_W * 0.4 + (it.mag ? itemWeight(it.mag) : 0) + (it.chamber ? ROUND_W : 0) + (it.cell ? itemWeight(it.cell) : 0) + (it.att ? Object.values(it.att).reduce((a, q) => a + itemWeight(q), 0) : 0) + (it.tubes ? it.tubes.reduce((a, q) => a + (q ? itemWeight(q) : 0), 0) : 0);
  /** does this magazine go in where that one does? (bigger ones stand in for the ordinary kind) */
  /** does this magazine go into a gun made for that one? Home-made guns take any magazine of their calibre, and home-made magazines go into any gun of theirs. own: only its own kind counts */
  const HOMEMADE = new Set(STUFF ? Object.keys(STUFF.MAGS) : []), magIs = (it, key, own) => { if (!it || !key) return false; const m = def(it).mag; if (it.key === key || !!m && m.for === key) return true; if (own || !m) return false; const k = DEFS[key] && DEFS[key].mag; return !!k && k.cal === m.cal && (HOMEMADE.has(key) || HOMEMADE.has(it.key)) && !def(it).loader && !def(it).clip; };
  /** how a battery is doing, in words (a flashlight's, or a loose one's) */
  const batteryWord = c => c === null || c === undefined ? 'None' : c <= 0 ? 'Dead' : c < 0.15 ? 'Nearly dead' : c < 0.45 ? 'Low' : c < 0.85 ? 'Good' : 'Full';

  // ---------------------------------------------------------------- inventory
  // a place is {k: 'hand'} | {k: 'wear', s: 'head' | 'torso' | 'legs' | 'back'} | {k: 'c', c: container id, i: slot}
  class Inventory {
    constructor() {
      this.hand = null;
      this.wear = {head: null, torso: null, legs: null, back: null, face: null};
      this.pockets = new Array(POCKETS).fill(null);
      this.second = [null];    // the other slot for something you want at hand: Z swaps it with what you hold
      this.ver = 0;            // bumps on every change: the UI and the sprite redraw when it moves
    }
    /** the containers you can open, in tab order */
    containers() {
      const out = [{id: 'pockets', name: 'Pockets', slots: this.pockets, item: null}];
      for (const s of ['back', 'torso', 'legs']) {
        const it = this.wear[s];
        if (it && it.slots) out.push({id: s, name: def(it).name, slots: it.slots, item: it});
      }
      out.push({id: 'second', name: 'Second', slots: this.second, item: null, quick: true});
      if (this.box) out.push({id: 'box', name: this.box.name, slots: this.box.slots, item: null, box: true});       // the chest you have open: not something you carry
      return out;
    }
    container(id) { return this.containers().find(c => c.id === id) || null; }
    get(p) {
      if (!p) return null;
      if (p.k === 'hand') return this.hand;
      if (p.k === 'wear') return this.wear[p.s] || null;
      if (p.k === 'c') { const c = this.container(p.c); return c ? c.slots[p.i] || null : null; }
      return null;
    }
    _put(p, it) {
      if (p.k === 'hand') this.hand = it;
      else if (p.k === 'wear') this.wear[p.s] = it;
      else if (p.k === 'c') this.container(p.c).slots[p.i] = it;
    }
    /** what you hold and what's in the second slot change places */
    swap(three) { const S = this.second; if (three && S.length < 2) S.push(null); if (three || S[1]) { const L = [this.hand, S[0], S[1]]; if (!L.some(Boolean)) return false; do L.push(L.shift()); while (!L[0] && L[0] !== undefined); this.hand = L[0]; S[0] = L[1]; S[1] = L[2]; this.ver++; return true; }
      const a = this.hand, b = S[0]; if (!a && !b) return false; this.hand = b; S[0] = a; this.ver++; return true; }
    /** can `it` go at place p (ignoring what is there now)? returns '' or the reason it can't */
    why(it, p, from) {
      if (!it || !p) return 'nothing';
      const d = def(it);
      if (p.k === 'wear') { if (d.battery && this.wear[p.s] && def(this.wear[p.s]).cell) return ''; if (d.slot !== p.s) return 'Does not go there'; if (p.s === 'face' && this.wear.head && def(this.wear.head).covers) return 'Your helmet covers your face'; if (p.s === 'head' && d.covers && this.wear.face) return 'Take off what is on your face first'; return ''; }
      if (p.k === 'c') {
        const c = this.container(p.c);
        if (!c || p.i < 0 || p.i >= c.slots.length) return 'No such slot';
        if (c.item === it) return 'Not inside itself';
        if (it.slots && !isEmpty(it) && p.c !== 'second') return 'Empty it first';
        // taking off the container you are moving into: it would vanish under the item
        if (from && from.k === 'wear' && from.s === p.c) return 'Not inside itself';
      }
      return '';
    }
    /** out of one bag and into another (or any row of slots): onto stacks first, then into free slots. dry: only says how much would stay behind */
    pour(S, T, dry) {
      if (dry) { const copy = L => L.map(s => s && {key: s.key, n: s.n, slots: s.slots}); S = copy(S); T = copy(T); }
      for (let i = 0; i < S.length; i++) {
        const it = S[i]; if (!it) continue; const m = def(it).stack || 1; if (m > 1) for (const t of T) if (t && t.key === it.key && t.n < m) { const k = Math.min(m - t.n, it.n); t.n += k; it.n -= k; if (!it.n) break; }
        if (!it.n) { S[i] = null; continue; } const q = T.indexOf(null); if (q >= 0) { T[q] = it; S[i] = null; }
      }
      if (!dry) this.ver++; return S.filter(Boolean).length;
    }
    /** the slots that would take what's in that bag if it were put there, or null */
    pourInto(it, to) {
      if (!it || !it.slots || isEmpty(it) || !to) return null; if (to.k === 'c' && to.c !== 'second') { const c = this.container(to.c); return c && c.item !== it ? c.slots : null; }
      const b = this.get(to); return b && b !== it && b.slots ? b.slots : null;
    }
    /** move (or swap, or merge stacks) between two places. Returns '' when done, or why not. */
    move(from, to) {
      if (!from || !to || (from.k === to.k && from.s === to.s && from.c === to.c && from.i === to.i)) return 'same place';
      const a = this.get(from), b = this.get(to);
      if (!a) return 'nothing there';
      if (a.slots && b && b.slots && to.k === 'wear' && def(a).slot === to.s && !isEmpty(b) && !this.why(a, to, from)) {          // another bag on your back: what was in the old one is in it
        if (this.pour(b.slots, a.slots, true) && this.why(b, from, to)) return 'It does not all fit'; this._put(from, null); this._put(to, a); this.pour(b.slots, a.slots); this._put(from, b); this.ver++; return '';
      }
      { const T = this.pourInto(a, to); if (T) { const n = a.slots.reduce((s, q) => s + (q ? q.n : 0), 0); this.pour(a.slots, T); return a.slots.reduce((s, q) => s + (q ? q.n : 0), 0) < n ? '' : 'No room'; } }          // a bag on a bag (or on any slot): what's in it goes over
      let why = this.why(a, to, from);
      if (why) return why;
      if (b && b.key === a.key && (def(a).stack || 1) > 1) {                 // merge stacks
        const room = def(a).stack - b.n;
        if (room <= 0) return 'Stack is full';
        const k = Math.min(room, a.n); b.n += k; a.n -= k;
        if (!a.n) this._put(from, null);
        this.ver++; return '';
      }
      // a battery dropped on a flashlight goes in (the one that was in it takes the battery's place)
      if (b && def(b).cell && def(a).battery) {
        const old = b.cell; b.cell = a; this._put(from, old || null); if (global.Inv.onCell) global.Inv.onCell();
        this.ver++; return '';
      }
      // the same with a module and the defib it's for
      if (b && def(b).takes && def(b).takes === a.key) { const old = b.mod; b.mod = a; this._put(from, old || null); this.ver++; return ''; }
      // a magazine dropped on its gun goes in (the one that was in it takes the magazine's place)
      if (b && def(b).gun && magIs(a, def(b).magKey)) {
        const old = b.mag; b.mag = a; this._put(from, old || null);
        this.ver++; return '';
      }
      // a shell dropped on the launcher: one of them goes into the next empty chamber
      if (b && b.tubes && def(a).shell) {
        const q = this.nextTube(b); if (q < 0) return 'All six are loaded';
        b.tubes[q] = this.take(from, 1); if (this.onShell) this.onShell(b, q); this.ver++; return '';
      }
      // an attachment dropped on a gun goes on it (the one it replaces takes its place)
      if (b && def(b).gun && def(a).att) {
        why = global.Attach.why(b, a.key); if (why) return why;
        this._put(from, global.Attach.fit(b, a)); this.ver++; return '';
      }
      if (b) { why = this.why(b, from, to); if (why) return why; }
      // taking off a worn container moves its tab away; do the swap on the items, not the slots
      this._put(from, null); this._put(to, a); if (b) this._put(from, b);
      this.ver++; return '';
    }
    /** the empty chamber a shell would go into: the one that fires next, or the first after it. -1: none */
    nextTube(gun) { const n = gun.tubes.length; for (let k = 0; k < n; k++) { const q = (gun.at + k) % n; if (!gun.tubes[q]) return q; } return -1; }
    /** take the item out of a place (for dropping) */
    take(p, n) {
      const it = this.get(p);
      if (!it) return null;
      if (n && n < it.n) { it.n -= n; const part = make(it.key, n); this.ver++; return part; }
      this._put(p, null); this.ver++; return it;
    }
    /** add a picked-up item: top up stacks, then the first free slot (pockets, rig, back), then the hand.
     *  Returns how many did not fit (0 = all of it). */
    add(it) {
      const d = def(it), all = this.containers().filter(c => !c.box);
      if ((d.stack || 1) > 1) {
        for (const c of all) for (const s of c.slots) {
          if (s && s.key === it.key && s.n < d.stack) { const k = Math.min(d.stack - s.n, it.n); s.n += k; it.n -= k; if (!it.n) { this.ver++; return 0; } }
        }
        if (this.hand && this.hand.key === it.key && this.hand.n < d.stack) { const k = Math.min(d.stack - this.hand.n, it.n); this.hand.n += k; it.n -= k; if (!it.n) { this.ver++; return 0; } }
      }
      if (!(it.slots && !isEmpty(it))) {
        const order = ['pockets', 'torso', 'legs', 'back'];
        for (const id of order) {
          const c = all.find(x => x.id === id); if (!c) continue;
          const i = c.slots.indexOf(null);
          if (i >= 0) { c.slots[i] = it; this.ver++; return 0; }
        }
      }
      if (d.slot && !this.wear[d.slot] && !this.why(it, {k: 'wear', s: d.slot})) { this.wear[d.slot] = it; this.ver++; return 0; }
      if (!this.hand) { this.hand = it; this.ver++; return 0; }
      return it.n;
    }
    /** first free place for a whole item (no merging): used to say "no space" before picking up */
    hasRoom(it) {
      const d = def(it);
      if ((d.stack || 1) > 1) for (const c of this.containers()) if (!c.box) for (const s of c.slots) if (s && s.key === it.key && s.n < d.stack) return true;
      if (!(it.slots && !isEmpty(it))) for (const c of this.containers()) if (!c.box && c.slots.includes(null)) return true;
      return (d.slot && !this.wear[d.slot] && !this.why(it, {k: 'wear', s: d.slot})) || !this.hand;
    }
    /** a place to send an item to with one click: wear it, or take it off into a container */
    quickTarget(p) {
      const it = this.get(p); if (!it) return null;
      const d = def(it);
      if (p.k === 'wear') {                                       // take off: first free slot that can hold it
        for (const c of this.containers()) {
          if (c.id === p.s || c.box) continue;
          const i = c.slots.indexOf(null);
          if (i >= 0 && !this.why(it, {k: 'c', c: c.id, i}, p)) return {k: 'c', c: c.id, i};
        }
        return this.hand ? null : {k: 'hand'};
      }
      if (d.slot) return {k: 'wear', s: d.slot};
      return p.k === 'hand' ? null : {k: 'hand'};
    }
    weight() {
      let w = 0;
      if (this.hand) w += itemWeight(this.hand);
      for (const s of SLOTS) if (this.wear[s]) w += itemWeight(this.wear[s]);
      for (const it of this.pockets) if (it) w += itemWeight(it);
      return w;
    }
    /** kg before you slow down: the pack on your back takes some of it */
    carry() { return (CARRY + (this.wear.back ? def(this.wear.back).carry || 0 : 0)) * (global.Mods ? global.Mods.v.carry : 1) * (this.load || 1); }
    /** what the pack costs in speed (%): a third of it empty, all of it full */
    burden() { const b = this.wear.back, e = b ? def(b).enc || 0 : 0; if (!e) return 0; const S = b.slots || [], n = S.length ? S.filter(Boolean).length / S.length : 0; return e * (1 + 2 * n) / 3; }
    armour() { let a = 0; for (const s of SLOTS) if (this.wear[s]) a += def(this.wear[s]).armour || 0; return a; }
    /** movement multiplier: worn pieces slow you a little, carrying past CARRY slows you a lot */
    speedMul() {
      let sp = 0; for (const s of SLOTS) if (this.wear[s]) sp += def(this.wear[s]).speed || 0;
      sp -= this.burden(); const C = this.carry(), over = Math.max(0, this.weight() - C) / C;
      return Math.max(0.45, (1 + sp / 100) * (1 - Math.min(0.5, over * 0.6)));
    }
    /** the armour set and how many of its 3 pieces are worn, if all worn pieces are one set */
    setInfo() {
      const ids = PIECES.map(p => this.wear[p] && def(this.wear[p]).set).filter(Boolean);
      if (!ids.length || ids.some(x => x !== ids[0])) return null;
      return {id: ids[0], n: ids.length};
    }
    /** magazines of this kind carried in containers: [{p, it}], fullest first */
    mags(key) {
      const out = [];
      for (const c of this.containers()) c.slots.forEach((it, i) => { if (magIs(it, key)) out.push({p: {k: 'c', c: c.id, i}, it}); });
      return out.sort((x, y) => y.it.rounds - x.it.rounds);
    }
    /** the place of the best carried item matching pred (the most charged, for batteries), or null */
    find(pred) {
      let best = null;
      for (const c of this.containers()) c.slots.forEach((it, i) => {
        if (it && pred(it) && (!best || (it.charge || 0) > (best.it.charge || 0))) best = {p: {k: 'c', c: c.id, i}, it};
      });
      return best && best.p;
    }
    /** loose rounds of a calibre carried (in containers and in the hand) */
    rounds(cal) {
      let n = 0;
      for (const it of this.all()) if (def(it).cal === cal && !def(it).mag) n += it.n;
      return n;
    }
    /** take up to n loose rounds of a calibre out of the inventory; returns how many were taken */
    takeRounds(cal, n) {
      let got = 0;
      const places = [];
      for (const c of this.containers()) c.slots.forEach((it, i) => { if (it && def(it).cal === cal && !def(it).mag) places.push({k: 'c', c: c.id, i}); });
      if (this.hand && def(this.hand).cal === cal && !def(this.hand).mag) places.push({k: 'hand'});
      for (const p of places) { if (got >= n) break; const it = this.get(p), k = Math.min(n - got, it.n); this.take(p, k < it.n ? k : 0); got += k; }
      if (got) this.ver++;
      return got;
    }
    /** how many of an item you carry (not what is in an open chest) */
    /** take this very thing out, wherever it is */
    lose(it) { if (this.hand === it) this.hand = null; for (const k in this.wear) if (this.wear[k] === it) this.wear[k] = null; for (const c of this.containers()) { const i = c.slots.indexOf(it); if (i >= 0) c.slots[i] = null; } this.ver++; }
    /** every place where there's one of those */
    placesOf(key) { const L = []; if (this.hand && this.hand.key === key) L.push({k: 'hand'}); for (const c of this.containers()) if (!c.box) c.slots.forEach((s, i) => { if (s && s.key === key) L.push({k: 'c', c: c.id, i}); }); return L; }
    count(key) { let n = 0; const see = it => { if (it && it.key === key) n += it.n; }; see(this.hand); for (const c of this.containers()) if (!c.box) c.slots.forEach(see); return n; }
    /** use up n of an item; false if you haven't got that many */
    spend(key, n) {
      if (this.count(key) < n) return false; const P = []; for (const c of this.containers()) if (!c.box) c.slots.forEach((it, i) => { if (it && it.key === key) P.push({k: 'c', c: c.id, i}); }); if (this.hand && this.hand.key === key) P.push({k: 'hand'});
      for (const p of P) { if (n <= 0) break; const it = this.get(p), k = Math.min(n, it.n); this.take(p, k < it.n ? k : 0); n -= k; } this.ver++; return true;
    }
    /** load a magazine from loose rounds (as many as fit); returns rounds loaded */
    loadMag(mag) {
      const d = def(mag).mag, want = d.size - mag.rounds;
      const got = want > 0 ? this.takeRounds(d.cal, want) : 0;
      mag.rounds += got; if (got) this.ver++;
      return got;
    }
    /** empty a magazine into loose rounds (into the inventory; returns what did not fit, to drop) */
    unloadMag(mag) {
      const d = def(mag).mag, n = mag.rounds; if (!n) return null;
      mag.rounds = 0; this.ver++;
      const loose = make(AMMO[d.cal] || 'ammo9', 1); loose.n = n;
      const rest = this.add(loose);
      return rest ? Object.assign(loose, {n: rest}) : null;
    }
    /** everything carried, flat (for tests and the HUD) */
    *all() {
      if (this.hand) yield this.hand;
      for (const s of SLOTS) if (this.wear[s]) yield this.wear[s];
      for (const c of this.containers()) for (const it of c.slots) if (it) yield it;
    }
  }

  global.Inv = {MIX, ids, GUARD, GUARD_NAME, DEFS, SETS, PIECES, SLOTS, CARRY, USES, HOLD, AMMO, batteryWord, make, def, magIs, isEmpty, itemWeight, feeds, Inventory};
})(typeof window !== 'undefined' ? window : globalThis);
