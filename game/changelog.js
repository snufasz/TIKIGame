/* changelog.js — what changed, newest version first. The first start with a new version shows everything since the one you played last (mainmenu.js); publish.py won't put a version out that isn't written down here. Short, for players. */
(function (global) {
  'use strict';
  global.CHANGES = [
    {v: 23, date: '26 December 2026', list: [
      'Map table: its kit is made at the crafting bench, or found among papers. Press E at it to plan together',
      'What everybody at it has explored, marked and drawn lies on one map. You see what the others draw while they draw it',
      'Undo and Clear mine only touch your own. When you leave, all of it is on your own map',
      'On the map you only see yourself. Other players are no longer shown',
      'The map uses the same letters as the rest of the game',
    ]},
    {v: 22, date: '26 December 2026', list: [
      'Crafting: K, or the top of the Tab wheel. Over 200 things to make, all of them listed from the start',
      'Start with a crafting bench kit: find one, or make it by hand from 5 logs, 30 nails and tape. It goes up anywhere',
      'Seven stations, each with its own hands-on task: bench, forge, gun bench, ammo press, stove, sewing table, chemistry table. Do it well and it lasts longer or gives more, or take it slowly',
      '23 makeshift guns, 12 melee weapons, 8 sets of armour, ammo and magazines, meals, medicine, drinks and boosters',
      'Makeshift gear wears out: guns jam (R clears it), blades go blunt, armour gets thin. Mend it at a station or with a repair kit',
      'Take furniture apart with a hammer in your hand, or smash it. Right click things in your bags to take those apart',
      'Raw materials lie about in houses, shops and stores',
      'Some enemies fight with what they built themselves',
    ]},
    {v: 21, date: '26 December 2026', list: [
      'Text chat: Enter. Nearby players read it over your head, with a walkie talkie you reach everybody who has one (Tab switches)',
      'The dead write and talk to each other from anywhere',
      'What you say looks like you say it: shouting shakes, whispering is small, fear trembles. Enemies too',
      'Character: 28 typing sounds, 15 kinds of letters, 18 text colours and your voice\u2019s pitch, with a try-out',
      'Speech is louder, with its own slider in the sound settings',
      'Enemies have names, their own letters and hundreds of new lines. They answer when you write, and notice when you reload, run or wear a silly hat',
      'Round furniture, barrels, plants and rocks redrawn',
    ]},
    {v: 20, date: '26 December 2026', list: ['Character: everything is in lists now, with a picture of each. Point at something to see it on you, click to keep it']},
    {v: 19, date: '26 December 2026', list: [
      'Your character talks: out of ammo, hungry, bleeding and more. Turn it off or change the typing sound under Character, Speech',
      'Enemies talk to each other and have random looks',
      '86 accessories under Character. Of the facial hair only moustaches are left',
      'Second slot: Z (or Y) swaps it with your main hand',
      'Several things in one place: E opens a list to choose from',
      'Lamps can be shot out',
      'Clocks tick, fridges hum, lights buzz. Sound settings: Surroundings',
      'Emergency defib works again: one click, then stay beside them',
      'Walkies switch on and off, and you no longer hear yourself',
      'Names over players on every map',
      'Players on the same side do 75% less damage to each other',
    ]},
    {v: 18, date: '25 December 2026', list: ['Scars, eye patches, face paint and everything else on one side of you only show from that side', 'Backpacks no longer have a stray strip beside you']},
    {v: 17, date: '25 December 2026', list: ['Much steadier frame rate on slow computers', 'Settings, Video: less or no screen effects, less or no particles', 'Settings, Video: Vulkan as a choice for how the game is drawn']},
    {v: 16, date: '25 December 2026', list: ['Fixed: the game could freeze with you standing still']},
    {v: 15, date: '25 December 2026', list: ['Close quarters maps: shoot house and offices, with a random loadout every time', 'sight on: you no longer see past walls', 'Settings only count once you press Apply', 'A new world is a fresh start', 'Voice chat arrives sooner']},
  ];
})(typeof window !== 'undefined' ? window : globalThis);
