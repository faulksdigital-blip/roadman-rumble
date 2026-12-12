// ============================================================================
// 00 CORE: helpers + all game data (gangs, heroes, defences, banter)
// ============================================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const hyp = Math.hypot;
const angDiff = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const angLerp = (a, b, t) => a + angDiff(a, b) * t;
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const quid = (n) => '£' + Math.floor(n);

const FONT_D = '"League Gothic", "Arial Narrow", Impact, sans-serif';
const FONT_S = '"Alfa Slab One", Rockwell, Georgia, serif';
const FONT_M = '"Permanent Marker", "Comic Sans MS", cursive';
const FONT_B = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

// ---------------------------------------------------------------- gangs
const GANGS = {
  mandem: {
    id: 'mandem', name: 'SE69 Mandem', code: 'SE69', manor: 'Sarf Side',
    color: 0xb9f227, css: '#b9f227', ink: '#11140a',
    blurb: 'Tracksuits. Balaclavas in July. A group chat with 400 unread voice notes.',
    hq: 'Sarf Side Fried Chicken', hqShort: 'chicken shop', hqSub: 'FINGER-CLICKIN’ GOOD', hqThrow: 'a family bucket',
    minion: 'yout', big: 'Big Man', heroes: ['mealdeal', 'pullup'],
  },
  firm: {
    id: 'firm', name: 'The E4 0I Firm', code: 'E4 0I', manor: 'Proper East End',
    color: 0xf0b429, css: '#f0b429', ink: '#1a1203',
    blurb: 'Sheepskin coats, cash only, lovely to their mums. Everything fell off the back of a lorry.',
    hq: 'The Queen’s Legs', hqShort: 'boozer', hqSub: 'OPEN ALL HOURS', hqThrow: 'a pint glass',
    minion: 'geezer', big: 'Bouncer', heroes: ['arry', 'doris'],
  },
  crap: {
    id: 'crap', name: 'CR4P Crew', code: 'CR4P', manor: 'Zone 5 and proud',
    color: 0xff4d9d, css: '#ff4d9d', ink: '#22030f',
    blurb: 'Barred from the bowling alley, the retail park and one (1) christening.',
    hq: 'Booze ’n’ Vapes', hqShort: 'offy', hqSub: '’N’ PHONE UNLOCKING', hqThrow: 'a warm tinnie',
    minion: 'hoodie', big: 'Shirtless Gaz', heroes: ['dazza', 'shazza'],
  },
};

const ZONE_NAMES = ['Mould Mansions', 'Bellend Junction', 'Pissy Stairwell Point'];

// ---------------------------------------------------------------- heroes
// weapon.kind drives the projectile; q / e / ult behaviour lives in ABIL (05_abilities.js)
const HEROES = {
  mealdeal: {
    id: 'mealdeal', name: 'Lil Meal Deal', gang: 'mandem', role: 'Sprayer',
    tagline: 'Sandwich, snack, drink and violence. £3.50.',
    hp: 560, speed: 7.6, aiRange: 20,
    weapon: { name: 'Wing Flinger', desc: 'Full-auto hot wings. Bone in.', kind: 'wing', dmg: 13, rate: 9, mag: 32, reload: 1.5, speed: 85, spread: 0.024, range: 48 },
    q: { name: 'Wheelie', cd: 9, desc: 'Hop on a hacked hire bike and plough through the opps.' },
    e: { name: 'Bally Up', cd: 16, desc: 'Balaclava on. Faster, hits harder, invisible to CCTV and common sense.' },
    ult: { name: 'Diss Track', desc: 'Drops a speaker playing his diss track. Hurts everyone who hears it. 14 views.' },
    lines: {
      spawn: ['Wagwan.', 'Man’s on road.', 'Say nothing.'],
      kill: ['Pack it up, bruv.', 'Get merked, you melt.', 'Tell your mum I said safe.', 'That’s peak for you.', 'Violated.'],
      death: ['Allow it, man…', 'My nan’s gonna kill me.', 'That’s long…'],
      taunt: ['I’ve got 14 followers, you know.', 'Bossman knows my order.', 'You’re moving mad, fam.', 'Bare opps. Zero aura.'],
      ult: ['LINK IN BIO!', 'Run the track!'],
    },
  },
  pullup: {
    id: 'pullup', name: 'MC Pull-Up', gang: 'mandem', role: 'Hype man',
    tagline: 'Live and direct on 107.9 Illegal FM.',
    hp: 520, speed: 7.3, aiRange: 22,
    weapon: { name: 'Demo CDs', desc: 'Flings mixtapes nobody asked for. Sharp edges.', kind: 'cd', dmg: 31, rate: 4, mag: 12, reload: 1.4, speed: 62, spread: 0.012, range: 46 },
    q: { name: 'Pull Up!', cd: 13, desc: 'REWIND. Snaps back to where he was 3 seconds ago, health and all.' },
    e: { name: 'Free Mixtape', cd: 11, desc: 'Dumps a pile of CDs on the floor. Opps slip about and regret everything.' },
    ult: { name: 'Airhorn', desc: 'BWAAAP BWAAAP BWAAAP. Three blasts that flatten everything in front of him.' },
    lines: {
      spawn: ['Hold tight the mandem!', 'Inside the place!'],
      kill: ['PULL UP! Run that back!', 'Wheel it! WHEEL IT!', 'Brap. Brap. Brap.', 'Shout out your next of kin.'],
      death: ['Dead air… dead air…', 'Selecta… I’m down…'],
      taunt: ['Shout out the taxman. Don’t find me.', 'Big up everyone locked in.', 'This one’s a dubplate, you know.'],
      ult: ['BWAAAAAP!', 'OI OI OI!'],
    },
  },
  arry: {
    id: 'arry', name: '’Arry the ’Ammer', gang: 'firm', role: 'Bruiser',
    tagline: 'Knew the twins. Says he did, anyway.',
    hp: 820, speed: 6.7, aiRange: 11,
    weapon: { name: 'Eel Blunderbuss', desc: 'Jellied eels at close range. Absolutely grim.', kind: 'eel', dmg: 11, pellets: 8, rate: 1.25, mag: 4, reload: 1.7, speed: 70, spread: 0.085, range: 24 },
    q: { name: 'Leave It Aht!', cd: 10, desc: 'Bellows so hard nearby opps fly backwards and forget what they were doing.' },
    e: { name: 'Sheepskin', cd: 14, desc: 'Turns his collar up. Takes sod all damage for 4 seconds and patches himself up.' },
    ult: { name: 'Dodgy Motor', desc: 'A three-wheeler van with no MOT ploughs through the street, then explodes.' },
    lines: {
      spawn: ['Awight?', 'Right. Who wants some?'],
      kill: ['You muggy little melt.', 'Have a word with yourself.', 'Shut it, you slaaag.', 'Diamond.', 'That’s yer lot, sunshine.'],
      death: ['I’m brown bread…', 'Tell me mum I was a good boy.'],
      taunt: ['Leave it aht!', 'It’s a diamond geezer’s game, this.', 'Cash only. No receipts.', 'You’re ’avin’ a giraffe.'],
      ult: ['Mind the motor!', 'She’s a good runner!'],
    },
  },
  doris: {
    id: 'doris', name: 'Nanna Doris', gang: 'firm', role: 'Slipper sniper',
    tagline: 'Runs the firm. Buried three husbands.',
    hp: 460, speed: 6.9, aiRange: 30, scooter: true,
    weapon: { name: 'The Slipper', desc: 'One slipper, thrown with sixty years of practice.', kind: 'slipper', dmg: 78, rate: 1.3, mag: 5, reload: 1.6, speed: 105, spread: 0.002, range: 70 },
    q: { name: 'Nice Cuppa', cd: 12, desc: 'Puts the urn on. Heals her and anyone on her side stood nearby.' },
    e: { name: 'Bingo Night', cd: 9, desc: 'Lobs three bouncing bingo balls that go off like grenades. Two fat ladies!' },
    ult: { name: 'Sunday Roast', desc: 'Carpet-bombs an area with roast potatoes. You WILL have seconds.' },
    lines: {
      spawn: ['Hello, dear.', 'Mind me scooter.'],
      kill: ['Should’ve worn a vest, dear.', 'That’s for tracking mud in.', 'Sit down before you fall down.', 'I’ve buried three husbands, love.'],
      death: ['Ooh, me hip!', 'Put the kettle on. I’ll be back.'],
      taunt: ['In my day we had proper villains.', 'You look peaky. Have you eaten?', 'Language, Timothy.', 'I know your mother.'],
      ult: ['Dinner’s ready!', 'Eat it while it’s hot!'],
    },
  },
  dazza: {
    id: 'dazza', name: 'Dazza', gang: 'crap', role: 'Demolition',
    tagline: 'Swears down he never touched it.',
    hp: 620, speed: 7.1, aiRange: 24,
    weapon: { name: 'Roman Candle', desc: 'Fireworks from a drainpipe. Instructions were in Chinese.', kind: 'rocket', dmg: 40, aoe: 3.4, aoeDmg: 30, rate: 1.9, mag: 6, reload: 1.8, speed: 44, spread: 0.02, range: 60 },
    q: { name: 'Release the Staffy', cd: 14, desc: 'Sends in Tyson. He’s just being friendly. He is not being friendly.' },
    e: { name: 'Tinnie', cd: 13, desc: 'Necks a can of Crown Brew 9%. Heals up, shoots faster, sees double.' },
    ult: { name: 'Bonfire Night', desc: 'Every firework he owns, all at once, on one unlucky bit of pavement.' },
    lines: {
      spawn: ['Oi oi!', 'Come on then!'],
      kill: ['Sit DAHN!', 'Get in the bin, you donut.', 'COME ON THEN!', 'Have that, you plum.'],
      death: ['Hold me tinnie…', 'Tyson… avenge me…'],
      taunt: ['He don’t bite. Much.', 'Swear down, I never touched it.', 'I’m not even banned from there anymore.'],
      ult: ['REMEMBER, REMEMBER!', 'Stand well back! Or don’t!'],
    },
  },
  shazza: {
    id: 'shazza', name: 'Shazza', gang: 'crap', role: 'Skirmisher',
    tagline: 'Hoops the size of dinner plates. Opinions to match.',
    hp: 540, speed: 7.9, aiRange: 17,
    weapon: { name: 'Hoop Earrings', desc: 'Throws a gold hoop that comes back. Hits on the way out and the way home.', kind: 'hoop', dmg: 36, rate: 1.7, mag: 0, reload: 0, speed: 38, spread: 0.0, range: 27 },
    q: { name: 'Pram Ram', cd: 9, desc: 'Charges with a pram full of tinnies. There has never been a baby in it.' },
    e: { name: 'Vape Cloud', cd: 13, desc: 'A Blue Razz fog bank. Opps inside are slowed, choking and can’t see a thing.' },
    ult: { name: 'OI! What You Looking At?!', desc: 'A screech that stuns and batters every opp within earshot.' },
    lines: {
      spawn: ['Alright, babes?', 'Hold me drink.'],
      kill: ['Jog on, you mug.', 'What you gonna do, cry?', 'Do I look bothered, babe?', 'Not the hoops. NEVER the hoops.'],
      death: ['This is well out of order!', 'Me lashes!'],
      taunt: ['I’ll get me mum on you.', 'It’s Blue Razz, actually.', 'You’re not even fit.', 'Who’s she? WHO’S SHE?'],
      ult: ['OI!!!', 'WHAT YOU LOOKING AT?!'],
    },
  },
};

// ---------------------------------------------------------------- defences
const TOWERS = [
  { id: 'nan', name: 'Nan on a Deckchair', cost: 120, hp: 380, range: 24, rate: 1.05, dmg: 34,
    desc: 'Long-range slipper. Never misses. Never forgets.' },
  { id: 'fryer', name: 'Chip Fryer', cost: 160, hp: 540, range: 9.5, rate: 5, dmg: 10,
    desc: 'Hoses boiling oil at anything close. Health & Safety have been informed.' },
  { id: 'sound', name: 'Sound System', cost: 140, hp: 430, range: 13, rate: 1.25, dmg: 9, slow: 0.45,
    desc: 'Bass so heavy the opps walk slower. Neighbours furious.' },
  { id: 'bin', name: 'Firework Bin', cost: 220, hp: 320, range: 36, minRange: 7, rate: 0.42, dmg: 72, aoe: 5,
    desc: 'A wheelie bin full of rockets. Lobs them miles. What could go wrong.' },
];
const TOWER_BY_ID = Object.fromEntries(TOWERS.map((t) => [t.id, t]));

// ---------------------------------------------------------------- difficulty
const DIFFS = {
  soft: { id: 'soft', name: 'Soft Lad', sub: 'The opps are having a nap.', botDmg: 0.5, botErr: 0.085, income: 0.8, respawn: 11, towers: 4, buildEvery: 16 },
  proper: { id: 'proper', name: 'Proper', sub: 'A fair fight. Unusual for round here.', botDmg: 0.72, botErr: 0.055, income: 1.0, respawn: 9, towers: 6, buildEvery: 12 },
  naughty: { id: 'naughty', name: 'Proper Naughty', sub: 'They know where you live.', botDmg: 0.95, botErr: 0.035, income: 1.3, respawn: 7, towers: 7, buildEvery: 9 },
};

// ---------------------------------------------------------------- banter
const BANTER = {
  minion: ['Wagwan.', 'Oi oi!', 'Got 20p?', 'Bare jokes.', 'Allow it.', 'Fam.', 'It weren’t me.', 'I’m telling my brother.', 'Leg it!', 'Safe.', 'Say less.', 'Peak.'],
  minionDeath: ['Muuum!', 'Not the creps!', 'I’m on a final warning!', 'Long.', 'Bruv…'],
  killfeed: ['merked', 'violated', 'sent home', 'retired', 'folded', 'absolutely done', 'packed up', 'boxed up'],
  death: ['You got merked.', 'Absolutely violated.', 'That was embarrassing for everyone.', 'Your mum has been informed.', 'Packed up like a kebab at 3am.', 'Certified wasteman moment.'],
  wave: ['Fresh youts off the bus', 'More youts. Someone’s school has let out', 'Youts incoming, vapes charged', 'Reinforcements have finished their chips'],
  tips: [
    'Youts are worth 12 P’s each. Capitalism.',
    'Nan on a Deckchair never misses. She also never forgets.',
    'The N69 night bus does not stop. It has never stopped.',
    'You can only take a block if you hold the one before it. Them’s the rules of the road.',
    'Their shutters only come up once you hold the block on their doorstep.',
    'Stand near your own shop to patch up and reload. Bossman looks after his own.',
    'Jump on a car for a better angle. The owner won’t mind. He’s abroad.',
    'A Sound System next to a Chip Fryer is a war crime. Do it.',
  ],
  win: ['The postcode is yours. Property prices unaffected.', 'You run these endz now. The bins still won’t get collected.', 'Turf secured. An estate agent has already called it “up and coming”.'],
  lose: ['Your mum’s sending you to live with your aunt in Kent.', 'The opps are in your shop, eating your stock.', 'You’ve been moved to a different borough for your own safety.'],
  shops: [
    ['THE CODFATHER', '#1e4f8f', 'fish & chips'], ['CURL UP & DYE', '#b0307a', 'hair & beauty'], ['ABRA KEBABRA', '#b3261e', 'open till 4am'],
    ['VAPE ESCAPE', '#5d2ea8', '900 flavours'], ['SKINT’S BOOKIES', '#136b3a', 'you’ll win it back'], ['CASH 4 GOLD', '#c79a12', '& teeth'],
    ['WOK THIS WAY', '#a3131f', 'chinese takeaway'], ['NAILED IT', '#d6459a', 'nails · lashes · gossip'], ['PHONE UNLOCKZ', '#0e7a8a', 'no questions asked'],
    ['JUNK & DISORDERLY', '#6b4a2b', 'house clearance'], ['POUND-ISH LAND', '#d11f2f', 'everything £1.37'], ['FADE AWAY', '#222831', 'barbers · walk-ins'],
  ],
  graffiti: ['SE69 4 LIFE', 'DAZ 4 SHAZ', 'UR MUM', 'NO OPPS', 'E4 0I!', 'CR4P', 'WASTEMAN', 'FREE WI-FI', 'KEV WOZ ERE', 'BELLEND →', 'TOX?', 'NAN RULES'],
};
