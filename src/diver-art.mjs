/* The resident divers, drawn.

   Every body on this project that was assembled out of shapes looked assembled,
   so nobody here is: each part is a small picture, one character a pixel, with
   its light painted in by hand. The light comes from the upper left. The code
   only lays the pictures over one another, frame by frame, and picks the
   colours, helmet, face and belongings that make one diver somebody in
   particular.

   A character names a role, not a colour ("the shaded side of the canvas"), so
   one drawing serves every suit and metal:

     01234  helmet: line, shadow, mid, light, spec     o     the glass
     56789  porthole ring: shadow, mid, light, line, bolt
     abcd   canvas: line, shade, mid, light            n     lantern light on its edge
     rstu   boots: line to light                       HIJ   mittens, light to dark
     fglm   face: shade, skin, blush, mouth            jk    hair
     x w i  eye: dark, white, iris                     * L M O  things that glow

   The game puts its own ink line round the silhouette, so there is none here. */
export const FRAME = { w: 48, h: 56 };
export const FRAMES = ["study0", "study1", "notice", "wave0", "wave1", "idle0", "blink", "talk0", "talk1", "swim0", "swim1", "swim2", "point"];

/* ---- helmets ---- */
const HELMETS = [
  [ /* bolted sphere */
    "..........33333222..........",
    "........333333332222........",
    "......3333444333222221......",
    ".....333444433333222221.....",
    "....33344443333322222211....",
    "...3334443332777777662211...",
    "..333444333977888888665211..",
    "..333443337768oooooo865511..",
    ".33344333768oooooooooo86511.",
    ".3334333768oooooooooooo8651.",
    "3334333768oooooooooooooo8651",
    "3333333768oooooooooooooo8651",
    "333333768oooooooooooooooo865",
    "333332768oooooooooooooooo865",
    "333322968oooooooooooooooo895",
    "332222658oooooooooooooooo855",
    "322222768oooooooooooooooo855",
    "222222768oooooooooooooooo855",
    ".222222768oooooooooooooo85e.",
    ".222222768oooooooooooooo85e.",
    "..222222768oooooooooooo85e..",
    "..1222222968oooooooooo8955..",
    "...12222227668oooooo86655...",
    "....12222227668888886655....",
    ".....112222216696665510.....",
    "......1111122211111000......",
    "........111111111100........",
    "..........11111100..........",
  ],
  [ /* painted, with ear caps and a stripe */
    "..........33377652..........",
    "........333337776522........",
    "......3333443777655221......",
    ".....333444337776552221.....",
    "....33344443377766522211....",
    "...3334443332777777662211...",
    "..333444333977888888665211..",
    "..333443337768oooooo865511..",
    ".33344333768oooooooooo86511.",
    ".3334333768oooooooooooo8651.",
    "3334333768oooooooooooooo8651",
    "3377773768oooooooooooooo8651",
    "377665768oooooooooooooooo865",
    "776665768oooooooooooooooo865",
    "768865968oooooooooooooooo895",
    "768865658oooooooooooooooo855",
    "766665768oooooooooooooooo855",
    "266655768oooooooooooooooo855",
    ".255552768oooooooooooooo85e.",
    ".222222768oooooooooooooo85e.",
    "..222222768oooooooooooo85e..",
    "..1222222968oooooooooo8955..",
    "...12222227668oooooo86655...",
    "....12222227668888886655....",
    ".....112222216696665510.....",
    "......1111122211111000......",
    "........111111111100........",
    "..........11111100..........",
  ],
  [ /* tall bell */
    "..........33332222..........",
    ".......33333333222222.......",
    ".....333344433333222221.....",
    "....33334443333332222221....",
    "....33344433333332222221....",
    "...3334443333333322222211...",
    "...3334443333333322222211...",
    "...3334443332777777662211...",
    "...33444333977888888665211..",
    "...33443337768oooooo86551...",
    "...334333768oooooooooo865...",
    "...33433768oooooooooooo865..",
    "...3333768oooooooooooooo865.",
    "...3333768oooooooooooooo865.",
    "..3333768oooooooooooooooo865",
    "..3333768oooooooooooooooo865",
    "..3332968oooooooooooooooo895",
    "..3222658oooooooooooooooo855",
    "..2222768oooooooooooooooo855",
    "..2222768oooooooooooooooo855",
    "..22222768oooooooooooooo85e.",
    "..22222768oooooooooooooo85e.",
    "..222222768oooooooooooo85e..",
    "..1222222968oooooooooo8955..",
    "..122222227668oooooo866551..",
    ".1222222222766888888665511..",
    ".77777777776666666666666655.",
    "7769777769666696666966669555",
    "6666666666666555555555555558",
    ".85555555555555555555555558.",
  ],
  [ /* side ports */
    "............33333222..........",
    "..........333333332222........",
    "........3333444333222221......",
    ".......333444433333222221.....",
    "......33344443333322222211....",
    ".....3334443332777777662211...",
    "....333444333977888888665211..",
    "....333443337768oooooo865511..",
    "...33344333768oooooooooo86511.",
    "...3334333768oooooooooooo8651.",
    "..7776333768oooooooooooooo8651",
    ".77665333768oooooooooooooo8651",
    "77KKKK63768oooooooooooooooo865",
    "7KGGGGK5768oooooooooooooooo865",
    "7KG*GGK5968oooooooooooooooo895",
    "7KGGGGK5658oooooooooooooooo855",
    "7KKGGKK5768oooooooooooooooo855",
    "66KKKK55768oooooooooooooooo855",
    ".66655522768oooooooooooooo85e.",
    "..5555222768oooooooooooooo85e.",
    "....222222768oooooooooooo85e..",
    "....1222222968oooooooooo8955..",
    ".....12222227668oooooo86655...",
    "......12222227668888886655....",
    ".......112222216696665510.....",
    "........1111122211111000......",
    "..........111111111100........",
    "............11111100..........",
  ],
  [ /* ribbed */
    "............................",
    ".......33333..222222........",
    "....33333444323333222221....",
    "...3333444332133332221221...",
    "..333344333213333322212211..",
    ".3333443332177777766212211..",
    ".33344333219778888886612211.",
    "33344333217768oooooo86552211",
    "333433321768oooooooooo865211",
    "33343321768oooooooooooo86521",
    "3333321768oooooooooooooo8651",
    "3333321768oooooooooooooo8651",
    "333331768oooooooooooooooo865",
    "333321768oooooooooooooooo865",
    "333221968oooooooooooooooo895",
    "332221658oooooooooooooooo855",
    "322221768oooooooooooooooo855",
    "222221768oooooooooooooooo855",
    "2222221768oooooooooooooo855e",
    "2222221768oooooooooooooo855e",
    "12222221768oooooooooooo8551e",
    "122222221968oooooooooo89511e",
    ".1222222217668oooooo866551e.",
    ".1122222221766888888665510..",
    "..112222211266966655121110..",
    "....111111011111110111100...",
    "......1111100111110011......",
    "........11110011110.........",
  ],
];

const PARTS = {
  lamp: [
    ".....77777..",
    "..77766MM77.",
    ".87776MLLM7.",
    "87766MLLLLM7",
    "86665MLLLLM6",
    "86655MLLLLM6",
    "86555MLLLLM5",
    ".8555MLLLM5.",
    "..8555MMM55.",
    "....855555..",
  ],
  tank: [
    "..7766..",
    "..5665..",
    ".322221.",
    "33322221",
    "33222211",
    "33222211",
    "66666655",
    "33222211",
    "33222211",
    "32222211",
    "32222211",
    "66666555",
    "22222110",
    ".222110.",
  ],
  hose: [
    "...qppp",
    "..qpq..",
    ".qpq...",
    ".pq....",
    "qpq....",
    "qp.....",
    "qpq....",
    ".pq....",
    ".qpq...",
    "..qq...",
  ],
  torso: [
    "..3333222222222211..",
    ".334332222322221110.",
    "33432222222222211110",
    "01111111111111110000",
    ".bdccccccccaccccbba.",
    ".bddccccccc7ccccbbb.",
    ".bddcccccccaccccbbb.",
    ".bddccccccc7ccccbbb.",
    ".bdccccccccacccbbbb.",
    ".vvvvvvvvv977vvvyyz.",
    ".yyyyyyyyy755yyyyzz.",
    ".bdccccccccccccbbbb.",
    ".bdcccccccbacccbbba.",
    ".bbccccccbbabbbbbaa.",
  ],
  legL: [
    ".bdcccba...",
    ".bdccbba...",
    ".bccbbba...",
    ".aabbaaa...",
    ".utttssr...",
    ".uttttssr..",
    "uuttttt6665",
    "uutttt67655",
    "tttttt66555",
    "rrrrrrrrrrr",
  ],
  legR: [
    ".bccbbbn...",
    ".bccbbbn...",
    ".bcbbban...",
    ".aaaaaaa...",
    ".tttsssr...",
    ".uttttssr..",
    "uuttttt6665",
    "ttttts67655",
    "ttttss65555",
    "rrrrrrrrrrr",
  ],
  armL: [
    "..bddcc",
    ".bddccc",
    ".ddcccb",
    "bddccba",
    "bdcccba",
    "bdccba.",
    "bdccba.",
    "766665.",
    "HIIIJJ.",
    "HHIIIJJ",
    "HHIIIJJ",
    ".IIIJJ.",
  ],
  armR: [
    "cccbb..",
    "ccccbb.",
    "acccbb.",
    "acccbbn",
    ".accbbn",
    ".accbbn",
    ".accbbn",
    ".766655",
    ".HIIJJJ",
    "HHIIJJJ",
    "HIIIJJJ",
    ".IIJJJ.",
  ],
  wave0: [
    ".........HHI...",
    "........HHIIIJ.",
    "........HHIIIJ.",
    "....HHI.HHIIIJ.",
    "....HIIJHHIIIJ.",
    ".....IIIIIIJJJ.",
    "......IIIIIJJ..",
    ".......IIIJJJ..",
    "......7766665..",
    "......6666555..",
    ".......dccccb..",
    ".......dccccbb.",
    ".......dccccbb.",
    ".......cccccbb.",
    ".......cccccbbb",
    ".......cccccbbb",
    "......cccccbbb.",
    "......cccccbbb.",
    "......ccccbbb..",
    ".....cccccbb...",
    "....cccccbbb...",
    "...ccccccbb....",
    ".dccccccbbb....",
    "dccccccbbb.....",
    "ccccccbbb......",
    "cccccbbb.......",
    "bbbbbb.........",
  ],
  wave1: [
    "......HHI......",
    ".....HHIIIJ....",
    ".....HHIIIJJ...",
    ".HHI.HHIIIIJ...",
    ".HIIJHHIIIIJJ..",
    "..IIIIIIIIIJJ..",
    "...JIIIIIJJJ...",
    ".....IIIIJJJ...",
    ".....776666....",
    "......6666555..",
    ".......dccccb..",
    ".......dccccbb.",
    ".......dccccbb.",
    ".......cccccbb.",
    ".......cccccbbb",
    ".......cccccbbb",
    "......cccccbbb.",
    "......cccccbbb.",
    "......ccccbbb..",
    ".....cccccbb...",
    "....cccccbbb...",
    "...ccccccbb....",
    ".dccccccbbb....",
    "dccccccbbb.....",
    "ccccccbbb......",
    "cccccbbb.......",
    "bbbbbb.........",
  ],
  board: [
    "......8766658....",
    ".....BB7665BBB...",
    "....BBPPPPPPPBC..",
    "....BPPPPPPPPBC..",
    "...BBPNNNNNPPBC..",
    "...BPPPPPPPPBC...",
    "..BBPNNNNPPPBC...",
    "..BPPPPPPPPBC....",
    ".BBPNNNPPPPBC....",
    ".BPPPPPPPPBC.....",
    "BBPPPPPQQQBC.....",
    "BBBBBBBBBBC......",
    "CCCCCCCCCC.......",
  ],
  pencil: [
    ".....U",
    "....YY",
    "...YY.",
    "..YY..",
    ".hY...",
    "x.....",
  ],
  armHold: [
    "..bddcc..........",
    ".bdddccc.........",
    ".bddcccc.........",
    ".bddccccb........",
    ".bdccccccb.......",
    "..bdccccccb......",
    "..bbccccccc76....",
    "...bbbccccc76HI..",
    "....abbbbbb65HIIJ",
    "......aaaaa.5IIIJ",
    "..............JJ.",
  ],
  armWrite: [
    "cccbb.......",
    "ccccbbb.....",
    "acccccbbb...",
    ".accccccbb..",
    "..aacccccbb.",
    "....accccbb.",
    "HHI76cccbbb.",
    "HHII66cbbb..",
    "IIIJJ6bbb...",
    ".IJJ........",
  ],
  armPoint: [
    "ccbb............",
    "cccccb..........",
    "acccccbb........",
    ".accccccbb......",
    "..accccccb......",
    "...aacccccb76...",
    ".....aacccc76HH.",
    ".......aac766HII",
    ".........a65HIII",
    "..........IHIIIJ",
    "..........II.HIJ",
    "............HIJ.",
    "............HI..",
  ],
  talk0: [
    "cccbb........",
    "ccccbb.......",
    "acccccb......",
    ".accccbb.HI..",
    ".acccccb7HIIJ",
    "..accccc76IIJ",
    "..accccc66IIJ",
    "...bccccb5JJ.",
    "....bbbbb....",
  ],
  talk1: [
    ".........HHI..",
    ".......H.HIII.",
    ".......HHIIIJ.",
    "cccbb...IIIIJ.",
    "ccccbb.76IIJ..",
    "acccccb776J...",
    ".accccccc66...",
    ".accccccccb...",
    "..acccccbb....",
    "...bbbbbb.....",
  ],
  swimTorso: [
    "...........ddccccccc",
    "........dddccccccccc",
    ".....dddcccccccccccc",
    "...bdd97cccccccccccc",
    "..bddc77vccccccccccc",
    ".bddcccvvycccccccccc",
    "bddccccvvycccccccccc",
    "bdccccccvvyccccccccc",
    "bdccccccvvyccccccccb",
    "bccccccccvyycccccccb",
    "bbcccccccvyyccccccbb",
    ".bbccccccbvyzcccccbb",
    "..bbbccccbbyzccbbbb.",
    "....bbbbbbbyzbbbbb..",
    "......abbbbbzbbb....",
    ".........aaaa.......",
  ],
  legGlide: [
    ".........dccccc",
    ".rutt..ddcccccc",
    "rsuuttddcccccbb",
    "rsuuttdcccccbb.",
    "rsuutttcccbbb..",
    "rsuuttsbbbb....",
    ".r6ttts........",
    ".r66tss........",
    "..r66s.........",
    "...rr..........",
  ],
  legTuck: [
    ".....dcccccccc.",
    "....ddccccccccb",
    "....dcccccccccb",
    ".....bccccccccb",
    "......bbcccccbb",
    ".ruut.ddccccbb.",
    "rsuutddccccbb..",
    "rsuuutccccbb...",
    "rsuuttsbbbb....",
    "rs6uttts.......",
    ".r66tts........",
    "..r66s.........",
    "...rr..........",
  ],
  legKick: [
    "........dcccccc",
    "......ddccccccb",
    ".....ddccccccbb",
    "....ddcccccbbb.",
    "...dccccccbb...",
    "..uudcccbbb....",
    ".uuuttcbb......",
    "ruuutttsb......",
    "rsuutttss......",
    "rsuuttts.......",
    ".rs6ttts.......",
    ".rs66ts........",
    "..r666.........",
    "...rrr.........",
  ],
  armReach: [
    "ccccccccb........",
    "dccccccccb7......",
    "bccccccccc76HHI..",
    ".bbcccccccc6HHIII",
    "...bbbcccc76HIIII",
    ".......bbb65IIIIJ",
    "............JJJ..",
  ],
  armGather: [
    "cccccb.......",
    "dcccccb......",
    "bdcccccb.....",
    ".bdccccccb...",
    "..bdcccc776..",
    "...bbcc7665..",
    ".....b7HHIIJ.",
    ".......HHIIIJ",
    "........IIJJ.",
  ],
  armSweep: [
    "......dccccc",
    "....ddcccccb",
    "...dccccccba",
    "..77ccccbba.",
    ".H766bbba...",
    "HHHI65......",
    "HHIIJ.......",
    ".IIJ........",
  ],
  tankSide: [
    ".........23333..",
    "......7733333322",
    "...3337733333222",
    ".773333773322221",
    "7763333377222211",
    "6652222277221110",
    ".55522222661110.",
    "...11111166000..",
    ".....000000.....",
  ],
};

/* ---- faces: 16x16, seen only through the glass ---- */
const FACE = [
  "ffffffffffffffff",
  "ffffffffffffffff",
  "fffffggggggggggg",
  "fffggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffgggggggggggggg",
  "ffggggggggffgggg",
  "fflllgggggggggll",
  "fflllgggggggggll",
  "fffggggggggggggg",
  "fffffggggggggggg",
];
const MOUTHS = { shut: ["....", ".mm."], smile: ["m..m", ".mm."], talk: [".mm.", ".mm."], oh: [".mm.", ".mm."] };
const HAIR = [
  [ /* swept fringe */
    "jjjjjjjjjjjjjjjj",
    "jjjjjkkkjjjjjjjj",
    "jjjkkkkjjjjjjjjj",
    "jjkkkjjjjjjjjjjj",
    "jjkjjjjjjj.jjjjj",
    "jjjjjj.......jjj",
    "jjj...........jj",
    "jj.............j",
    "j..............j",
  ],
  [ /* centre part */
    "jjjjjjjjjjjjjjjj",
    "jjjkkkjjjjkkjjjj",
    "jjkkkjjj.jjkkjjj",
    "jjkkjjj...jjjjjj",
    "jjkjjj.....jjjjj",
    "jjjjj.......jjjj",
    "jjjj.........jjj",
    "jjj...........jj",
    "jjj...........jj",
    "jjj...........jj",
    "jj.............j",
    "jj.............j",
  ],
  [ /* curls */
    "jjjjjjjjjjjjjjjj",
    "jjjkjjjkjjjjkjjj",
    "jjkkjjkkjjjkkjjj",
    "jkkjjkkjjjkkjjjj",
    "jjjjjjjjjjjjjjjj",
    "jkkj.jjj.jj.jjkj",
    "jjj..........jjj",
    "jjjj..........jj",
    "jkj...........jj",
    "jjj............j",
  ],
  [ /* blunt bangs */
    "jjjjjjjjjjjjjjjj",
    "jjjjkkkjjjjjjjjj",
    "jjjkkkkjjjjjjjjj",
    "jjjkkkjjjjjjjjjj",
    "jjkkjjjjjjjjjjjj",
    "jjj.jjj.jjj.jjjj",
    "jjj...........jj",
    "jjj...........jj",
    "jjj...........jj",
    "jjj...........jj",
    "jjj...........jj",
    "jj............jj",
  ],
  [ /* a wisp */
    "................",
    "........jj......",
    ".....jjjkj......",
    "......jjj.......",
  ],
];
/* One map per expression, used for both eyes: the left sits at column 4 of the
   glass and the right at 10, two pixels right of centre, which is what turns
   the head. `under` and `over` are drawn across the whole face. */
const SPECS = [
  "...VVVVV..VVVVV.",
  "..V.....VV.....V",
  "VVV.....VV.....V",
  "..V.....VV.....V",
  "..V.....VV.....V",
  "..V.....VV.....V",
  "...VVVVV..VVVVV.",
];
const TASH = [
  "................",
  "....kkk..kkkk...",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "......kkk.kkkk..",
  ".....kkkkkkkkkk.",
  ".....kjjj.jjjkk.",
];
const FRECKLES = ["f.f.......f.f", ".f.........f."];
const DOTS = {
  open: [".xx.", "xwwx", "xwxx", "xxxx", "xxix", ".xx."],
  down: ["....", "....", "ffff", "fxxf", "xwxx", "xxxx", ".xx."],
  wide: [".xx.", "xwwx", "xwwx", "xwxx", "xxxx", "xiix", ".xx."],
  soft: ["....", ".xx.", "xwwx", "xwxx", "xiix", ".xx."],
};
const EYES = [
  DOTS,
  { /* a coloured iris */
    open: [".xx.", "xwwx", "xwxx", "xxxi", "xiii", ".ii."],
    down: ["....", "....", "ffff", "fxxf", "xwxi", "xiii", ".ii."],
    wide: [".xx.", "xwwx", "xwwx", "xxxi", "xxii", "xiii", ".ii."],
    soft: ["....", ".xx.", "xwwx", "xxxi", "xiii", ".ii."],
  },
  { /* spectacles */
    under: [SPECS, 0, 5],
    open: ["....", ".xx.", "xwxx", "xwxx", "xxxx", ".xx."],
    down: ["....", "....", "....", ".xx.", "xwxx", ".xx.", "...."],
    wide: ["....", ".xx.", "xwwx", "xwxx", "xxxx", "xxxx", ".xx."],
    soft: ["....", "....", ".xx.", "xwxx", "xxxx", ".xx."],
  },
  { /* sleepy */
    open: ["....", "ffff", ".xx.", "xwxx", "xxix", ".xx."],
    down: ["....", "....", "ffff", "ffff", ".xx.", "xwxx", ".xx."],
    wide: DOTS.wide,
    soft: ["....", "ffff", "ffff", ".xx.", "xwxx", ".xx."],
  },
  { ...DOTS, under: [FRECKLES, 2, 12], over: [["x..........x", "x..........x"], 3, 6] },
  { /* old hand: brows and a moustache */
    under: [TASH, 0, 4],
    open: ["....", "....", ".xx.", "xwxx", "xxxx", ".xx."],
    down: ["....", "....", "....", ".xx.", "xwxx", ".xx."],
    wide: ["....", ".xx.", "xwxx", "xwxx", "xxxx", "xxxx", ".xx."],
    soft: ["....", "....", "....", ".xx.", "xwxx", ".xx."],
  },
];
/* on darker skin a dark eye needs its white around it to be seen across the water */
const WHITES = { open: [".", ".", "w", "w", "w"], down: [".", ".", ".", ".", "w", "w"] };
const HAPPY = [".xx.", "xxxx", "x..x"], BLINK = ["x..x", "xxxx"];
const GLINT = ["..**", ".*..", "*..."];

/* ---- charms: a few small belongings ---- */
const SCARF = [
  "...HHHIIIIIIIIIIIJJ...",
  ".HHHIIIIIIIIIIIIIIJJJ.",
  "HHIIIIJIIIIIJIIIIJJJJJ",
  "HIIIIJIIIIIJIIIIJJJJJ.",
  ".JJJIIIIIJJJJJJJJJJJ..",
];
const SCARF_TAIL = [
  "..HIIJJ",
  "..HIIJJ",
  ".HIIIJ.",
  ".HIIIJ.",
  ".HIIJJ.",
  "HHIIJ..",
  "PPIPP..",
  "HIIIJ..",
  "H.I.J..",
];
const SCARF_FLY = [
  "........HHHHH",
  "H.PHHHHHIIIII",
  ".HPIIIIIIIIJJ",
  "HIPIIIIIJJJ..",
  ".JPJJJJJ.....",
];
const ROSETTE = [
  ".334.",
  "33433",
  "34443",
  "23332",
  ".222.",
  ".H.J.",
  ".H.J.",
];
const STARFISH = [
  "....S.....",
  "...SST....",
  "...SRT....",
  "SSSSTSSST.",
  ".SRSSSRT..",
  "..SSRSTT..",
  "..SSTTST..",
  ".SST..STT.",
  ".ST....TT.",
];
const TOOLS = [
  ".pp.....",
  "p..p....",
  ".pp..vvv",
  ".pq.vvyy",
  ".pq.vyyy",
  ".pq.v7yz",
  ".pq.yyyz",
  "ppq.yyzz",
  ".q......",
];
const PATCH = [
  "HHNHH",
  "HINIJ",
  "NNNNN",
  "HINIJ",
  "IJNJJ",
];
const SATCHEL = [
  ".PPNNN...",
  "PPPNNNN..",
  "vvvvvvvvv",
  "vvvvvvvyy",
  "vyyyyyyyz",
  "vvyy7yyyz",
  "vvvv7vyyz",
  "vvvvvyyyz",
  ".yyyyyzz.",
];
const STRAP = [
  "..............vy",
  "............vvy.",
  "..........vvy...",
  "........vvy.....",
  "......vvy.......",
  "....vvy.........",
  "..vvy...........",
  "vvy.............",
];
const JAR = [
  ".7666.",
  ".6665.",
  "WOOOOX",
  "WO*OOX",
  "WOOOOX",
  "WXOOXX",
  ".XXXX.",
];
const WEED = [
  "..E..E...",
  "..EF.EF..",
  "E..EFEF..",
  "EF.EFF...",
  ".EFEF.PQ.",
  ".PQEFPQqp",
  "PqqpFQqqQ",
  ".QppQ.QQ.",
];

/* ---- colour ----
   Every channel is 0, 64, 128, 191 or 255: the game quantises to those five
   levels through an ordered dither, and only they come through it flat. */
const ramp = (keys, ...hexes) => Object.fromEntries([...keys].map((k, i) => [k, hexes[i]]));
/* line, shade, mid, light, spec, then the porthole's ring */
const METALS = [
  ramp("01234", 0x404000, 0x804000, 0xbf8000, 0xffbf40, 0xffffbf), // brass
  ramp("01234", 0x400000, 0x804040, 0xbf8040, 0xffbf80, 0xffffbf), // copper
  ramp("01234", 0x004040, 0x404080, 0x408080, 0x80bfbf, 0xffffff), // verdigris
  ramp("01234", 0x404000, 0x808040, 0xbfbf80, 0xffffbf, 0xffffff), // cream enamel
  ramp("01234", 0x400000, 0x800000, 0xbf4040, 0xff8080, 0xffffff), // buoy red
  ramp("01234", 0x000040, 0x404080, 0x4080bf, 0x80bfff, 0xffffff), // harbour blue
  ramp("01234", 0x000000, 0x404040, 0x808080, 0xbfbfbf, 0xffffff), // iron
];
const BRASS_RING = ramp("56789", 0x804000, 0xbf8000, 0xffbf40, 0x400000, 0xffffbf);
const COPPER_RING = ramp("56789", 0x804040, 0xbf8040, 0xffbf80, 0x400000, 0xffffbf);
const STEEL_RING = ramp("56789", 0x404040, 0x808080, 0xbfbfbf, 0x400000, 0xffffff);
const RINGS = [COPPER_RING, STEEL_RING, BRASS_RING, BRASS_RING, BRASS_RING, BRASS_RING, COPPER_RING];

const BROWN = [0x400000, 0x804000, 0xbf8040, 0xffbf80], DARK = [0x000000, 0x404040, 0x808080, 0xbfbfbf], OCHRE = [0x804000, 0xbf8000, 0xffbf40, 0xffffbf];
const RED = [0xff8080, 0xbf4040, 0x800000], GOLD = [0xffff80, 0xffbf40, 0xbf8000], CREAM = [0xffffff, 0xffffbf, 0xbfbf80],
  TEAL = [0x80bfbf, 0x408080, 0x404080], PLUM = [0xbf80bf, 0x804080, 0x400040];
/* canvas (line, shade, mid, light), boots, mittens */
const SUITS = [
  [[0x404000, 0x808040, 0xbfbf80, 0xffffbf], BROWN, RED],      // canvas
  [[0x000040, 0x404080, 0x4080bf, 0x80bfff], BROWN, GOLD],     // harbour blue
  [[0x804000, 0xbf8000, 0xffbf40, 0xffff80], DARK, TEAL],      // oilskin
  [[0x400000, 0x804040, 0xbf4040, 0xff8080], BROWN, CREAM],    // brick
  [[0x004040, 0x408040, 0x80bf80, 0xbfffbf], BROWN, GOLD],     // sage
  [[0x404040, 0x808080, 0xbfbfbf, 0xffffff], DARK, RED],       // flannel
  [[0x400040, 0x804080, 0xbf80bf, 0xffbfff], DARK, GOLD],      // heather
  [[0x004040, 0x408080, 0x80bfbf, 0xbfffff], BROWN, RED],      // lagoon
  [[0x400000, 0x804040, 0xbf8080, 0xffbfbf], BROWN, TEAL],     // faded rose
  [[0x804000, 0xbf8040, 0xffbf80, 0xffffbf], DARK, PLUM],      // apricot
  [[0x000040, 0x404080, 0x8080bf, 0xbfbfff], OCHRE, CREAM],    // slate
  [[0x000000, 0x404040, 0x808080, 0xbfbfbf], OCHRE, GOLD],     // tar
];
/* shade, skin, blush, mouth */
const SKINS = [
  [0xbf8040, 0xffbf80, 0xff8080, 0x804040],
  [0xbf8080, 0xffbfbf, 0xff8080, 0x804040],
  [0x804000, 0xbf8040, 0xbf4040, 0x400000],
  [0x804040, 0xbf8080, 0xbf4040, 0x400000],
  [0x400000, 0x804040, 0xbf4040, 0x000000],
];
const BLOND = [0xbf8000, 0xffbf40], BLACK = [0x000000, 0x404040];
const HAIRS = [
  [0x400000, 0x804040], [0x804000, 0xbf8040], [0xbf4000, 0xff8040], BLOND, [0xbfbfbf, 0xffffff], [0x000040, 0x404080],
];
const IRISES = [0x4080bf, 0x408040, 0xbf8040];
const FIXED = {
  e: 0xffbf40, n: 0xbf8040, v: 0xbf8040, y: 0x804000, z: 0x400000,
  B: 0xbf8040, C: 0x804000, P: 0xffffff, Q: 0xbfbfbf, N: 0x8080bf, Y: 0xffbf00, U: 0xff8080,
  G: 0x408080, K: 0x004040, h: 0xffffbf, w: 0xffffff, p: 0xbfbfbf, q: 0x808080,
  R: 0xffffbf, S: 0xff8040, T: 0xbf4000, E: 0x80bf40, F: 0x408040, W: 0xbfffff, O: 0x80ffbf, X: 0x408080,
  "*": 0xffffff, L: 0xffffbf, M: 0xffbf40,
};
const GLOWS = "*LMO";
const FAR = { d: "c", c: "b", b: "a", u: "t", t: "s", s: "r", 7: "6", 6: "5", H: "I", I: "J" };

const CHARMS = ["none", "scarf", "rosette", "starfish", "tools", "patches", "satchel", "jar", "weed"];
export const VARIANTS = { suit: SUITS.length, helmet: HELMETS.length * METALS.length, eyes: EYES.length * SKINS.length, charm: CHARMS.length };

/* Belongings worn on the body, as [drawing, x, y]: standing, then swimming. */
const WORN = {
  rosette: [[[ROSETTE, 18, 36]], [[ROSETTE, 19, 34]]],
  tools: [[[TOOLS, 17, 40]], [[TOOLS, 13, 35]]],
  patches: [[[PATCH, 16, 46], [PATCH, 26, 41]], [[PATCH, 12, 28]]],
  satchel: [[[STRAP, 16, 34], [SATCHEL, 14, 41]], [[SATCHEL, 12, 34]]],
  jar: [[[JAR, 18, 42]], [[JAR, 15, 36]]],
};

/* Standing, the feet, the trunk and the helmet hold still from frame to frame;
   only `dip` moves the helmet, for a nod. `right` is the arm on the right. */
const STANDING = {
  notice: { eyes: "wide", mouth: "oh", right: ["armR", 32, 34], board: true },
  wave0: { eyes: "happy", mouth: "smile", right: ["wave0", 32, 10], dip: 1 },
  wave1: { eyes: "happy", mouth: "smile", right: ["wave1", 32, 10] },
  idle0: { eyes: "open", mouth: "shut", right: ["armR", 32, 34] },
  blink: { eyes: "blink", mouth: "shut", right: ["armR", 32, 34] },
  talk0: { eyes: "open", mouth: "shut", right: ["talk0", 32, 34] },
  talk1: { eyes: "soft", mouth: "talk", right: ["talk1", 32, 31], dip: 1 },
  point: { eyes: "open", mouth: "smile", right: ["armPoint", 32, 34] },
};
/* A frog kick: glide, gather, push. `rise` is the body lifting on the push. */
const SWIMMING = {
  swim0: { rise: 0, mouth: "shut", far: ["legGlide", 4, 30], near: ["legGlide", 0, 34], arm: ["armReach", 30, 37] },
  swim1: { rise: 1, mouth: "shut", far: ["legTuck", 8, 34], near: ["legTuck", 3, 36], arm: ["armGather", 28, 36] },
  swim2: { rise: -1, mouth: "smile", far: ["legGlide", 3, 25], near: ["legKick", 1, 34], arm: ["armSweep", 14, 36] },
};

/* One float has to choose several things: each call takes the next one off it. */
function chooser(f) {
  return (n) => { f *= n; const i = Math.floor(f); f -= i; return i; };
}

function person(look) {
  const suit = SUITS[chooser(look.suit)(SUITS.length)];
  const h = chooser(look.helmet), shape = h(HELMETS.length), metal = h(METALS.length);
  const e = chooser(look.eyes), eyes = EYES[e(EYES.length)], tone = e(SKINS.length);
  const cut = HAIR[e(HAIR.length)], hue = e(HAIRS.length), iris = IRISES[e(IRISES.length)];
  const dark = tone > 1;
  return {
    helmet: HELMETS[shape], eyes, dark, cut, charm: CHARMS[chooser(look.charm)(CHARMS.length)],
    colours: {
      ...FIXED, ...METALS[metal], ...RINGS[metal],
      ...ramp("abcd", ...suit[0]), ...ramp("rstu", ...suit[1]), ...ramp("HIJ", ...suit[2]),
      ...ramp("fglm", ...SKINS[tone]),
      ...ramp("jk", ...(dark && HAIRS[hue] === BLOND ? BLACK : HAIRS[hue])), // blond vanishes into brown skin
      i: iris, x: tone > 2 ? 0x000000 : 0x400000, V: dark ? 0xffbf40 : 0x804000,
    },
  };
}

export function drawDiver(look) {
  const { helmet, eyes, dark, cut, charm, colours } = person(look);
  const width = FRAME.w * FRAMES.length, out = new Uint8Array(width * FRAME.h * 4);

  FRAMES.forEach((name, n) => {
    /* `glass` keeps a face behind the porthole; `far` drops a limb a tone */
    const put = (map, x, y, { glass, far } = {}) => map.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === "." || ch === "o") return;
      if (glass && glass.map[y + j - glass.y]?.[x + i - glass.x] !== "o") return;
      const colour = colours[far && FAR[ch] || ch], X = x + i, Y = y + j;
      if (colour === undefined) throw new Error(`${name}: no colour for "${ch}"`);
      if (X < 0 || Y < 0 || X >= FRAME.w || Y >= FRAME.h) throw new Error(`${name}: drawn outside the frame at ${X},${Y}`);
      out.set([colour >> 16, colour >> 8 & 255, colour & 255, GLOWS.includes(ch) ? 200 : 255], (Y * width + n * FRAME.w + X) * 4);
    }));

    const head = (x, y, mood, mouth) => {
      /* taller and wider helmets grow up and back, so the glass never moves */
      const hx = x + 28 - helmet[0].length, hy = y + 28 - helmet.length;
      const glass = { map: helmet, x: hx, y: hy }, fx = x + 9, fy = y + 7;
      const face = (map, dx, dy) => put(map, fx + dx, fy + dy, { glass });
      const pair = (map, dx, dy) => { face(map, 4 + dx, dy); face(map, 10 + dx, dy); };
      put(helmet, hx, hy);
      face(FACE, 0, 0);
      face(cut, 0, 0);
      face(MOUTHS[mouth], 7, 12); // before the eyes, so a moustache hides it
      if (eyes.under) face(...eyes.under);
      if (mood === "happy") pair(HAPPY, 0, 7);
      else if (mood === "blink") pair(BLINK, 0, 9);
      else {
        if (dark) pair(WHITES[mood === "down" ? "down" : "open"], -1, 6);
        pair(eyes[mood], 0, mood === "wide" ? 5 : 6);
      }
      if (eyes.over) face(...eyes.over);
      face(GLINT, 2, 2);
      put(PARTS.lamp, x + 14, y - 4);
      if (charm === "starfish") put(STARFISH, x + 1, y + 2);
      if (charm === "weed") put(WEED, x + 4, y - 3);
    };
    const part = ([key, x, y], how) => put(PARTS[key], x, y, how);
    const wear = (i, rise) => { for (const [map, x, y] of WORN[charm]?.[i] ?? []) put(map, x, y + rise); };

    if (name in SWIMMING) {
      const { rise, mouth, far, near, arm } = SWIMMING[name], lift = ([key, x, y]) => [key, x, y + rise];
      part(lift(far), { far: true });
      part(lift(["tankSide", 6, 18]));
      part(lift(near));
      part(lift(["swimTorso", 8, 25]));
      wear(1, rise);
      part(lift(arm));
      if (charm === "scarf") put(SCARF_FLY, 7, 24 + rise);
      head(19, 10 + rise, "open", mouth);
      return;
    }

    part(["tank", 6, 31]);
    part(["legR", 25, 46]);
    part(["legL", 14, 46]);
    part(["torso", 14, 32]);
    wear(0, 0);
    if (name in STANDING) {
      const { eyes: mood, mouth, right, dip = 0, board } = STANDING[name];
      if (charm === "scarf") put(SCARF_TAIL, 17, 35);
      if (board) { part(["board", 21, 41]); part(["armHold", 10, 39]); } else part(["armL", 10, 34]);
      part(right);
      if (charm === "scarf") put(SCARF, 13, 31);
      head(9, 5 + dip, mood, mouth);
      if (name.startsWith("wave")) part(right); // a raised hand passes in front of the helmet
      part(["hose", 5, 22]);
    } else {
      /* bent over the clipboard: the helmet hangs forward and the pencil moves */
      const k = +name.at(-1);
      head(12, 9, "down", "shut");
      if (charm === "scarf") put(SCARF, 13, 33);
      part(["board", 21, 37]);
      part(["armHold", 10, 35]);
      part(["pencil", 27 - 2 * k, 40 + k]);
      part(["armWrite", 32 - k, 36 + k]);
      part(["hose", 7, 23]);
    }
  });
  return out;
}
