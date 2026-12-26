/*
 * lines.js — what people say. LINES.foe: enemy survivors, by what they are doing (talk.js notices it and picks). LINES.chat: whole exchanges between two of them when nothing is going on.
 * LINES.hu: the same in Hungarian ({dir}: északra, keletre ...); a squad speaks one or the other. There's strong language in all of them.
 * LINES.me: your own character, about what matters: ammunition, hunger, wounds. Every line there is stands here once; none comes back before the others of its kind have been used.
 * {dir}: north, south ... {name}: who it's about. {hat}, {gun}: what somebody wears or carries. Keep them short: they are typed out over somebody's head.
 */
(function (global) {
  'use strict';
  const foe = {
    contact: `Contact, {dir}!|Got one, {dir} side!|There! {dir}, moving!|Eyes on. {dir}.|Someone's over there, {dir}!|Movement, {dir}!|I see him! {dir}!|Heads up, company to the {dir}!|We're not alone. {dir}.|Target, {dir}. Light him up!|Look alive, {dir}!|Oh, there you are.|That's not one of ours!|Hey! {dir}! Shoot!|Found our visitor.|Got a live one here!|Stranger! {dir}!|Over there, by the {dir} side!|Guns up, {dir}!|He's right there, look!|Knew I heard somebody.|Weapon out, {dir}!|Not a zombie. Not a zombie!|This one's breathing!|Armed man, {dir}!|There's our problem. {dir}.|Spotted, {dir}. Go, go!|Wake up, we've got a guest!|Don't let him leave!|Man on foot, {dir}!|Told you somebody was here!|Stop right there!|One of them, {dir}!|Here we go. {dir}!|He's coming from the {dir}!|You picked the wrong street!`,
    ack: `I see him.|On him.|Got him in my sights.|Yeah, I've got eyes on.|Copy, turning.|Moving up on it.|I'm with you.|Right behind you.|Seen him. Hold still...|On my way.|Mine.|Good call.|Finally.|Okay, okay, I see it.|Lining up.|Don't lose him.|Ready when you are.|Roger that.|Say when.|He's all yours, I'll cover.|Heard you.|Going loud.|Which one? Oh. That one.|Got the angle.|Keep him busy, then.|Swinging round.|Let's end it quick.|Took you long enough to spot him.|About time something happened.|Same here, clear shot.`,
    lost: `Where'd he go?|Lost him.|He was right there!|I've got nothing.|He ducked behind something.|Anybody see him?|He's gone quiet.|Can't see him any more.|Slippery one.|Did he run?|No eyes. Anyone?|He's hiding. I know he is.|Vanished. Great.|Don't bunch up, he's close.|He didn't go far.|I blinked and he was gone.|Out of sight, {dir} last I saw.|Last seen {dir}!|Lost visual, {dir} side.|Keep your eyes open.|He broke line. Smart.|Come on, show yourself...|That's one fast rat.|Who had eyes on him?|Nobody move for a second. Listen.|Gone behind the wall, I think.`,
    lostre: `Check the corners.|I'll look {dir}.|Spread out.|He can't have gone far.|Stay sharp.|You had one job.|Slow down. Listen.|Watch the doors.|I'll take the left.|I'll take the right.|Wait him out.|Then find him.|Not from here either.|Nothing on my side.|Keep talking, I'll move.|Leave him, he'll come back.|Look for blood.|Check behind that.|I'm not going in first.|Together, then. Slowly.|He's reloading somewhere, I bet.|Give it a minute.`,
    search: `Come out, we won't bite.|Clear here.|Nothing in this one.|Checking {dir}.|I'll have a look round the corner.|Somebody was just here.|Footprints. Fresh ones.|This place gives me the creeps.|Come on, come on...|One room at a time.|Smells like gunpowder.|I know you're in here.|Empty. Next.|Watch my back a second.|He left a mess, at least.|Quiet. Too quiet.|You can't hide forever.|Let's go, before it gets worse.|Sweep it again.|Did you hear that?|Slowly now.|Behind the door, always behind the door.|I'd hide right... there. No.|Nobody. Damn.|Keep moving, don't bunch up.|Try the next one.|Warm. We're getting warm.|Eyes up, he likes corners.|I swear I saw a shadow.|If I were him, I'd be long gone.`,
    flank: `Going round!|I'll take his side.|Keep him looking at you!|Moving round the {dir}!|Give me ten seconds!|I'll get behind him.|Hold him there, I'm flanking!|Circling!|Pin him, I'm going wide!|On the move, cover me!|Taking the long way.|He won't see me coming.|Swinging {dir}!|Side street, I'm on it.|I'm cutting him off!|Noise, please! I'm moving!|Going wide, don't shoot me.|Let me through, I'll go round.|Watch your fire, I'm crossing!|I know a way round.|Keep his head down for me.|Two more corners...|Working my way over.|I'll be on his left in a moment.|I'll be on his right in a moment.|This is my favourite part.|Quietly now...`,
    cover: `Go, I've got you.|Covering!|He's not looking up, move!|You're clear, go!|Shooting, shooting!|I'll keep him down.|Run!|I've got the window.|Go go go!|Your side's clear.|Nobody's touching you.|Make it quick.|Hurry up, I'm burning ammo here.|Right, on three. Three!|Got your back.|Move when I shoot.|He's stuck, go now!|Keep low!|I'm on it, get going.|Watching him. Go.|You owe me for this.|Covering {dir}!`,
    rush: `Rushing him!|Now! Get in there!|Closing in!|Push, push!|He's weak, go!|All in!|I'm going in!|Enough waiting!|Get him while he's down!|Straight at him!|Charge!|Up close, then!|Say goodnight!|No more hiding!|Run him over!|I've had it with this guy!|Go through him!|Coming for you!|Don't give him a second!|In his face, now!|Knock knock!|Here I come!|He's reloading, go!|Overrun him!|This ends now!|Kick it in!|Move in, move in!`,
    watch: `I'll watch the back door.|Nobody gets out this way.|Got the exit.|Holding this side.|If he runs, he runs into me.|Door's covered.|I'm sitting on the way out.|Watching {dir}.|Let him try it.|Back's sealed.|I'll stay here. Flush him to me.|No way past me.|Exit's mine.|Waiting on this side.|Send him my way.|I can see the whole street from here.|Post taken.|Got a nice view of the door.`,
    base: `Holding here.|Good cover, I'm staying.|I'll shoot from here.|Settling in.|Set.|Nice wall. Mine now.|I'm good here.|Dug in.|I've got the angle from here.|Let him come to us.|No rush. We've got time.|Hold the line.|Stay behind something, idiots.|Keep it steady.|Don't give him an easy shot.|Patience.|In position.|Ready on my side.|Wait for a clean one.|I can do this all day.`,
    pour: `Pour it on!|Light up that corner!|Everybody, fire!|Keep shooting!|Don't let up!|Make him eat dirt!|Chew that wall up!|Give him everything!|Suppressing!|Bullets are cheap, go!|Turn that place into a sieve!|Keep his head down!|All of you, now!|He can't shoot if he's crying!|Louder!|Fill it with lead!|Hose it down!|Don't stop, don't stop!`,
    pinned: `I'm pinned!|Can't move!|He's got me stuck here!|Somebody shoot back!|I can't even look up!|They're all around my head!|Get him off me!|Stuck behind this thing!|A little help!|Too hot here!|This wall won't last!|Bullets, bullets, bullets!|He knows where I am!|Keeping my head right here, thanks.|Do something!|I'm not sticking my face out there.|That was my ear!|Rounds coming in, {dir}!|I hate this. I hate this!|Can someone distract him?|I'll move when he stops!|He's got plenty of ammo, huh?`,
    pinnedre: `Hold on, I'm coming round.|Stay down!|Keep your head in.|I'll draw his fire.|Drawing him off you!|Hang on, two seconds.|Just breathe.|I see where it's coming from.|Smoke, somebody throw smoke!|Don't move, then.|He has to reload sometime.|On it!|I'll make him look at me.|Crawl if you have to.`,
    reload: `Reloading!|Changing mags!|Cover, I'm empty!|One second!|Loading!|Mag's out!|New mag, hold on!|Dry, reloading!|Give me a moment!|Fresh one going in!|Out, out! Loading!|Don't let him come at me now!|Topping up!|Where's my spare... got it!|Swapping!|Wait, wait, loading!|Gun's hungry!|Click. Great.|Reload, watch him!|Shut up and cover me, I'm loading!|Magazine! Two seconds!|Not now... reloading!|Almost loaded!|Hands are shaking, hold on!|Feeding it.|Slap it in, there we go.`,
    reloadre: `Covering you.|Hurry up!|I've got him, load.|Take your time. Kidding. Don't.|Again? Already?|Shooting while you load.|Your turn next time.|Fine, fine, I've got it.|You're clear to load.|Aim better and you'd need less.|Go on, he's not coming.|Quick, I'm low too.|Loaded yet?|I'll stretch mine.`,
    lowammo: `I'm running low.|Last magazine.|Not many left.|Anyone got spare rounds?|Make them count now.|Two shots, maybe three.|Going to need ammo soon.|My pockets are getting light.|This is my last one.|Counting bullets over here.|Who's got nine mil?|I should have packed more.|Single shots from now on.|Down to the good stuff.`,
    lowre: `Catch!|Me too.|Take it from the next body.|Then stop spraying.|I've got half a mag, that's it.|Check the shelves.|Use the knife.|Pick your shots.|There's always the machete.|You're always out.|Loot something, quick.|Should have thought of that before.`,
    dry: `I'm out! Completely out!|No ammo!|That's it, I'm empty!|Nothing left!|Gun's a club now.|Need a weapon!|Empty! Falling back!|All out, all out!|Great. Now what?|I've got nothing but bad words left.|Finding something that shoots!|Zero. I've got zero.`,
    blade: `Up close, then.|Knife's out.|Let's do it the old way.|No gun? No problem.|Come here, you!|Sharp enough for you?|I like this better anyway.|This never jams.|Time to swing.|Getting personal now.|One good hit, that's all.|Hold still!|Quiet work.|Come taste this.|Saved this one for you.|Steel it is.|I'll cut you down to size.|Swinging!`,
    nade: `Grenade out!|Fire in the hole!|Catch this!|Frag going in!|Heads down, throwing!|Little present for you!|Take cover, frag out!|Knock knock, boom!|Throwing!|One pineapple, coming up!|Let's see him dodge this!|Cook it... and go!|Eat this!|This'll move him!|Going high, watch it!|Boom time!|Down, down, I threw one!|Special delivery!|Everybody down!|Here, hold this for me!`,
    nadere: `Nice throw.|Down!|Not near me, please!|Warn me sooner next time!|Get back, get back!|Cover your ears!|That'll wake him up.|You're mad.|Heads!|Oh I love this part.|Everyone back up!|Too close, too close!`,
    smoke: `Smoke out!|Popping smoke!|Can't shoot what you can't see.|Fog coming up!|Smoke's away, move!|Give it a second to spread.|Cover's on its way!|Making some weather.|Through the smoke, go!|He's blind over there now.`,
    flash: `Flash out! Look away!|Eyes shut!|Banging him!|Flash, flash!|Say cheese!|Don't look at it!|Bright one going in!|Turn your heads!|Blinding him!|Lights on!`,
    burnout: `Burn him out!|Bottle's lit, throwing!|Fire going in!|Let's warm the place up!|Cook!|Mind the flames!|Smoke him out, the hot way!|Careful, it spreads!|Barbecue!|He can't sit in that!|One lit rag, away!|Nobody walk in there now!`,
    spore: `Spores out, hold your breath!|Mushroom time!|Don't breathe that!|Let him grow some.|Masks on if you've got one!|Nasty one going in!|That'll itch.|Green cloud, stay clear!`,
    incoming: `Grenade! Move!|Get away from it!|Run, run, it's live!|Look out!|Not good, not good!|Scatter!|Kick it back! No? Run!|It's right there!|Down, get down!|He threw something!|Bomb!|Get off, get off!|Clear out!|Whose is that? Whose is that?|Under my feet! Under my feet!|Away from the wall!`,
    hit: `I'm hit!|Ah! He got me!|That stings!|Took one!|Got tagged!|It's just a scratch.|My arm!|Through the vest!|Still standing!|Ow! You'll pay for that!|I'm bleeding here!|He can shoot, this one!|That one went through!|Who shoots like that?|Lucky shot!|Not my good jacket!|Right in the ribs...|I felt that!|Son of a...|Is that my blood?|Good thing I wore this.|Missed anything important?|Hit, still fighting!|My leg, my leg!|Alright. Now I'm angry.|Rude!|I've had worse.|That's going to scar.`,
    hitre: `Can you move?|Stay with us!|Walk it off.|Get behind something!|How bad is it?|Put pressure on it.|You're fine. Mostly.|Shake it off!|Pull back, I'll cover!|Keep talking to me.|Same spot as last time?|Don't look at it.|Get that wrapped up.|You've had worse.|Stop leaking.|Told you to keep low!|I've got him, patch up.|Breathe.`,
    badly: `I'm in bad shape...|Can't... keep this up.|I need help over here!|I don't feel so good.|Everything's spinning.|This is it for me, isn't it?|Someone, please!|Too much blood...|I can't feel my hand.|Don't leave me here.|Medic! Anybody!|I'm going down...|It's bad. It's really bad.|Tell my brother... never mind.|One more and I'm done.|Losing it here!`,
    heal: `Patching up.|Give me a minute, I'm bleeding.|Wrapping it, wrapping it.|Hold still, stupid arm.|Where's the bandage...|This'll hold. Probably.|Let me fix this first.|Out of the fight for a bit.|Need to stop this bleeding.|Ugh. Hate needles.|Bandage on. Okay.|Doing some sewing over here.|Can't fight with a hole in me.|Medicine first, revenge after.|Just a bit of tape and I'm new.|Keep him away while I do this.|Deep breath. Pull it tight.|Nobody look, it's ugly.|Two minutes. Give me two.|Good as... well, not new.`,
    healre: `Take your time, we've got it.|Hurry, though.|Need a hand with that?|Tie it higher up.|That looks awful.|Don't waste the good bandages.|I'll keep him busy.|Leave some for me.|You're getting good at that.|Tell me when you're back.|Tight, not that tight.|I've got you covered.`,
    rescue: `Hold on, I'm coming to you!|I've got you, stay awake!|Don't you die on me!|Dragging him out!|Somebody cover us!|Come on, up you get!|Not today, friend.|Stay with me!|Let me see it. Oh. Okay.|Breathe! Come on!|I'm not carrying you far.|Open your eyes!|You're heavier than you look.|Clear! Again!|He's still warm, there's time!|Nobody gets left here.`,
    thanks: `I'm up. I'm up.|What happened?|I owe you one.|Thanks. Really.|Did we win?|My head...|Give me my gun back.|I saw a light. It was ugly.|You took your time.|Back from the dead. Again.|Next one's on me.|Help me up.`,
    mandown: `Man down!|We lost one!|He's down! He's down!|No! Get up!|They got him!|He dropped him!|One of ours is down!|Oh no. Oh no no.|You'll pay for that!|He was my friend!|That was my cousin!|He's not moving!|Somebody check on him!|Damn it, he's gone.|He had my lighter.|You animal!|One less. Keep fighting!|He owed me money!|Don't look, keep shooting.|Get him back, somebody!|We're losing this!|That's two I've buried this week.|He was only going for water...|Right in front of me!|Close his eyes later. Fight now.|They're picking us off!`,
    anger: `Kill him! Kill him!|He's dead for that.|No mercy now.|I'll do it myself.|He's mine, you hear?|Make it hurt.|For all of them.|Nobody walks away from this.|I want his boots.|Get him! Whatever it takes!|We finish this. Now.|Later. Cry later.|I'm fine. I'm fine. Shoot.|Then let's not waste it.|He'd want us to win.|Bury him after.`,
    last: `Just me now, huh?|All of them... gone.|Fine. One on one.|I'm the last one. Great.|You think I'm scared?|Hello? Anybody left?|You did all this?|Come on then! Come on!|I should have stayed home.|Alright. My turn.|Nobody left to share the loot with.|You won't leave either.|I've got nothing to lose now.|One of me is plenty.`,
    kill: `Got him!|He's down! We got him!|That's done.|One less.|Told you I'd get him.|Stay down.|Told you to turn round.|Easy.|And that's that.|Dropped him.|Nice shooting, me.|Rest in pieces.|He fought well. Not well enough.|Check he's really dead.|Next!|Scratch one.|Should have run.|That's for my friend.|Good night.|Anybody else?|Who wants his backpack?|Not so tough.|Lights out.|Dibs on his gun.`,
    killre: `Good shot.|I had him!|Finally.|Search him.|Nice work.|I get first pick.|Is he dead dead?|One more for the crows.|That was mine, you know.|Anyone hurt?|Remind me not to cross you.|Took all of us, too.|Let's not stay here.|Well done. Now reload.`,
    down: `He's down, finish it!|He's not dead yet.|On the ground. Look at him.|Don't let him get up!|Out cold. Easy pick.|Look who's sleeping.|End it, quick.|Get his things first.|Sorry about this. Not really.|He's twitching.`,
    zed: `Tiki! {dir}!|One of the dead, {dir}!|Zombie, watch it!|Dead one coming in!|Here comes a mask.|Ugly one at {dir}!|Wooden face, {dir}!|Walker on the {dir}!|Mind the dead one!|Not you again.|I hate their faces.|Keep it off me!|It smells worse up close.|Get back in the ground!|Can you deal with that one?|It's looking at me.|They never knock.|One stray. I've got it.|Shoot it in the mask!|Down, dead thing!|Hello, handsome.|It's not even running. Rude.|Something's shuffling, {dir}.|There's always one more.|Grass skirt, {dir}!`,
    horde: `That's a lot of them!|There's too many!|The whole village is coming!|Horde! {dir}!|Oh, you have to be kidding me.|They're everywhere!|We can't shoot all of those!|Form up! Backs together!|Count them later, shoot now!|The noise brought them!|Where do they all come from?|Look at that. Just look at that.|It's a wall of them!|Everybody shoot, everybody!|Don't let them close in!|I'm not dying in a luau!|Thirty. At least thirty.|Hold them off!|Nobody told me about THAT many.|We need a door. Any door!`,
    grabbed: `It's got me!|Get it off! Get it off!|Let go! Let go!|It's biting!|Help! Dead one on me!|Off, off, off!|My arm, it's got my arm!|Not the face!|Somebody hit it!|Pull it off me!|Its nails! Ah!|Why me?`,
    grabre: `Hold still, I'll get it!|Push it away!|Kick it!|I'm coming!|Don't let it bite you!|Duck!|Hit it with something!|Get your elbow in its mask!|Lean left! Left!|I can't shoot, you're in the way!`,
    run: `Fall back!|Run!|We can't stay here!|Get out, get out!|Back, back, back!|Too many, let's go!|I'm not dying here!|Leave it, run!|Move your legs!|This way! Come on!|Regroup {dir}!|Drop it and run!|New plan: running!|Out, before they close the street!|Go! Don't look back!|I'm gone!|Every man for himself!|Break off, break off!|Catch your breath over there!|Not worth it, go!`,
    back: `Okay. I'm okay. Back in.|Right, where were we?|Got my breath back.|Again. Let's go again.|Loaded and ready.|Coming back in!|Miss me?|Alright, round two.|Fine, let's finish this.|Ready again.|They've thinned out, go.|Back in the game.`,
    burning: `I'm on fire!|Put me out! Put me out!|Hot, hot, hot!|Burning! Burning!|Water! Anybody, water!|My sleeves!|Roll, roll, roll!|Aaah! Fire!|It won't go out!|Smell that? That's me!`,
    blind: `I can't see!|My eyes!|Everything's white!|Who turned the sun on?|Don't shoot, I can't see!|Can't hear, can't see!|What was that?|Blink. Blink. Nothing.|Where are you all?|Somebody talk to me!|Ears are ringing!|I'm just going to hold still.`,
    spored: `Something's growing on me!|Don't breathe it in!|I'm itching all over.|Spores! In my mouth!|Is that... a mushroom?|Get this stuff off me!|I need pills for this.|Cough... it's in my lungs.`,
    sniper: `Sniper! Get down!|He's got a long gun!|Stay out of the open!|Don't cross the street!|Keep walls between you and him!|He'll pick us off, move up!|Get close, he can't aim close!|That was from far off!|Zigzag, zigzag!|He's got a scope, heads in!|From cover to cover, nobody stops!|He only needs one, remember that.`,
    fort: `Into the house, quick!|We hold this place.|Everybody in!|Take a window each.|This'll do. Shut the door.|Nobody opens that door.|Good walls. I like it.|Let him come to us now.|Upstairs would be nice, if there was one.|Our house now.|Windows! Watch the windows!|Lock it behind you!|Make it a fortress.|We sit tight here.|Any food in this place?|Pick a room.`,
    board: `Boarding it up.|Pass me the nails.|This plank should hold.|Hammer time.|Nobody's coming through that.|Hold this straight for me.|Ugly but solid.|My father was a carpenter. I wasn't.|One more board.|There. Try that, dead things.|Mind your fingers.|That should slow them down.`,
    shut: `Door's shut.|Shut it, shut it!|Locked.|Keep that closed!|Lean on it!|Were you born in a barn?|Bolt it.|They're at the door!|Hold the door!|Close it behind you, please.`,
    breach: `Breaching!|Going through!|Kicking it!|Door's coming down!|Stand back!|Open up!|This door's in my way.|Everybody through, now!|Bang goes the lock.|Surprise!`,
    trap: `Watch it, trap!|Someone left us a gift.|Don't step there!|Tripwire. Cute.|Got it. Safe now.|Whoever built this hates ankles.|Careful, there may be more.|Slow. Look at the floor.|Almost lost a foot there.|He's been busy.`,
    voice: `You hear that? Somebody's talking.|Voices, {dir}.|Someone can't keep quiet.|Shh! Listen. {dir}.|That's not one of us talking.|I hear you, chatterbox.|He's got a radio.|Loud one, isn't he?|Keep talking, friend...|Did you say something? No?`,
    noise: `What was that?|Shots, {dir}.|Something fell over there.|Who's shooting?|That came from the {dir}.|Did you hear it too?|Not us. So who?|Somebody's having a bad day, {dir}.|Go and look. No, you go.|I don't like that sound.`,
    noisere: `I heard it.|Probably rats.|Probably nothing.|Rats don't have guns.|Let's have a look.|Stay here.|You first.|Could be one of them.|Leave it.|Eyes open, then.|Wind, maybe.|That was no wind.`,
    dark: `Can't see my own hand.|Who's got a light?|Stay close, it's pitch black.|Batteries are nearly dead.|I hate the dark.|Don't shine that in my eyes.|Something moved. I think.|Turn that lamp off, he'll see us.|Feels like something's breathing here.|If you hold my hand I'll shoot you.|Where's the switch?|Listen instead. You can't look anyway.|Darkest hole in the whole town.|Mind the step.`,
    rain: `Lovely weather.|I'm soaked.|My boots are full.|At least it washes the blood off.|This rain never stops.|Can't hear a thing in this.|Powder's getting wet.|Should have brought a hat.|Good day to stay in.|Drip, drip, drip...|Smells better when it rains, though.|I'm going to catch something.`,
    loot: `What have we got here?|Finders keepers.|This'll come in handy.|Mine now.|He won't need it.|Anything to eat in there?|Ooh, nice.|Ammo! Finally.|Check his pockets.|Junk. Junk. Ooh.|Taking this.|Don't touch, I saw it first.|Half a bandage. Better than none.|Who throws this away?|Fits me, even.|Christmas came early.|Quick, before they come back.|Grab what you can.|Still loaded. Lovely.|One man's rubbish...|I've been looking for one of these.|Pockets are full. Never mind, more.`,
    lootre: `Anything good?|Share it.|Half of that's mine.|Hurry up.|Any smokes?|Leave the socks.|Check for a can opener.|You always get the good stuff.|Let me see.|Is it loaded?|Don't take all of it.|If it's chocolate, tell me.`,
    eat: `Cold beans again.|Needs salt.|I'd kill for a pizza.|Don't look at me while I eat.|Tastes like the can.|Best thing I've had all week.|Anybody want the rest?|I was starving.|Is this dog food? Never mind.|Mm. Coconut.|Water. Finally.|That went down the wrong way.`,
    ffire: `Hey! That's me!|Watch where you're shooting!|I'm on your side!|Friendly! Friendly!|Are you blind?|Do that again and I'll shoot back!|Check your targets!|You nearly took my head off!|That was one of ours, you idiot!|Wrong guy!`,
    ffirere: `Sorry!|You walked in front of me!|My bad.|Then don't stand there!|I thought you were him.|It was dark!|You're alive, aren't you?|Won't happen again. Probably.`,
    taunt: `You can't win this!|Come out and I'll make it quick!|My grandmother shoots better!|Is that all you've got?|We've got all day!|Give us your boots and you can go!|You're surrounded, stupid!|Running already?|I can smell you from here!|You should have stayed on your island!|Drop the gun and we'll talk!|Nobody's coming for you!|What's your name? For the grave!|Hiding won't help!|You're leaking, friend!|Peekaboo!|There's six of us and one of you!|You call that aiming?|Tired yet?|I'll wear your hat tomorrow!|Nice backpack! It's mine soon!|You're only making it worse!|Still alive? Impressive!|Say hi to the dead ones for me!|Want a hand reloading?|Let's make this fast, I'm hungry!|We only want your stuff! And your life!|Throw out your ammo and walk away!`,
    idle: `My feet hurt.|I miss coffee.|Three days without a proper wash.|You ever notice the masks all look different?|I had a boat once.|Who's cooking tonight?|I counted eleven yesterday.|It's too quiet.|This town used to have a cinema.|If I find one more can of peas...|Somebody fix that light.|I dreamt about bread.|I think my watch stopped.|One day we'll laugh about this.|Not today, though.|I could sleep standing up.|My gun needs a clean.|Hmm hm hmm...|There used to be music here.|I'd trade a rifle for a warm bed.|Don't touch my bag.|Whose sock is this?|The crows are back.|I swear that statue moved.|Left foot, right foot.|I should learn to cook.|Another beautiful day in paradise.|I'm down to one good shoe.|Anybody remember what day it is?|These pants have seen things.|I keep hearing drums at night.|You can tell a lot from a man's boots.|Never trust a coconut that rattles.|I used to sell insurance.|If I get bitten, you can have my hat.|Smells like rain.|I could go for a swim.|Why is it always us?|Don't step on the flowers.|I named my gun. I'm not telling you.|My back is killing me.|That cloud looks like a duck.|We should paint this place.|Did anybody lock the door?|I'm not lost. I'm looking around.|Sun's nice, at least.`,
    scared: `We're all going to die here.|I want to go home.|Did it just look at me?|Stay close to me. Please.|I can't do this any more.|My hands won't stop shaking.|There's something wrong with this place.|I'm not going first.|Tell me that was you.|I heard them singing last night.|We shouldn't have come here.|What if they remember us?`,
    regroup: `On me!|Everybody still here?|Count off.|Check your guns.|Anyone hit?|Regroup, then we move.|Quick breather.|Drink something, all of you.|Mags full? Good.|Stay together this time.|That was too close.|Who's missing?|Good work. Don't relax.|We go again in a minute.`,
    regroupre: `Here.|Still here.|All good.|Mostly in one piece.|Just tired.|Two mags left.|I'm fine, stop asking.|Present, sir. Kidding.|Need a minute.|Bleeding a little. It's fine.|Never better.|My ears are ringing.`,
  };
  // ---- more of them, and what they say to and about each other and you. {name}: one of them. {hat}: what somebody has on his head. {gun}: what somebody holds
  const more = {
    contact: `{dir}, by the wall!|Hands! I see hands!|Boots on the ground, {dir}!|{name}, {dir}! Look!|That shadow has a gun!|Not alone after all!|One visitor, {dir}!|He's lost, or stupid. {dir}!|{name}, on your side!|Right there, right there!`,
    ack: `{name} sees him too.|Same target.|Taking the shot.|Him? Easy.|Way ahead of you.|I was wondering when he'd show up.|Got it, {name}.|One target, five guns. Fine.`,
    lost: `{name}, did you see where he went?|He was standing right there!|Magic trick. Very funny.|Now he's behind us, I bet.|Smoke and nothing.|He's under something.|I looked away for one second!`,
    lostre: `{name}, look behind that.|You look. I'll complain.|Quiet, then we'll hear him.|He's got to breathe sometime.|Nobody vanishes.|Under the table, maybe?|Turn round slowly.`,
    search: `Little survivor... where are you...|Under the bed? No.|If he's in the fridge, I quit.|Somebody's been eating here.|{name}, you take that room.|Warm chair. He's close.|I only want to talk. Loudly.|Any second now.|Empty shelf, empty room, empty stomach.`,
    flank: `{name}, keep shooting!|Long way round, short way home!|Hold his eyes, {name}!|If I'm not back in a minute, run.|Behind the bins, watch me!|This is why I stay thin!`,
    cover: `Run, {name}! Run!|{name}, move, I'm on him!|You're good, {name}!|Not one shot at you, I promise!|Keep going, don't stop!|I've got two mags for this. Go!`,
    rush: `{name}, with me!|Faster! Faster!|Through the door!|He's only one man!|Let me at him!|Boots first!|Last one there reloads for everybody!`,
    pinned: `{name}! Do something!|I can hear them go past!|My hat! He shot my hat!|I live here now!|Tell him to stop!|He's not even aiming and it's working!`,
    reload: `{name}, cover me!|Wrong pocket. Wrong pocket!|Who packed this thing?|Slippery little rounds!|In you go... come on...|Seven, eight... there!`,
    reloadre: `Got you, {name}.|Did you drop one again?|Slower than my grandfather.|I'm counting. Four. Five.|He's looking the other way, load.`,
    hit: `{name}, I'm hit!|He got the good shoulder!|Ow! Ow! Rude!|Right through the sandwich!|That was a new shirt!|I've sprung a leak!|Hey! That hurt!`,
    hitre: `{name}! Get down!|Is it deep?|Press on it, {name}!|I told you to duck.|You're still standing. That's good.|{name}, look at me. Look at me.`,
    badly: `{name}... I can't...|Take my boots, {name}...|It's cold all of a sudden...|I think I'll sit down...|Somebody tell them I was brave...`,
    heal: `Where's that needle, where's that needle...|{name}, hold this end.|It's only red. Red's fine.|Bite on something. Okay. Go.|This one's my last bandage.`,
    healre: `Hold still, {name}, you're shaking.|Is that MY bandage?|You missed a bit.|Other arm, {name}.|Looks like a sausage. It'll do.`,
    rescue: `{name}! Hey! {name}!|Up, {name}, up!|You still owe me dinner, {name}!|Wake up, or I'm taking your rifle!|I've got a pulse! I think!`,
    mandown: `{name}'s down!|They killed {name}!|{name}! No!|{name} isn't answering!|Oh, {name}, you idiot...|{name}! Get up, get up!|That was {name}!|{name} had the map!`,
    anger: `That's for {name}!|{name} deserved better.|I'll carry {name} home. After.|You'll wish you'd kept walking!|I am going to use ALL of my bullets.`,
    killre: `Write it on the wall, {name}.|{name} gets the boots.|You counted that one? I hit him first.|Somebody check the bag.|Good eye, {name}.`,
    zed: `{name}, one behind you!|Mask, {dir}! Drop it!|That one's still wearing a tie.|It's following you, {name}.|Go away! Shoo!|Leaves, bones and bad breath.|Somebody's uncle, {dir}.`,
    horde: `{name}, how many can you see?|All of them. That's all of them!|The drums stopped. That's bad!|Do NOT shoot unless you mean it!|It's a parade! Of teeth!`,
    grabbed: `{name}! Get it off me!|It's got my sleeve!|Splinters! It has splinters!`,
    run: `{name}, leave it! Run!|Legs, don't fail me now!|Not like this!|Quick, before the street's full!`,
    incoming: `{name}, by your foot!|Live one! LIVE ONE!|Out, out, out!|That's not a coconut!`,
    taunt: `I've seen scarier coconuts!|Did your mask fall off?|You reload like you're knitting!|We've got snacks and all night!|Come and join us! Lie down first!|I named a bullet after you!|Even the dead run better than you!|You're lost, aren't you?|Keep running! I like the exercise!|Leave the backpack, keep your knees!|Knock knock! Your turn!`,
    idle: `{name}, you're standing on my foot.|{name}, stop humming.|My knee says it'll rain.|I had it all worked out, you know. Then this.|I can't feel my toes. Are they there?|Whoever's snoring, stop.|I found a spoon today. Good day.|Somewhere there's a beach without dead people.|I'd pay good money for a haircut.|Hm hm hm... mm hm...|La la... no, that's not how it goes.|{name} owes me three cans.|Remember doorbells?|I still have my house key.|My horoscope said today would be quiet.|Do you hear drums, or is it me?|Ten steps that way, ten steps back. My life.|If the lights go out, nobody panic. I'll panic.|This wall and I are good friends now.|One day I'll sleep in a bed with four legs.|What do you call a tiki with no torch? Harmless.|My gun jams when I talk to it.|I keep dreaming about elevators.|Nobody told me the end would have so much walking.|I'm saving this bullet for a special occasion.`,
    scared: `{name}, don't leave me here.|Why is it smiling?|I counted us. I counted one too many.|It knew my name.|If I scream, that was the plan.`,
    dark: `{name}? Is that you?|Say something if you're not dead.|I've got my hand on the wall. I hope it's the wall.|Shh. Feet.|My lamp's dying. So is my mood.`,
    rain: `Even the dead look sad in this.|My soup's getting bigger.|{name}, you smell like wet dog.|Puddles. I hate puddles.`,
    loot: `{name}, come and look at this!|Heavy. Heavy is good.|It has a price on it. Cute.|Who hides money in a shoe?|A toothbrush! A new one!|Dibs. Dibs. Also dibs.`,
    regroup: `{name}, are you with us?|Heads up, everybody. Count.|Who's bleeding? Hands up.`,
    regroupre: `{name}'s here.|I lost a shoe. Otherwise fine.|Here. Hungry. But here.`,
    fort: `{name}, take the back.|Couch against the door, quick!|I call the room without bones in it.`,
    noise: `{name}, was that you?|A bottle. Somebody kicked a bottle.|Glass, {dir}.`,
    thanks: `{name}, I could kiss you.|I dreamt I was a coconut.`,
    // to and about you
    preload: `He's reloading! Go!|He's empty! Now, now!|Hear that click? Move!|Changing mags, he's changing mags!|Now or never, he's loading!|He's dry! Get him!|Busy hands! Shoot him!|{name}, he's reloading!|Don't let him finish that!|Two seconds, that's all we need!`,
    pheal: `He's patching himself up!|Bandage out! Don't let him!|He's hurt! He's wrapping something!|No time for doctors, friend!|He's bleeding, keep on him!|Look at him, playing nurse!|Interrupt that, somebody!|Is that a needle? Shoot him!`,
    prun: `He's running!|Look at him go!|After him!|Coward! Come back!|Don't let him out of the street!|He's leaving! Rude!|Run, rabbit!|Cut him off, {name}!|That's right, run!|He's quick, I'll give him that.`,
    pmelee: `He's got a blade!|Careful, he wants to hug you!|Don't let him get close!|No gun? Is he serious?|He's bringing THAT to a gunfight!|Keep him at arm's length!|Swinging things at us now!`,
    phat: `Is he wearing a {hat}?|Shoot the one with the {hat}!|Nice {hat}! It'll look better on me!|I want that {hat}.|Who fights in a {hat}?|{hat}, {name}. Look. A {hat}.|Watch out, he brought a {hat}!|I'm being shot at by a {hat}!|Give me the {hat} and you can go!|Aim just under the {hat}!`,
    lampout: `Who killed the light?|He shot the lamp!|Dark! He wants it dark!|Hey! We need that!|Lights are going out on purpose!|Great. Now I can't see my own feet.|Clever. Stay close.|{name}, got a torch?`,
    heckle: `Nobody asked you!|Save your breath, you'll need it!|Talk less, bleed more!|What? Speak up, I'm shooting!|That's nice. Hold still!|Tell it to the crows!|Big words!|He talks! They usually don't!|Can't hear you over all this lead!|Blah, blah, blah!|Write it down, we'll read it later!|I liked you better quiet!`,
    overheard: `You hear that? Somebody talking.|Voices. {dir}.|Shh, shh. Listen.|There. Again. {dir}.|That's not one of ours.|Somebody's chatty.|Keep talking, whoever you are...|People, {dir}. Talking people.|He should have whispered.`,
    greetre: `Oh, hello. Goodbye.|Hi! Now drop the gun!|Hello yourself!|Well, he's polite.|Hey there. Wrong street.|Good evening! Hands up!|Hi. No.|Did he just say hello?`,
    begre: `Sorry, friend. Times are hard.|Please? Did he say please?|Don't beg. Makes it awkward.|We're past that now.|You should have thought of that earlier!|Aw. No.|Peace? What would we eat?|Put the gun down first, then we'll see!|I almost feel bad.|Truce ended about a year ago!`,
    insultre: `Say that again!|My mother taught me that one!|Oh, he's got a mouth on him!|You kiss coconuts with that mouth?|That one hurt more than the bullets!|Rude! RUDE!|Now it's personal!|{name}, he means you.|I've been called worse by better!|Come over here and say it!`,
    askre: `Questions? Now?|Nobody knows, friend!|Who wants to know?|None of your business!|Ask me when you're lying down!|That's a very good question. Shoot him.|Because we were here first!|I'll tell you if you come closer!`,
    laughre: `What's so funny?|Stop laughing!|He's laughing. Why is he laughing?|That's creepy. Shoot faster.|Glad somebody's having fun!|Laugh at THIS!`,
    // to each other
    call: `{name}, watch that door.|{name}, stay where I can see you.|{name}, how are you for ammo?|You all right, {name}?|{name}, your turn to look outside.|Hey, {name}. Heads up.|{name}, stop kicking that.|{name}, you're too loud.|Come here, {name}, look at this.|{name}, did you eat?|Keep up, {name}.|{name}, safety on, please.`,
    callre: `Yeah, yeah.|I'm on it.|Always me.|Fine here.|Two mags and a bad mood.|I ate your beans. Sorry.|In a minute.|Why me?|Sure, boss.|You're not my boss.|Okay. Okay!|Never better.`,
    hatme: `Nice {hat}. Where'd you find it?|That {hat} makes you a target, you know.|Is that a new {hat}?|I'd trade you two cans for that {hat}.|You look ridiculous in that {hat}.|That {hat} suits you. Sort of.|Did somebody die in that {hat}?`,
    hatre: `Found it. It was on somebody.|Jealous?|It's warm. Leave me alone.|Three cans.|It was free.|It stays on.|My mother made it. No, she didn't.|It's lucky. I'm alive, aren't I?`,
    gunme: `Still carrying that {gun}?|How's the {gun} holding up?|A {gun}. Fancy.|Your {gun} rattles when you walk.|When did you last clean that {gun}?|I'd swap you for the {gun}.|That {gun} is older than me.`,
    gunre: `It's never let me down.|It shoots. That's all I ask.|Hands off.|Better than your aim.|It pulls to the left a bit. So do I.|I sleep next to it.|I cleaned it on Tuesday. Some Tuesday.|You couldn't carry it.`,
  };
  for (const k in more) foe[k] = (foe[k] ? foe[k] + '|' : '') + more[k];

  // [first, second, first, ...]: two of them, when it's quiet
  const chat = `You ever kill somebody before all this?>No. I was a dentist.>...That explains the pliers.|What will you do when it's over?>Sleep.>And then?>Sleep some more.|Is that my canteen?>It was.|Heard from the others?>Not since Tuesday.>What day is it?>No idea.|Do you think they feel anything?>The dead? I hope not.>I hope they do.|You snore, you know.>I do not.>The dead ones moved away from you.|Got any food?>Depends. Got any bullets?>Three.>Then half a can.|My brother went north.>Any news?>No.>North is big. He's fine.|Why the masks, though?>Somebody made them. That's what bothers me.|How many rounds have you got?>Enough.>That's not a number.>It's not a good number.|You missed yesterday. Six times.>The sun was in my eyes.>It was raining.|Would you eat a coconut that fell on somebody?>Is he dead?>Does it matter?>A little.|I found a dog yesterday.>Where is it?>It found somebody better.|Who put you in charge?>Nobody. You all just kept following me.|What's in the bag?>Nothing.>It's moving.>Nothing you need to know about.|I had a house with a pool.>I had a flat with mould.>And now we have a street.|Did you lock the door?>I thought you did.>...Go and look.|Let's split up.>Have you never seen a film?>Good point.|You're bleeding.>It's not mine.>Whose is it?>Long story.|How far is the coast?>Two days on foot.>And by car?>Do you see a car?|Tell me something nice.>There's jam in my bag.>What kind?>Apricot.>I take it all back, you're a good man.|I think that one was my neighbour.>The one with the red mask?>He still owes me a ladder.|Cards tonight?>You cheat.>Only when you're losing.|If I turn, you shoot me. Deal?>Deal.>You said that very fast.|What did you do before?>School teacher.>Then this must feel familiar.|Is it me or is it getting colder?>It's you.>Give me your jacket.>It's getting colder.|I heard a helicopter last week.>And?>And nothing. It flew away.|We should name this place.>It has a name.>Something better than that.|Do you hear drums?>No.>Me neither.>Why did you ask, then?|That's a nice gun.>Don't even think about it.>I'm only looking.>Look with your hands down.|I'm thinking of growing tomatoes.>Here?>Life goes on.>Not for the tomatoes.|How's the leg?>Attached.>That's the spirit.|Who's got first watch?>You.>I had it last night.>And nobody died. You're a natural.|You smell that?>That's the drain.>That's you.>That's both of us.|Ever been on a plane?>Once. Never again.>Well. You got your wish.|Do you believe in ghosts?>I believe in ammunition.|I miss my wife.>Did she...?>No, no. She left before all this.>Lucky woman.|They were singing last night. The dead.>Songs?>One song. Over and over.>Don't tell me which one.|What's for dinner?>Beans.>And tomorrow?>Beans, but colder.|Your boot's untied.>I'm not falling for that again.|You think anyone's looking for us?>I owe a lot of people money.>So, yes.|You ever get used to it?>To what?>Never mind. You did.|Remember traffic jams?>I'd give anything for one.>With the radio on.>And somebody shouting.|I saw lights on the hill.>People?>Or somebody who wants us to think so.|You trust the new guy?>I don't trust the old guys.|How do you sleep at night?>In turns.|I swear the statue was facing the other way.>Stop it.>I'm just saying.>Stop saying.|What if we just... stopped?>Stopped what?>Shooting everybody.>And eat what?|Is this thing on?>If you're talking to your watch again, I'm leaving.|Nice hat.>Thanks. Belonged to a friend.>Where is he?>Not in his hat.|Can you swim?>No.>Then let's hope they can't either.|Left or right?>Left.>Last time left was a disaster.>Last time I said right.|I've been thinking.>That's how it starts.|One day somebody will find our things and wonder.>Wonder what?>Why you had nine spoons.>They're good spoons.|What's your real name?>You're using it.>No, I'm not.>Then don't start now.|How many cans are left?>Four.>There were six.>I counted wrong. Yesterday. Twice.|My boots are talking.>What do they say?>Flap, flap, flap.|Do you know any songs?>One.>Is it the one they sing?>...Not any more.|If we find a boat, who steers?>Me.>You can't swim.>That's why I'd be careful.|I think that one winked at me.>It's a mask.>A winking mask, then.|Did you lock your house? Back then?>Twice. I went back to check.>Good. Nobody stole the zombies.|What did you do before?>Lifeguard.>Here?>That's not funny.|I'm writing a book.>About what?>Beans.>It'll be a short one.>It has a sequel.|You're bleeding.>It's ketchup.>It's not ketchup.>Let me have this.|Ever talked to one of them?>I said sorry once.>And?>It didn't accept.|Who built all these statues?>Nobody. That's the worst part.|Do we have a plan?>Walk. Eat. Shoot. Sleep.>And in the long run?>Repeat.|Trade you my chocolate for your torch.>It's empty.>So's the wrapper.|You were talking in your sleep.>What did I say?>Coordinates.>...Forget them.|Look at the stars.>It's the ceiling.>Let me have this.|What day would it be?>Friday.>How do you know?>I decided.|I found a letter in that house.>What did it say?>Back in five minutes.|Do you ever think about the people we...?>No.>Me neither.>...Every night.|Give me one reason to keep going.>Peaches in syrup.>...Good reason.|I used to be afraid of spiders.>And now?>I'd marry one if it kept watch.|Is it me or is it getting hotter?>It's you. You're standing in the campfire smoke.|What's that tattoo?>A mistake.>It's spelled wrong.>That's the mistake.|You ever miss work?>I miss lunch.|How far is the coast?>Two days.>You said that two days ago.>Then we're close.|Who's got the map?>You had the map.>No, I had the tissue.>...Oh no.|If you could eat anything right now?>Soup. My grandmother's.>What's in it?>I don't know. That's why I'll never have it again.|I hate this town.>What's wrong with it?>It bites.|I think the new boss is lying to us.>We don't have a boss.>Then who's been giving orders?>...|My gun has more names than friends.>What's it called today?>Patience.|You hear that dripping?>That's the pipe.>We don't have pipes.>Then I didn't hear it.|Quick, think of something nice.>A door that closes.>Nice. Very nice.|What happens if we win?>Win what?>I don't know. I hoped you did.|They say there's a radio station up north.>What do they play?>One man, reading names.>Whose?>Ours, last week.|Do you want the good news?>Is there any?>No. I was being polite.|I keep a list of everything I'm sorry for.>How long is it?>I ran out of pencil.|Can I tell you a secret?>No.>I ate the peaches.>I said no!|Why do you always walk in front?>So nobody eats me first from behind.>That makes no sense.>And yet, here I am.|I saw my old teacher yesterday.>Alive?>Not really. Still gave me a look.|Got a light?>We don't smoke.>I meant a torch.>We don't have that either.|Do you think coconuts know?>Know what?>...Forget I spoke.|Five minutes of rest.>You said that an hour ago.>I'm very good at it.|Do you believe we'll make it?>Statistically? No.>And otherwise?>Statistics are dead too.|That was my favourite cup.>You drank out of a skull.>It had a handle.|When this is over, I'm opening a bar.>What'll it be called?>Last Coconut.>I'd drink there.|You're quiet today.>I'm saving it up.>For what?>For when you're asleep.|What's the first thing you'll do back home?>Take my shoes off.>And then?>That's as far as I've got.`;
  // you: about what you'd otherwise have to look up
  const me = {
    empty: `Empty!|I'm out.|Click. Of course.|Need to reload.|Mag's dry.|That was the last round in it.|Nothing in the chamber.|Out! Reloading... now.|It's empty.|Load, load, load.`,
    lastmag: `That's my last mag.|Last one. Make it count.|No more mags after this.|This is all I've got.|Better aim now.|One magazine left. This one.|After this it's the knife.`,
    noammo: `No ammo left. At all.|Completely out. I need rounds.|Nothing left for this gun.|I'm holding a very expensive stick.|Not a single round on me.|Need ammo, or another gun.`,
    hungry1: `I could eat.|Getting hungry.|My stomach's talking.|When did I last eat?|Some food would be nice.|A coconut would be great now.`,
    hungry2: `I'm really hungry.|Need to eat something soon.|My stomach hurts.|I can't think of anything but food.|I'd eat it cold, straight from the can.`,
    hungry3: `I'm starving. Literally.|If I don't eat now, that's it.|I'm getting weak. Food. Now.|My legs are giving in. I have to eat.`,
    thirsty1: `I could use a drink.|Mouth's getting dry.|Bit thirsty.|Some water would be good.|Warm today. Need a sip.`,
    thirsty2: `I really need water.|My throat's like sand.|So thirsty.|My lips are cracking. Water.|I'd drink rain at this point.`,
    thirsty3: `I need water right now.|I can't go on without water.|My head's pounding. Too dry.|Drying out here. This is bad.`,
    bleed: `I'm bleeding. {part}.|That's blood. My {part}.|Need to wrap my {part}.|My {part} is leaking.|Better bandage that {part}.|Blood on my {part}. Mine.`,
    bleedbad: `I'm losing a lot of blood.|This won't stop by itself.|Too much blood. Bandage, quick.|I'm getting dizzy. It's the bleeding.|Need to stop this, now.`,
    artery: `It's spurting! {part}! Tourniquet!|That's an artery. My {part}. Tie it off!|My {part}, it's pumping out! Tourniquet, quick!`,
    stopped: `Bleeding's stopped.|Okay. That's holding.|Good. No more blood.|Wrapped up. Better.|That'll do.`,
    bone: `My {part}'s broken.|Something snapped. My {part}.|Can't put weight on this {part}. It's broken.|I need a splint for my {part}.|That's not how a {part} should bend.`,
    joint: `My {part}'s out of its joint.|I have to pop my {part} back in.|My {part} is in the wrong place.`,
    sprain: `Twisted my {part}.|My {part} doesn't like that.|Ow. My {part}. Sprained, I think.`,
    burn: `My {part}'s burnt.|That's a burn. My {part}.|Need something cool on this {part}.`,
    shrap: `There's metal in my {part}.|Splinters. In my {part}. Lovely.|I need tweezers for my {part}.`,
    infect: `This wound's gone bad. {part}.|My {part}'s hot and swollen. Infected.|That {part} smells wrong. Antiseptic.|I should have cleaned my {part}.`,
    spore: `Something's growing on me.|I breathed that stuff in.|I need antifungal pills.|My skin's turning green. Not good.`,
    low: `I'm hurt pretty badly.|Can't take much more of this.|I need to patch up.|That's more hits than I'd like.|I should get out of here.`,
    dying: `I'm not going to make it like this.|One more hit and I'm gone.|I'm fading. Do something.|Everything's going dark.|Not like this...`,
    fire: `I'm on fire!|Hot! Water! Roll!|Burning! Get it off!`,
    heavy: `I'm carrying too much.|My back hates me.|I should drop something.|This bag weighs a ton.`,
    full: `No room for that.|My bags are full.|I'd have to drop something first.|Can't carry any more.`,
    locked: `Locked.|It's locked.|Won't budge.|Somebody locked this.|Not getting in that way. Quietly, at least.`,
    jam: `It's jammed!|Jam! Jam!|Stuck. Of course it's stuck.|Come on, come loose.|That's what I get for building it myself.|It won't cycle.|Not now, you piece of junk.`,
    broken: `It's come apart in my hands.|Well, that's broken.|It held longer than I thought.|That's done for. I need a workbench.|There it goes.`,
    battery: `The battery's dying.|Light's nearly gone.|Need a new battery for this.`,
    dead: `The battery's dead.|There goes my light.`,
    armour: `My {what} is shot to pieces.|This {what} won't stop anything now.|My {what}'s finished.`,
    cold: `I'm freezing.|I'm soaked and I'm cold.|I need to get out of this rain.`,
    head: `My head's ringing.|Everything's blurry.|I hit my head hard.|Two of everything. Great.`,
    friend: `{name}'s down!|{name}! Hold on!|{name} is hurt! I need to get to them.|They got {name}!`,
    friendko: `{name}'s out cold.|{name}, wake up!|{name}'s unconscious. Smelling salts, quick.`,
    helped: `Thanks, {name}.|I owe you, {name}.|You saved my skin, {name}.`,
    up: `I'm back.|What happened?|How long was I out?|Ugh. Alive.`,
    tired: `Need to catch my breath.|My arms are heavy.|Can't swing any more.`,
    pills: `The painkillers are wearing off.|It's starting to hurt again.`,
  };
  // ---------------------------------------------------------------- mouths that were never washed out with soap
  const rough = {
    contact: `Fuck, {dir}! He's right there!|Shit, somebody's here! {dir}!|There's the bastard! {dir}!|Who the hell is that?!|Oh shit, live one! {dir}!|Get your ass over here, {dir}!`,
    ack: `Yeah, I see the fucker.|Got the son of a bitch.|Shit, yeah. I see him.|Damn right I'm on him.`,
    lost: `Where the fuck did he go?|Shit, I lost him.|Oh, for fuck's sake. Gone.|He was right fucking there!|Bastard's gone.`,
    lostre: `Well, find him, dumbass.|Oh, brilliant. Fucking brilliant.|You had one goddamn job.|Shut up and look.|Then open your damn eyes.`,
    search: `Come out, you little shit.|Where are you, fucker...|This place smells like ass.|I'm too old for this shit.|Nothing. Goddamn nothing.|Come on out, asshole. I'm bored.`,
    flank: `Going round his ass!|Keep the bastard busy!|I'll fuck him from the side. Up. I said up.|Don't shoot me in the ass, I'm moving!`,
    cover: `Move your ass!|Go, go, fucking go!|Run, you idiot!|I've got you, get your ass moving!`,
    rush: `Get the fucker!|Fuck it, I'm going in!|Come here, you bastard!|Eat shit!|Let's fucking go!|Tear his ass up!`,
    pour: `Fuck him up!|Shoot the shit out of it!|Give that bastard everything!|Light his ass up!`,
    pinned: `Fuck, fuck, fuck!|Shit! I'm stuck!|I can't move my damn head!|Somebody shoot that asshole!|This is bullshit!`,
    reload: `Shit, empty!|Fucking mag, get in there!|Reloading, for fuck's sake, cover me!|Hold on, hold on, shit!`,
    reloadre: `Then hurry the hell up!|Load it, damn it!|Any fucking day now!`,
    lowammo: `Shit, last mag.|I'm nearly out. Fuck.`,
    dry: `I'm out! Fuck!|Shit, nothing left!|Well, I'm fucked.`,
    nade: `Eat this, asshole!|Present for you, fucker!|Fire in the fucking hole!|Catch, dickhead!`,
    nadere: `Holy shit!|Warn me next time, damn it!|Jesus, that was close!`,
    incoming: `Oh shit, grenade!|Fuck, move, move!|Get the fuck away from it!|Shit shit shit!`,
    hit: `Ow! Fuck!|Son of a bitch, I'm hit!|Shit! My arm!|Argh, you bastard!|Fuck, that hurts!|He shot me! The asshole shot me!`,
    hitre: `Walk it off, you big baby.|Shit, how bad?|Stop bitching, you'll live.|Damn. Get behind something!`,
    badly: `Oh fuck... that's a lot of blood.|I'm fucked up pretty bad...|Shit... I can't feel my legs.|Somebody... goddamn it... help.`,
    heal: `Hold still, you stupid arm.|Shit, that stings!|Bleeding like a damn pig here.|Give me a fucking minute!`,
    healre: `Don't bleed on my damn boots.|Hurry your ass up.`,
    rescue: `Get up, you lazy bastard!|Don't you fucking die on me!|I've got you, you dumb shit.`,
    thanks: `Holy shit. I'm alive.|Fuck me, that hurt.`,
    mandown: `Fuck! They got {name}!|{name}'s dead! Shit!|No, no, no! Fuck!|Bastard killed {name}!`,
    anger: `You're fucking dead!|I'll rip his damn head off!|Motherfucker!|You piece of shit!|I'll kill that son of a bitch!`,
    last: `All right, asshole. You and me.|Everybody's dead. Fuck. Fuck!|Come on then, you bastard!`,
    kill: `Got the fucker!|Down goes the asshole!|Eat dirt, bastard.|Ha! Fuck you!`,
    killre: `About fucking time.|Hell yes!|Nice one, you crazy bastard.`,
    zed: `Oh, fuck off. Zombie!|Rotten bastard, {dir}!|Shit, that thing's fast!|Get the hell away from me!|Ugh, it stinks like shit!`,
    horde: `Holy fuck, look at them all!|Shit, shit, that's a lot!|We're so fucked!|Oh hell no!`,
    grabbed: `Get this fucking thing off me!|Shit, it's biting!|Get off, get off, you ugly bastard!`,
    grabre: `Hold still, damn it!|Oh shit, hold on!`,
    run: `Fuck this, run!|Move your asses!|Screw it, I'm leaving!|Run, you idiots!`,
    burning: `Fuck! I'm on fire!|Shit, shit, hot, hot!`,
    blind: `Fuck, my eyes!|I can't see shit!`,
    ffire: `What the fuck, man?!|Are you blind, asshole?!|You shot me, you idiot!`,
    ffirere: `Shit! Sorry!|Then get out of the damn way!`,
    taunt: `Come out, you chickenshit!|I'm gonna kick your ass!|Fuck you and your little hat!|You shoot like shit!|Your mother misses less, asshole!|Hey, dickhead! Over here!|Come get some, bitch!|I've seen dead ones with more balls!|Is that all you've got, you prick?|Go home and cry, asshole!`,
    idle: `This place is a shithole.|My ass hurts from sitting.|I'd kill for a fucking beer.|Who farted?|Boots are full of shit. Actual shit, I think.|What a crap day.|I haven't slept for shit.|If I smell any worse, the dead will take me for one of them.|Damn mosquitoes.|I need to take a piss.|God, I'm so fucking bored.`,
    scared: `We're all fucked, you know that?|I hate this shit. I really do.|What the fuck was that?`,
    regroupre: `Here. Pissed off, but here.|Still alive, dammit.`,
    preload: `He's empty, get the bastard!|He's loading, fuck him up!`,
    prun: `Look at that coward run! Ha!|Come back here, you bastard!`,
    lampout: `Shit, who killed the light?|Great. Now I can't see a damn thing.`,
    heckle: `Shut the fuck up!|Blah, blah, blah. Asshole.|Go fuck yourself!|Kiss my ass!`,
    greetre: `Hi. Now fuck off.|Hello, dead man.`,
    begre: `Ha! Fuck no.|Please yourself, asshole.`,
    insultre: `The fuck did you say?!|Say that to my face, asshole!|Right back at you, dickhead!|You kiss your mother with that mouth?`,
    askre: `None of your damn business!|How the fuck should I know?`,
    laughre: `The hell is so funny?|Laugh while you've still got teeth, asshole!`,
    callre: `Yeah, yeah, get off my ass.|What the hell do you want now?`,
    lootre: `Hands off, that's mine, asshole.|Greedy bastard.`,
    eat: `Tastes like shit. I'll take two.|What the hell is even in this?`,
    rain: `Fucking rain.|I'm wet to my damn ass.`,
    dark: `I can't see shit.|Which of you bastards has the torch?`,
    hatre: `Fuck off, it's a good hat.`,
    gunre: `Touch it and I'll break your fingers.`,
  };
  // longer ones: they stay together, turn to each other and talk it through. 1: 2: 3: who says it, where it isn't simply in turns
  const talks = `Can I ask you something?>No.>It's about your sister.>Definitely no.>She still owe me forty bucks?>...She's dead, man.>Shit. Sorry.>She's not dead. She just doesn't want to pay you.>You asshole.
Who ate my beans?>What beans?>The can with my name on it.>It said "beans" on it.>Under that. In pencil. "Mine. Fuck off."
You ever think about before?>All the time.>What did you do?>Sold insurance.>Against what?>Not this. I checked.>Shit.
How many rounds have you got?>Enough.>That's not a number.>It's more than you.>So none, then.>...Can I have some?
I had the dream again.>The one with the beach?>Yeah. And the dead were there, but they were just... sunbathing.>That's fucked up.>It was kind of nice, actually.
Listen. If I turn, you shoot me. Right?>Sure.>You could think about it for a second.>I did. Last week.>What did I do last week?>You sang.
1:We should go north.>2:What's north?>1:Not here.>3:I vote not here.>2:It's just as shit up there.>1:Yeah, but it's new shit.>3:He's got a point.
1:Who's on watch tonight?>2:Not me, I had it yesterday.>3:You slept through it yesterday.>2:With one eye open!>3:You were snoring, man.>1:Fine, I'll do it. Useless bastards.
Your boots are untied.>I'm not falling for that.>No, really.>Last time I looked down you took my cigarettes.>And they were awful. Tie your damn boots.
What's the first thing you'll eat when this is over?>Steak.>Medium?>Bloody.>You see blood every day.>Not on a plate. With fries.>Oh God. Fries.
My knee's killing me.>Something will.>You're a real comfort, you know that?>I try.>Try less.
Do the dead shit?>What?>I mean, they eat. Where does it go?>I hate that you made me think about that.>I've been thinking about it since Thursday.
You're pointing that thing at me again.>Safety's on.>That gun doesn't have a safety.>Huh.>Put it the fuck down, please.
I miss my dog.>What was he called?>Kevin.>Who calls a dog Kevin?>My ex. That was her new boyfriend's name.>...That's cold.>He was a good dog. The other one wasn't.
How much do you think they pay us?>Who?>The boss.>We have a boss?>Then who the hell have I been listening to?>Me. I just talk loud.
You snore, you know.>I do not.>Last night three of them came to the fence to listen.>So I have fans.>Dead ones.>Still counts.
Give me one good reason to get up tomorrow.>Breakfast.>There is no breakfast.>Spite, then.>Yeah. Okay. Spite works.
I think I'm getting used to it.>To what?>The smell.>That's you, man. That's not them.>...How long?>Since about March.
1:Truth or dare?>2:We're standing guard, you idiot.>1:Truth, then.>2:Fine. I lost the map.>3:You WHAT?>2:See, this is why I don't play.
1:Cards tonight?>2:You cheat.>1:I'm just better.>3:You had five aces.>1:It was a good hand!>3:From a deck of four, asshole.
You were married, right?>Twice.>What happened?>The first one left. The second one bit me.>Shit. Zombie?>No. Hungry.
Ever been to the sea?>Once. Got sunburnt and robbed.>Sounds terrible.>Best week of my life.
Is it infected?>Let me see. Oh. Oh, fuck.>What? What?!>Nothing. It's a mosquito bite, you big baby.>I hate you so much.
What's in the bag?>Nothing.>It's moving.>It's a chicken.>You've had a chicken this whole time?!>Her name's Brenda and nobody's eating her.
I counted them last night.>The dead?>Stopped at two hundred.>That many?>No, I fell asleep. It's like sheep. Works great.
Would you rather fight one big zombie or ten small ones?>How small?>Knee high.>...Do they bite?>Of course they fucking bite.>Big one, then. I need my ankles.
You think anyone's coming for us?>Like who?>The army.>You're wearing the army's trousers.>Yeah, he didn't need them any more.>So there you go.
Hey. Thanks for yesterday.>What did I do?>You came back for me.>I came back for my lighter.>...Still.>Yeah. Still.
Say something nice.>Your aim's shit but your heart's in the right place.>That's half nice.>It's the half you're getting.
I found a radio.>Does it work?>One station.>What's on?>Some guy crying.>...Leave it on a bit.
You hear about the guys at the warehouse?>What about them?>Opened the big gate to see what was knocking.>Idiots.>They'd run out of beer. You'd have done the same.>Fuck. I would have.
Rate this place, one to ten.>Two.>That high?>There's a roof.>There's half a damn roof.>That's why it's not a three.
Your turn to cook.>I cooked yesterday.>You opened a can.>And I warmed it. With my own hands.>That explains the hair.
Did you wash?>It rained.>That doesn't count.>I had soap in my pocket.>...That's actually kind of smart.
Stop humming.>I'm not humming.>Someone's humming.>...Oh, I really don't like that.>Me neither. Walk closer.`;
  // ---------------------------------------------------------------- magyarul: some squads speak Hungarian among themselves. {dir}: északra, keletre ...
  const hu = {
    contact: `Ott van, {dir}!|Megvan, {dir}!|Basszus, valaki van ott! {dir}!|Hé, ez él! {dir}!|Ellenség, {dir}!|Látom! {dir}!|Na, megjött a vendég.|Ott a rohadék! {dir}!|Mi a fasz, ki ez?!|Fegyveres, {dir}!|Ez nem a mienk!|Mozgás, {dir}!|Ez nem zombi, bazmeg! Ez lő!|Ott, ott, ott! {dir}!|Fegyvert elő, {dir}!|Rossz utcába jöttél, haver!|Kurva élet, társaságunk van!|Kapjátok el, {dir}!`,
    ack: `Látom.|Megvan a kis geci.|Rajta vagyok.|Vettem.|Megyek veled.|Mögötted vagyok.|Jól van, jól van, látom.|Na végre.|Az enyém.|Csak szólj, mikor.|Ne veszítsd szem elől!|Lövöm, ha kidugja a fejét.`,
    lost: `Hova a picsába tűnt?|Elvesztettem.|Az előbb még itt volt!|Látja valaki?|Eltűnt a rohadék.|Na, ezt jól megcsináltuk.|{dir} láttam utoljára.|Elbújt valahova.|Bazmeg, hova lett?|Pislogtam egyet, és sehol.|Csend van. Nem tetszik.`,
    lostre: `Akkor keresd meg!|Nézd meg a sarkokat.|Egy dolgod volt, bazmeg.|Nem mehetett messzire.|Szóródjatok szét.|Nyisd ki a szemed!|Lassan. Hallgatózz.|Figyeld az ajtókat.|Tőlem se látszik.|Én nem megyek be elsőnek.`,
    search: `Gyere elő, nem bántunk. Nagyon.|Itt tiszta.|Itt sincs senki.|Hol vagy, te szemét...|Valaki járt itt nemrég.|Kurva nagy a csend.|Bújj elő, unatkozom.|Nézzük meg még egyszer.|Figyeld a hátam.|Én is ide bújnék.|Na, merre vagy, kisöreg?|Büdös van itt, mint a fene.`,
    flank: `Megkerülöm!|Én oldalról megyek!|Kösd le addig!|{dir} kerülök!|Fedezz, megyek!|Mögé kerülök a szarházinak!|Ne engem lőj, megyek át!|Tartsd ott, mindjárt a hátában vagyok!|Hosszabb út, de megéri.`,
    cover: `Menj, fedezlek!|Futás, futás!|Told a segged!|Lövöm, menj már!|Tiszta, mehetsz!|Lent tartom!|Gyorsan, fogy a lőszer!|Háromra. Három!`,
    rush: `Rohanjuk le!|Most! Gyerünk!|Kapd el a rohadékot!|Leszarom, bemegyek!|Gyere ide, te gyökér!|Elég volt ebből!|Üsd, vágd, nem apád!|Nyomjuk, nyomjuk!|Most szopsz, haver!|Berúgom, menjünk!`,
    watch: `Én figyelem a hátsó ajtót.|Itt ugyan ki nem jön.|Fogom ezt az oldalt.|Ha erre fut, megvan.|Nekem jó itt.|Küldd csak felém.`,
    base: `Itt maradok.|Jó fedezék, itt jó lesz.|Innen lövöm.|Jöjjön ő ide.|Van időnk.|Senki ne hősködjön.|Megvagyok.`,
    pour: `Lőjétek szarrá!|Mindenki, tűz!|Ne hagyd abba!|Add neki, add neki!|Szét kell lőni azt a sarkot!|Olcsó a golyó, nyomjad!|Hadd szóljon, bazmeg!`,
    pinned: `Nem tudok mozdulni!|Kurva életbe, rám lő!|Lőjön már vissza valaki!|Fel se tudok nézni!|Bazmeg, bazmeg, bazmeg!|Itt ragadtam!|Valaki szedje le rólam!|Ez a fejem mellett ment el!`,
    pinnedre: `Maradj lent!|Megyek már, várj!|Húzd be a fejed, te marha!|Mindjárt leszedem!|Tarts ki!`,
    reload: `Tárazok!|Üres! Fedezz!|Tárcsere!|Picsába, kifogyott!|Menj már bele, te szar!|Egy pillanat, töltök!|Töltök, töltök!`,
    reloadre: `Fedezlek.|Siess már, bazmeg!|Megvan, töltsd nyugodtan.|Ma még meglesz?|Addig tartom.`,
    lowammo: `Fogy a tár.|Ez az utolsó tár.|Alig van már lőszerem.|Kurva kevés maradt.`,
    lowre: `Nekem is.|Majd leszeded valakiről.|Akkor célozz is, ne csak lőj.|Kapd el!`,
    dry: `Kifogytam! Teljesen!|Nincs több lőszer!|Na, most aztán basztuk.|Üres minden, bazmeg!`,
    blade: `Akkor késsel.|Közelről is jó lesz.|Na gyere, régimódian.|Megváglak, te szemét!`,
    nade: `Gránát!|Ezt kapd el, köcsög!|Ajándék, seggfej!|Vigyázz, repül!|Tessék, egyél!`,
    nadere: `Szép dobás!|Hasra!|Bazmeg, szólj előbb!|Ne mellém, te állat!`,
    smoke: `Füst megy!|Füstöt neki!|Amit nem lát, azt nem lövi.`,
    flash: `Villanó! Csukd be a szemed!|Ne nézz oda!`,
    burnout: `Égesd ki!|Meggyújtottam, dobom!|Süljön meg a rohadék!`,
    spore: `Spóra megy, ne szívd be!|Gombát neki!`,
    incoming: `Gránát! Futás!|Bazmeg, tűnés onnan!|Mindjárt robban!|Kurva anyád, gránát!|El innen, el innen!`,
    hit: `Eltaláltak!|Aú, bazmeg!|A kurva anyját, ez fáj!|A karom! Te rohadék!|Megsebesültem!|Áh! Belém lőtt!|Hogy rohadnál meg!|Baszki, vérzek!`,
    hitre: `Tudsz mozogni?|Ne nyafogj, túléled.|Mennyire gáz?|Menj fedezékbe!|Katonadolog.|Szorítsd le!`,
    badly: `Baj van... nagy baj...|Ez kurva sok vér...|Nem bírom... sokáig...|Segítsen már valaki...|Bassza meg... nem érzem a lábam...`,
    heal: `Bekötöm, egy perc!|Vérzek, mint a disznó.|Tartsd már magad, te hülye kar.|Aú, ez csíp!|Adjatok egy kurva percet!|Kötözök, fedezzetek!`,
    healre: `Nyugi, tartjuk.|Siess azért.|Ne a csizmámra vérezz.|Segítsek?`,
    rescue: `Megyek érted, tarts ki!|Kelj fel, te lusta dög!|Meg ne dögölj itt nekem!|Foglak, foglak!`,
    thanks: `Élek. Azt a kurva.|Jövök neked eggyel.|Mi történt?|Köszi, testvér.`,
    mandown: `{name} elesett!|Megölték! Bazmeg, megölték!|Ne! {name}!|A rohadék megölte!|Emberünk van a földön!`,
    anger: `Ezért megdöglesz!|Kinyírom! Kinyírom!|Te utolsó szemétláda!|Kitekerem a nyakát!|Kurva anyádat!|Nincs kegyelem, bazmeg!`,
    last: `Akkor most ketten maradtunk.|Mindenki meghalt. Bassza meg...|Na gyere, te mocsok!|Csak én maradtam?`,
    kill: `Megvan!|Kifeküdt a rohadék!|Na, ennyi volt.|Ezt benyelte!|Egyél földet, köcsög!`,
    killre: `Szép volt!|Na végre, bazmeg.|Én is eltaláltam!|Ideje volt már.`,
    down: `Fekszik, fejezd be!|Még él!|Nézd, hogy kúszik.`,
    zed: `Tiki! {dir}!|Zombi, vigyázz!|Hogy ez milyen büdös, bazmeg!|Egy hulla, {dir}!|Tűnj innen, te rohadt fa!|Még egy ilyen dög.|Fejbe, fejbe lődd!|A picsába, ez gyors!`,
    horde: `Ez kurva sok!|Rohadt sokan vannak!|Azt a büdös picsa, nézd mennyi!|Az egész falu jön!|Na, most basztuk!`,
    grabbed: `Elkapott! Szedd le!|Vedd le rólam, vedd le!|Harap! Bazmeg, harap!|Engedj el, te dög!`,
    grabre: `Ne mozogj, leszedem!|Tartsd el magadtól!|Rúgd meg!`,
    run: `Vissza, vissza!|Futás, bazmeg!|Húzzunk innen!|Ennyi volt, én lelépek!|Itt nem maradhatunk!`,
    back: `Jól van, megvagyok. Vissza.|Na, hol tartottunk?|Kifújtam magam.`,
    burning: `Égek! Égek!|Oltsatok el, bazmeg!|Forró, forró, forró!`,
    blind: `Nem látok!|A szemem, a kurva életbe!|Minden fehér!`,
    spored: `Valami nő rajtam!|Viszket mindenem, bazmeg.`,
    sniper: `Mesterlövész! Hasra!|Messziről lő a köcsög!|Ne menjetek ki a nyíltra!`,
    fort: `Be a házba, gyorsan!|Itt kitartunk.|Mindenki befelé!`,
    board: `Add a szögeket.|Bedeszkázom.|Ez majd megfogja. Talán.`,
    shut: `Csukd be az ajtót!|Zárva.|Csukd már be, bazmeg!`,
    breach: `Berúgom!|Megyünk befelé!|Kopp, kopp, seggfej!`,
    trap: `Vigyázz, csapda!|Ide ne lépj!|Valaki itt hagyott egy meglepit.`,
    voice: `Hallod? Valaki beszél.|Hangok, {dir}.|Valaki nem tudja befogni a száját.`,
    noise: `Mi a franc volt ez?|Lövések, {dir}.|Hallottátok?`,
    noisere: `Hallottam.|Patkány, biztos.|Nézd meg te.|Ne is mondd.`,
    dark: `Egy szart se látok.|Kinél van lámpa?|Sötét van, mint a seggemben.`,
    rain: `Rohadt eső.|Tiszta víz vagyok.|Tele a csizmám vízzel.`,
    loot: `Na, mi van itt?|Ez jól jön még.|Neki már úgysem kell.|Ez most az enyém.`,
    lootre: `Van valami jó?|A fele az enyém!|Mohó dög.|Oszd meg, ne legyél bunkó.`,
    eat: `Már megint hideg bab.|Egy gulyásért ölni tudnék.|Mi a franc van ebben?`,
    ffire: `Hé, ez én vagyok!|Normális vagy?!|Engem lősz, te barom!`,
    ffirere: `Bocs! Bocs!|Minek állsz elém?|Hoppá.`,
    taunt: `Gyere elő, te gyáva szar!|Szétrúgom a segged!|Nagyanyám jobban lő!|Ennyit tudsz, köcsög?|Hé, seggfej! Itt vagyok!|Sírjál csak, senki se hallja!|Na mi van, beszartál?|Ma jól megszívtad, barátom!|Gyere, kapsz egy pofont is!`,
    idle: `Ez egy porfészek.|Fáj a lábam.|Egy hideg sörért ölni tudnék.|Unatkozom, bazmeg.|Mikor eszünk?|Három napja nem aludtam.|Hiányzik a kávé.|Hugyoznom kell.|Ki fingott?|Szar egy nap ez is.|Anyám mondta, hogy tanuljak.|Rohadt szúnyogok.|Otthon most szüret lenne.|Még egy konzerv, és hányok.|Valaki elvette a zoknimat.|Büdösebb vagyok, mint a hullák.`,
    scared: `Itt fogunk megdögleni.|Én haza akarok menni.|Az a dög most rám nézett?|Utálom ezt a szart.`,
    regroup: `Hozzám!|Mindenki megvan?|Gyertek ide, számoljunk.`,
    regroupre: `Itt vagyok.|Megvagyok.|Élek, sajnos.|Itt. Bár ne lennék.`,
    preload: `Tölt! Most!|Üres a tára, gyerünk!`,
    pheal: `Kötözi magát! Kapd el!|Ne hagyd, hogy bekösse!`,
    prun: `Fut a gyáva!|Utána!|Gyere vissza, te szarházi!`,
    pmelee: `Kés van nála!|Ne engedd közel!`,
    phat: `Azon egy {hat} van?|Szép az a {hat}! Rajtam jobban állna!|Lődd azt, akin a {hat} van!`,
    lampout: `Ki lőtte ki a lámpát?|Remek, most egy szart se látok.`,
    heckle: `Fogd be a pofád!|Kit érdekel, bazmeg?|Dumálj csak, úgyis megdöglesz!|Menj a picsába!`,
    overheard: `Hallod? Beszél valaki.|Csss. Figyelj.|Hangok, {dir}.`,
    greetre: `Szia. És viszlát.|Szevasz, halott ember.|Csá! Dobd el a fegyvert!`,
    begre: `Bocs, haver. Nehéz idők.|Ne könyörögj, kínos.|Hát persze, hogy nem.`,
    insultre: `Mit mondtál, te gyökér?!|Anyád!|Na gyere ide, mondd a szemembe!|Te meg a hülye fejed!`,
    askre: `Mi közöd hozzá?|Honnan a faszból tudjam?|Majd elmondom a sírodnál.`,
    laughre: `Min röhögsz, seggfej?|Nevess, amíg van fogad!`,
    call: `{name}, figyeld az ajtót.|{name}, van még lőszered?|{name}, ne kószálj el.|{name}, ébren vagy?`,
    callre: `Jól van már.|Miért mindig én?|Mondjad.|Szállj le rólam.|Megvagyok, kösz.`,
    hatme: `Jó ez a sapka. Honnan van?|Azzal a cuccal a fejeden messziről látszol.`,
    hatre: `Találtam. Volt még benne fej.|Irigy vagy?|Kopj le, meleg.`,
    gunme: `Még mindig azt a {gun} fegyvert hordod?|Na, bírja még a {gun}?`,
    gunre: `Lő. Nekem ennyi elég.|El a kezekkel.|Jobban bírja, mint te.`,
  };
  const huTalks = `Kérdezhetek valamit?>Ne.>A húgodról van szó.>Akkor végképp ne.>Tartozik nekem negyven euróval.>...Meghalt, bazmeg.>Úristen. Bocs.>Nem halt meg. Csak nem akar fizetni.>Te rohadék.
Ki ette meg a babomat?>Milyen babot?>Amin rajta volt a nevem.>Azon az volt, hogy "bab".>Alatta. Ceruzával. "Enyém, kopj le."
Te mit csináltál régen?>Biztosítást árultam.>Mi ellen?>Ez ellen nem. Megnéztem.>Baszki.
Hány golyód van?>Elég.>Az nem szám.>Több, mint neked.>Szóval egy se.>...Adsz pár darabot?
Mit eszel először, ha vége?>Anyám töltött káposztáját.>Tejföllel?>Nem, puszta kézzel. Persze, hogy tejföllel!>Hagyd abba, mert sírok.
Hiányzik a kutyám.>Hogy hívták?>Béla.>Ki hív egy kutyát Bélának?>Az exem. Így hívták az új pasiját.>...Ez kemény.>A kutya rendes volt. A másik nem.
Ha átváltozom, lelősz, ugye?>Persze.>Gondolkozhatnál rajta egy kicsit.>Múlt héten már végiggondoltam.>Mit csináltam múlt héten?>Énekeltél.
1:Menjünk északra.>2:Mi van ott?>1:Nem ez.>3:Nekem elég.>2:Ott is ugyanilyen szar minden.>1:De az legalább új szar.>3:Ebben van valami.
1:Ki őrködik ma?>2:Én tegnap voltam.>3:Tegnap végigaludtad.>2:Fél szemmel figyeltem!>3:Horkoltál, bazmeg.>1:Jó, majd én. Semmirekellők.
1:Kártyázunk este?>2:Csalsz.>1:Csak jobb vagyok.>3:Öt ászod volt.>1:Jó lapom volt!>3:Négy van a pakliban, te hülye.
Ki van kötve a cipőd.>Ezt nem veszem be.>De tényleg.>Múltkor lenéztem, és eltűnt a cigim.>Szar is volt. Kösd már be.
Büdös van.>Az én vagyok.>Tudom. Udvarias akartam lenni.>Először sikerült volna.
Fáj a térdem.>Majd elmúlik. Vagy te.>Kurva jó vigasztaló vagy.>Köszönöm, igyekszem.
Szerinted a hullák szarnak?>Mi van?>Hát esznek. Hova lesz?>Utállak, hogy ezen kell gondolkodnom.>Én csütörtök óta ezen gondolkodom.
Már megint rám célzol.>Be van biztosítva.>Ezen nincs biztosító.>Ja.>Tedd már le, a kurva életbe.
Te horkolsz, tudod?>Nem horkolok.>Tegnap hárman jöttek a kerítéshez hallgatni.>Akkor vannak rajongóim.>Halottak.>Az is számít.
Voltál már a Balatonon?>Egyszer. Leégtem, és elvitték a biciklimet.>Szar lehetett.>Életem legjobb hete volt.
Szerinted jön értünk valaki?>Ki?>A katonaság.>Rajtad van a nadrágjuk.>Hát, neki már nem kellett.>Na látod.
Köszi a tegnapit.>Mit csináltam?>Visszajöttél értem.>Az öngyújtómért jöttem vissza.>...Akkor is.>Ja. Akkor is.
Mi van a zsákban?>Semmi.>Mozog.>Egy tyúk.>Végig volt egy tyúkod?!>Marikának hívják, és senki nem eszi meg.
Ne dúdolj.>Nem dúdolok.>Valaki dúdol.>...Ez nekem kurvára nem tetszik.>Nekem se. Gyere közelebb.
Te jössz a főzéssel.>Tegnap én főztem.>Kinyitottál egy konzervet.>Meg is melegítettem. A saját kezemmel.>Ezért volt benne szőr.
Nős voltál, nem?>Kétszer.>Mi lett velük?>Az első elhagyott. A második megharapott.>Azta. Zombi?>Nem. Éhes volt.
Egytől tízig, milyen ez a hely?>Kettes.>Olyan jó?>Van teteje.>Fél teteje van, bazmeg.>Ezért nem hármas.
Elfertőződött?>Mutasd. Úristen. A picsába.>Mi az? Mi az?!>Semmi. Szúnyogcsípés, te nagy baba.>Annyira utállak.
Egy nagy zombi vagy tíz kicsi?>Mekkora kicsi?>Térdig ér.>...Harap?>Hát persze, hogy harap, bazmeg.>Akkor a nagy. Kell a bokám.
Mi volt a jeled matekból?>Hármas. Miért?>Oszd el négyfelé a két konzervet.>Fél-fél.>Hármas? Te zseni vagy.
Tudsz egy viccet?>Két zombi megy az utcán.>És?>Ennyi. Rohadtul félelmetes volt.>Ez nem vicc.>Nem is nevettem.
Hiányzik a foci.>A miénk?>Dehogy. A rendes.>Mi legalább nem kaptunk ki már két éve.>Mert nincs kitől, bazmeg.
1:Felelsz vagy mersz?>2:Őrségben vagyunk, te hülye.>1:Akkor felelsz.>2:Jó. Elhagytam a térképet.>3:MIT csináltál?>2:Na látod, ezért nem játszom.
Holnap mosakszom.>Ezt mondtad múlt héten is.>Akkor is holnap volt.>...Ezzel nem tudok vitatkozni.
Mondj valami szépet.>Szarul lősz, de jó ember vagy.>Ez csak félig szép.>A másik felét majd a temetéseden.`;
  const cut = O => Object.fromEntries(Object.entries(O).map(([k, v]) => [k, v.split('|')]));
  const both = cut(foe), loud = cut(rough); for (const k in loud) both[k] = (both[k] || []).concat(loud[k]);
  /** an exchange: [[who (0, 1, 2), what], ...] */
  const chats = L => L.filter(Boolean).map(q => q.split('>').map((t, i) => { const m = /^([123]):(.*)$/.exec(t); return m ? [m[1] - 1, m[2]] : [i % 2, t]; }));
  global.LINES = {NAMES: 'Miko|Vito|Lenny|Oskar|Dima|Petra|Jo|Tamas|Rudi|Bela|Kolo|Sasha|Nina|Igor|Marta|Yuri|Zoli|Greta|Hank|Olga|Pavel|Rosa|Stan|Tibor|Ursa|Vera|Walt|Xenia|Yana|Zeno|Andor|Bruno|Clara|Dora|Emil|Fritz|Gabor|Hugo|Ilka|Janko|Karl|Lena|Milo|Nora|Otto|Piet|Radu|Selma|Toma|Ulla|Viktor|Wanda|Anton|Bert|Csaba|Dina|Edda|Felix|Gina|Henk|Ivan|Joska|Kati|Laci|Magda|Nico'.split('|'), foe: both, me: cut(me), chat: chats(chat.split('|')).concat(chats(talks.split('\n'))), hu: {foe: cut(hu), chat: chats(huTalks.split('\n')), DIRS: ['keletre', 'délkeletre', 'délre', 'délnyugatra', 'nyugatra', 'északnyugatra', 'északra', 'északkeletre']}};
})(typeof window !== 'undefined' ? window : globalThis);
