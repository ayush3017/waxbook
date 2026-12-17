import type { MirrorMode } from './levels.ts';

export const PAGES_PER_CHAPTER = 10;
type Layout = { size?: 4; fold?: MirrorMode; mask?: string };
type Page = [title: string, presses: string, clue: string, layout?: Layout];
export interface Chapter {
  name: string;
  badge: string;
  pages?: Page[];
}

// Each line is one authored solution. B/P/Y = blue/pink/yellow, T = tape, E = erase.
// Two colors on a box or rail split it in half. The cell after the dot is the top
// left of the rotated bounding box (columns a–e, rows 1–5). r/u/l = 90/180/270°.
// Example: BPrail.b1r prints two blue cells above two pink ones in column b.
const V: Layout = { fold: 'vertical' };
const H: Layout = { fold: 'horizontal' };
const small: Layout = { size: 4 };

const designs: Chapter[] = [
  // The original tutorials have their own detailed tool trays in levels.ts.
  { name: 'CMY Basics', badge: '01100 01320 05762 00440 00000' },
  { name: 'Stencil Studio', badge: '02220 21012 20002 21012 02220' },
  { name: 'Master Press', badge: '04440 47774 11111 70707 02220' },
  {
    name: 'Bauhaus Lab',
    badge: '11104 11104 11104 00000 02222',
    pages: [
      ['Corner Study', 'Bbox.a1 Pbox.c3 Yrail.a2 Yrail.b1r', 'Cross two yellow lines over the blocks.', small],
      ['Red Steps', 'Pbox.a3 Pbox.b2 Pbox.c1 Bbar.a2 Ybar.b3', 'Step the pink block up the page.', small],
      ['Cantilever', 'Bwash.a1 Yrail.b1r Ptee.b3u Brail.a4', 'Rest the pink T on the blue base.'],
      ['Open Plan', 'Bring.a1 Bring.c3 Pslash.b2r Ybox.b2', 'Let the windows share a corner.'],
      ['Pivot Point', 'PBrail.a2 Yrail.b1r PBrail.c2l Bdot.b3', 'Turn the second ribbon a quarter turn.'],
      ['Courtyard', 'Bwash.a1 Bwash.a3 Pbox.b2 Edot.b2 Ybar.b3', 'Lift a single square inside the courtyard.', small],
      ['Yellow Stair', 'Ystep.a3 Ystep.c1 Pbar.a2r Bbar.b4', 'Join the staircases on the diagonal.'],
      ['Atrium', 'Tbar.b2 Pwash.a1 Bwash.b3 Yrail.c1r Ybar.b5', 'Keep the atrium clear of the pink wash.'],
      ['Twin Facades', 'Barch.a2 Ybox.a3 Pbar.a1r Ydot.c1', 'Fold left to right to pair the arches.', V],
      ['City in Color', 'BYrail.a1r BYrail.e1r Pwash.a2 Bbox.c3 Ybar.b5 Ebar.b2', 'Carve a skylight through the upper wash.'],
    ],
  },
  {
    name: 'Kyoto Edition',
    badge: '00100 02220 70007 22222 07070',
    pages: [
      ['Temple Gate', 'Prail.a1 Pdot.e1 Bbar.b2r Bbar.d2r Ybar.b2', 'Use two standing bars as gateposts.'],
      ['Paper Crane', 'Bpeak.a2 Pslash.a2 Ydot.c1 Bbar.c3r', 'Fold left to right for two wings.', V],
      ['Koi Pond', 'Bwave.a4 PYbox.b2 Ppeak.a2l Ydot.d2', 'Turn the tail toward the left edge.'],
      ['Tea House', 'Ppeak.b1 Barch.b3 Ybox.b3 Edot.b4', 'Stack a roof above the doorway.'],
      ['Stone Lantern', 'Yplus.b2 BPrail.b1 Bbar.c3r Pbar.b5', 'Hang the glow below the split beam.'],
      ['Bamboo Screen', 'Brail.b1r Yrail.b2r Ptoe.a2 Ytoe.a4r', 'Mirror the bamboo on both sides.', V],
      ['Petal Path', 'Pplus.a1 Pplus.c3 Yslash.b2 Bdot.b2 Bdot.d4', 'Put a drop of blue inside each blossom.'],
      ['Garden Bridge', 'Bwave.a4 Tdot.c2 Pwash.a2 Yarch.b2 Bbar.b5', 'Tape the high point of the bridge.'],
      ['Temple Bells', 'YPbox.a2 Bpeak.a1 Brail.b2r Edot.b3 Ydot.c5', 'Fold left to right. Hollow out both bells.', V],
      ['Five Roofs', 'Bpeak.b1 Ppeak.a2 Ppeak.c2 Ypeak.a3 Ypeak.c3 Bbar.b5', 'Stack five roofs over a single blue step.'],
    ],
  },
  {
    name: 'Offset Archive',
    badge: '11110 10010 10332 11332 00222',
    pages: [
      ['Out of Line', 'Bring.a1 Pring.b2 Yring.c3', 'Shift each outline one step down and right.'],
      ['Color Echo', 'Btee.a1 Ptee.b2 Ytee.c3 Bbar.c5', 'Repeat the same T in three colors.'],
      ['Registration', 'BPbox.a1 BPbox.b2 BPbox.c3 Yslash.b1 Yslash.a2', 'Run yellow along both sides of the seam.', small],
      ['Cut Marks', 'Btoe.a1 Btoe.d4u Ptoe.d1r Ptoe.a4l Yplus.a2', 'Turn the small corners around the center.'],
      ['Double Exposure', 'Ywash.a1 Bwash.b2 Pwash.a3 Eslash.b2r', 'Erase across all three bands.'],
      ['Slip Print', 'Tbar.b3 Bring.a1 Pring.c3 Ybox.b2 Bbar.b5', 'Mask the lower edge of the first outline.'],
      ['Misaligned', 'YPrail.a1r YPrail.b2r Bbar.a3 Bbar.c4 Pdot.e2', 'Slide the split ribbon down one row.'],
      ['Ghost Type', 'Parch.a1 Barch.b2 Yarch.c3 Edot.c3', 'Lift the ink where the letters meet.'],
      ['Trim Line', 'Bwash.a1 Pwash.a3 Tbar.b2 Ywash.b2 Ebar.b3r', 'Shield the top of the yellow strip.'],
      ['Perfect Register', 'BPbox.a1 BPbox.d4u Yring.b2 Bslash.a3r Pslash.c1r Edot.c2', 'Reverse the colors on the far corner.'],
    ],
  },
  {
    name: 'Halftone Folio',
    badge: '10001 03030 00200 04040 10001',
    pages: [
      ['Dot Matrix', 'Bcross.a1 Pcross.c1 Ycross.b3', 'Line up the dots where the crosses meet.'],
      ['Screen Angle', 'Yslash.a3 Yslash.c1 Bslash.a1 Pslash.c3', 'Cross the diagonals at the center.'],
      ['Pepper Mill', 'Pseed.a1 Pseed.c3 Bseed.c1r Bseed.a3r Ybox.b2', 'Rotate the blue pair to slope upward.', small],
      ['Newsprint', 'Bwash.a1 Pwash.a3 Ecross.a1 Ycross.b2', 'Punch holes in the blue band.', small],
      ['Dot Gain', 'Bgem.a1 Pgem.b2 Ygem.c3 Bdot.c3', 'Place the hollow diamonds one step apart.'],
      ['Broken Lines', 'Ywave.a1 Pwave.a2u Bwave.a3 Ywave.a4', 'The pink ripple turns upside down.', { mask: 'b2 d4' }],
      ['Light Leak', 'Tcross.b1 Bwash.a1 Ywash.b2 Pseed.c3r Bdot.e5', 'Tape three pinholes into the first wash.'],
      ['Halftone Moon', 'Pring.a1 Bcross.a1 Ygem.b2 Edot.b2', 'Make the moon twice with a vertical fold.', V],
      ['Color Screen', 'BPrail.a1 BPrail.b3u Ycross.b1 Ycross.a3 Pbar.c3r', 'Turn the lower ribbon upside down.'],
      ['Sunday Paper', 'Ywash.b1 Bwash.a4 Tgem.b2 Pwash.b2 Ecross.a1 Bseed.d4', 'Tape the diamond before adding pink.'],
    ],
  },
  {
    name: 'Monograph Series',
    badge: '11110 17012 17012 11112 02222',
    pages: [
      ['Book Spine', 'Bwash.a1r Prail.c1r Ybar.a2 Ybar.a4', 'Set two bands across the blue binding.', small],
      ['Initial A', 'Parch.b1 Bbar.b3 Ydot.b4 Ydot.d4', 'Join the uprights with a blue bar.'],
      ['Letterpress', 'Bel.a1 Bel.d3u PYrail.a3 Pbar.c1', 'Turn the far L upside down.'],
      ['Dog Ear', 'Bring.a1 Prail.a4 Ytoe.c1r Eseed.a1', 'Lift the pair by the top left corner.', small],
      ['Foldout', 'BYbox.a1 Pbar.b1r Ytoe.c2 Bdot.e2', 'Fold top to bottom to make a spread.', H],
      ['Page Numbers', 'Bbar.a2r Ytoe.a3 Parch.c1 Pbar.c4 Bdot.e5', 'Build each numeral from separate strokes.'],
      ['Endpapers', 'Pstep.a3 Bstep.c1 Ystep.b2r Ebar.b3', 'Trim the middle line after layering.'],
      ['Blind Emboss', 'Ttoe.b2 Bwash.a1 Pwash.b3 Ybar.c2r Bdot.a5', 'The tape leaves a small bent notch.'],
      ['Gold Leaf', 'YPrail.a1 YPrail.a4u Barch.a1 Yslash.b2 Edot.a3', 'Spin the bottom ribbon half a turn.', small],
      ['First Edition', 'Bring.b2 Pbar.a2r Pbar.e2r Ywash.a1 Egem.b2 BPrail.b5', 'Punch four holes in the binding.'],
    ],
  },
  {
    name: 'Glass Garden',
    badge: '03030 03630 00300 50505 05550',
    pages: [
      ['Glass Bud', 'Bbar.c3r Ytoe.b4 Pgem.b1 Ydot.c2', 'Fill the hollow bloom with yellow.'],
      ['Sun Catcher', 'Yring.b2 Pcross.b2 Bgem.a1 Bgem.c3', 'Nest the pink cross inside the frame.'],
      ['Greenhouse', 'Bpeak.b1 Yarch.b3 Bbar.b5 Pdot.c4', 'Set the pink flower under the arch.'],
      ['Twin Tulips', 'Pgem.a1 Ybar.b3r Btoe.a4 Ydot.b2', 'A vertical fold grows a second tulip.', V],
      ['Leadlight', 'BPbox.a1 BPbox.c1r BPbox.c3u BPbox.a3l Ybox.b2', 'Turn each pane toward the next corner.', { size: 4, mask: 'a1 d1 a4 d4' }],
      ['Ivy Trellis', 'Bstep.a3 Bstep.c1 Yslash.a3r Pseed.b1 Yseed.d3', 'Grow the blue vine from bottom left.'],
      ['Glass Wings', 'BYbox.a2 Pseed.a1r Pseed.a4 Yrail.c1r Edot.b2', 'A vertical fold pairs the wings.', V],
      ['Rose Window', 'Bgem.b2 Pring.b2 Ycross.b2 Eseed.a1 Bdot.c3', 'Erase one corner before filling the center.'],
      ['Lily Pond', 'Bwave.a4 Bwave.a1r Pplus.b1 Tdot.c2 Ygem.b2', 'Protect the pink heart of the lily.'],
      ['Crystal Bloom', 'Pgem.b1 Pgem.b3 Bgem.a2 Bgem.c2 Ycross.b2 Ebar.c2r', 'Arrange four diamonds, then cut the stem.'],
    ],
  },
  {
    name: 'Tidal Atlas',
    badge: '00010 00110 01110 00010 02222',
    pages: [
      ['Ripple', 'Bwave.a1 Ywave.a2 Pseed.b2 Bdot.d2', 'Fold top to bottom to reflect the waves.', H],
      ['Low Tide', 'Ywash.a1 Bwave.a1 Prail.b2 Edot.c2', 'Mirror the shore from top to bottom.', H],
      ['Sea Glass', 'BPbox.a1 Ygem.b1 Btoe.d2 Pdot.d1', 'Mirror the glass across the waterline.', H],
      ['Harbor Lights', 'Pbar.a2 Bbar.c1r Ybox.d1 Bdot.a1 Ydot.b2', 'A horizontal fold lights both shores.', H],
      ['Windward', 'Bstep.a1 Yslash.a1 Pbar.c1r Bseed.d2r', 'Fold top to bottom. Keep the mast upright.', H],
      ['Two Currents', 'Bwave.a1 Pwave.a2u Yrail.b1r Edot.c2', 'Flip the pink wave before folding.', H],
      ['Rock Pools', 'Bring.a1 Yring.c1 Pbox.b1 Bdot.d2 Ydot.a2', 'Join both pools on the horizontal fold.', { ...H, mask: 'a1 e1 a5 e5' }],
      ['Foam Line', 'Tseed.b1 Bwash.a1 Ywave.a2 Pbar.c1 BPbox.d2r', 'Tape the foam above the fold.', H],
      ['Reef Passage', 'BYrail.a1 Parch.c1 Bwave.a2 Ebar.b2 Ydot.d2', 'Erase a channel, then relight the reef.', H],
      ['High Water', 'Ppeak.a1 Bpeak.c1 Tbar.b2 Ywash.a2 Ywave.a1 Edot.e2', 'Keep a stripe dry on each shore.', H],
    ],
  },
  {
    name: 'Neon Streets',
    badge: '00220 01212 01212 01010 44444',
    pages: [
      ['Tube Light', 'BPrail.a1 BPrail.d1r Ybar.a3 Bdot.a4', 'Bend the split light around the corner.', small],
      ['Metro Stop', 'PYbox.a1 PYbox.c1r PYbox.c3u Brail.a2r', 'Turn the blocks as the route turns.'],
      ['Night Bus', 'BPrail.a2 BPrail.b3u Ybar.b2 Bdot.b4 Bdot.d4', 'Reverse one ribbon above the wheels.'],
      ['Fire Escape', 'BYrail.a1r BYrail.c2r Pstep.a2 Pdot.e1', 'Stand two rails beside the stairs.'],
      ['Side Street', 'BPrail.a1 PYrail.b3 BYrail.c2r Eseed.b2 Ydot.d1', 'Cross two avenues with a vertical light.'],
      ['Corner Cafe', 'PYrail.a1 Barch.a2 BPbox.c3r Edot.a2 Pdot.d1', 'Trim the top corner of the blue awning.', small],
      ['Skyline', 'BPrail.a2r YPrail.c1l BPrail.e2r Ybar.b5 Pseed.b2', 'Build the center tower from the bottom up.'],
      ['Neon Rain', 'Tseed.b2 BPrail.b2r BPrail.d1l Ywave.a4 Pslash.a1', 'Protect one cell of the first sign.'],
      ['Crosswalk', 'BPrail.a1 BPrail.b3u BPrail.a5 Yrail.c2r Bseed.d1r Pseed.a3', 'Reverse the middle row of lights.'],
      ['Midnight Sign', 'BPbox.a1 YPbox.d1r BPbox.d4u YPbox.a4l Bring.b2 Edot.c2', 'Turn each sign toward the center.'],
    ],
  },
  {
    name: 'Kite Festival',
    badge: '00200 02240 02440 00200 01000',
    pages: [
      ['First Flight', 'Pgem.a1 Bgem.c1 Ydot.b2 Ydot.d2 Bseed.b4', 'Add a yellow center to each kite.'],
      ['Ribbon Tail', 'BPbox.a1 Ystep.a2r Pseed.c3 Bseed.d4', 'Trail the tail toward the bottom right.'],
      ['Crosswind', 'Bslash.a1 Bslash.c3 Pslash.a3r Pslash.c1r Ygem.b2', 'Meet four strings at the center.'],
      ['Bow Tie', 'Ppeak.a2r Bpeak.d2l Ybar.b3 Bseed.b4', 'Turn the peaks to face each other.'],
      ['Paper Swallow', 'Bpeak.a1 Pgem.a2 Ybar.c2r Bseed.a4r', 'Fold left to right to spread both wings.', V],
      ['Long String', 'Ygem.b1 Pdot.c2 Bstep.a3r Ytoe.c4 Edot.b4', 'Cut a notch in the trailing string.'],
      ['Updraft', 'Bstep.a3 Bstep.c1 PYbox.c1r Yseed.b3 Pdot.a2', 'Set a split kite on the last stair.', { mask: 'c3' }],
      ['Loop the Loop', 'Bring.b2 Tdot.c2 Pgem.b2 Yseed.a1 Yseed.d4 Bdot.c3', 'Keep the top loop blue.'],
      ['Wind Tunnel', 'Bwave.a1r Pwave.d1l Ygem.b1 BPbox.b3 Eseed.b2', 'Stand the ripples up along both edges.'],
      ['Kite Parade', 'BPbox.a1 Ygem.c1 BPbox.d4u Pstep.a3 Bslash.b2 Edot.c2', 'Reverse the last kite and snip one string.'],
    ],
  },
  {
    name: 'Patchwork',
    badge: '22011 24051 00500 15042 11022',
    pages: [
      ['First Stitch', 'Tdot.b2 Bbox.a1 Pbox.b2 Ybar.a3', 'Cover the joining corner before blue.', small],
      ['Running Stitch', 'Tseed.b1 Pwash.a1 Bwash.a3 Yslash.b2 Edot.a4', 'Leave two gaps along the top seam.', small],
      ['Pin Cushion', 'Bring.b2 Tcross.b2 Pwash.a2 Ybox.c3 Bdot.a5', 'Keep pink off the blue corners.'],
      ['Binding Tape', 'Tbar.b2 Ywash.a1 Brail.b2 Prail.a3 Ydot.c3', 'Protect the blue seam from yellow.'],
      ['Cut Cloth', 'BPbox.a1 Tgem.b2 Ywash.a2 Pbox.c3 Bbar.a4', 'Shield the diamond, then tuck in pink.', small],
      ['Ribbon Weave', 'Brail.a2 Tdot.b2 Prail.b1r Prail.d1r Yrail.b4', 'Keep blue on top at one crossing.'],
      ['Double Hem', 'Tseed.a1 Bwash.a1 Tseed.c3 Pwash.a3 Yrail.b1r', 'Reapply tape for the second band.', small],
      ['Quilt Square', 'Tdot.b2 BPbox.a1 Ygem.a1 Bbar.c2r Pseed.a4r', 'Tape a corner on both sides of the fold.', V],
      ['Satin Stitch', 'Tbar.a2 Pwash.a1 Bstep.a3 Tbar.c4 Ywash.b4 Pdot.e2', 'Use tape on opposite edges of the quilt.'],
      ['Heirloom', 'Tcross.b2 Ywash.a2 BPbox.a1 BPbox.d4u Tcross.b2 Pwash.b3', 'Mask the cross again before the last wash.'],
    ],
  },
  {
    name: 'Clockwork',
    badge: '03330 31003 31113 30003 03330',
    pages: [
      ['Clock Face', 'Bring.b2 Pbar.c1r Ybar.c3 Bdot.c3', 'Stand the minute hand straight up.'],
      ['Four Teeth', 'Pcross.a1 Pcross.c3 Bgem.b2 Ybar.b3 Edot.c3', 'Remove the hub after crossing the gears.'],
      ['Mainspring', 'Ywash.a1 Bwash.b2r Ebar.b2 Ptoe.a3 Bdot.c2', 'Cut the groove before the blue pin.'],
      ['Pendulum', 'BPrail.a1 Pbar.c2r Yplus.b3 Edot.c4 Pdot.c4', 'Erase the bob, then set a pink pin.'],
      ['Winding Key', 'Barch.a1 Pbar.b3r Ytoe.b4 Eseed.a1 Pdot.b2', 'Hollow out one side of the key.'],
      ['Twin Cogs', 'Ygem.a1 BPbox.a2 Ecross.a1 Bseed.a4 Ydot.c3', 'Carve the reflected gears before the axle.', V],
      ['Escapement', 'Bwash.a1 Pwash.a3 Estep.a2 Ybar.c2r Pdot.a4', 'Cut a staircase through the bands.', small],
      ['Minute Wheel', 'Bring.b2 Ycross.b2 Egem.b2 Pbar.b3 Bdot.c3 Ydot.c1', 'Lift the diamond before adding the hands.'],
      ['Timepiece', 'BPrail.b1r Ywave.a2 Parch.c3 Ebar.b3 Bdot.c3 Pdot.d3', 'Carve a three-cell slot for two pins.'],
      ['Striking Twelve', 'BYbox.a1 BYbox.d1r Pring.b2 Ebar.b2 Pbar.c1r Ygem.b3', 'Clear the slot before raising the hand.'],
    ],
  },
  {
    name: 'Mountain Air',
    badge: '00100 01310 13531 35553 55555',
    pages: [
      ['Foothills', 'Bpeak.a2 Ppeak.c2 Ywave.a3 Bbar.b5', 'Set two peaks on a yellow ridge.', { mask: 'a3 e3' }],
      ['Snow Line', 'Bstep.a3 Bstep.c1 Ywash.a4 Pslash.b2', 'Climb the white diagonal.', { mask: 'b4 c3 d2' }],
      ['High Pass', 'Ppeak.a1 Ypeak.c1 Bwash.a2 Ybar.b4 Pdot.c5', 'The stencil opens a path in the valley.', { mask: 'c2 c3' }],
      ['Summit Flag', 'Bpeak.b3 Ystep.a3 Prail.c1r Pbox.c1 Bwave.a4', 'Plant the flagpole behind the peak.', { mask: 'b3 d3' }],
      ['Alpine Lake', 'Bpeak.a1 Ypeak.c1 Pbar.c1r Bdot.b2 Ydot.d2', 'Reflect the peaks across the lake.', { ...H, mask: 'b1 d1 b5 d5' }],
      ['Glacier Cut', 'Bwash.b1 Pwash.a3 Eslash.b2 Ystep.a3 Bdot.b3', 'Carve a diagonal through the glacier.', { mask: 'a3 e2' }],
      ['Trail Markers', 'PYbox.a3 BPbox.c1 Bstep.b2 Yseed.b4 Pdot.e1', 'Trace the edge of the white steps.', { mask: 'a4 b3 c2 d1' }],
      ['Stone Arch', 'Barch.a2 Yrail.b1r Ppeak.a1 Tdot.b4 Bwave.a4', 'Leave the center pass open on the fold.', { ...V, mask: 'c3 c4' }],
      ['Cliff Edge', 'Tbar.b2 Pwash.a1 Bwash.b2 Ystep.a3 Eseed.c3 Ystep.c2r', 'Tape the high ledge. Trim the low one.', { mask: 'a1 e3' }],
      ['Sky Trail', 'Bpeak.b1 Pstep.a3 Pstep.c1 Ywave.a4 Ebar.b3 BPbox.b2', 'Clear the pass before the final split block.', { mask: 'b1 d1 c4' }],
    ],
  },
  {
    name: 'Star Charts',
    badge: '00400 04440 44244 04040 40004',
    pages: [
      ['North Star', 'Yplus.b2 Bgem.b2 Pdot.c3 Bseed.a1 Bseed.d4', 'Point the two blue pairs down the diagonal.'],
      ['Binary Stars', 'Ycross.a1 Pcross.c3 Bseed.a1 Bseed.d4 Edot.c3', 'Remove the point where the two stars meet.'],
      ['Satellite', 'Bgem.a2 Ygem.c2 Pbar.b3 Bdot.a1 Ydot.e5', 'Link two hollow orbits with one bar.'],
      ['Meteor Shower', 'PYrail.a1r Bslash.b1 Yslash.c2 Pseed.a4 Bdot.e1', 'Send the two streaks down to the right.', { mask: 'b1 d3' }],
      ['Eclipse', 'Pwash.a1 Bwash.a3 Ering.b2 Ygem.b2 Pdot.c3', 'Carve a frame, then light its edges.'],
      ['Cassiopeia', 'Bwave.a2 Tseed.b2 Ywave.a2 Pseed.a1 Pseed.d3r', 'Keep one point of the wave blue.'],
      ['Orbit Lines', 'Bring.a1 Pring.c3 Ycross.b2 Eseed.a1 Bseed.b4 Pdot.d1', 'Nick the first orbit before adding stars.'],
      ['Deep Field', 'BPbox.a1 Bgem.a2 Tdot.b2 Yplus.b1 Pseed.a4r Bdot.c5', 'Use a vertical fold. Tape one ray.', V],
      ['Comet Tail', 'Bstep.a3 Ystep.c1 Pcross.c1 Edot.d2 Bstep.c3r Ydot.d2', 'Erase the core before lighting it yellow.'],
      ['Milky Way', 'BPrail.a1 BPrail.b5u Ywave.a2 Pslash.a3r Bslash.c1r Eseed.b2', 'Draw the diagonal between opposite ribbons.', { mask: 'a1 e5' }],
    ],
  },
  {
    name: 'Paper Theatre',
    badge: '22222 22022 20402 20002 77777',
    pages: [
      ['Curtain Call', 'Pwash.a1r Bpeak.a1 Ybar.b3r Edot.b2 Bdot.c5', 'Mirror the curtain and trim both folds.', V],
      ['Spotlight', 'Tdot.c2 Bwash.b1 Yplus.b1 Parch.b3 Bbar.b5', 'Reserve the center for pure yellow.'],
      ['Stage Left', 'BYrail.a1r Pstep.b2 Bbox.c3 Tbar.a4 Ywash.a4', 'Keep the edge of the stage in shadow.', { mask: 'b2 c3' }],
      ['Crown Jewels', 'Ppeak.a1 Yrail.a3 Bgem.a2 Eseed.a1 Pdot.b2', 'Reflect the points around the crown.', V],
      ['String Puppet', 'BPrail.c1r Yplus.b2 Pseed.a4 Pseed.d4r Edot.c2 Ydot.c2', 'Trim the face before replacing the light.'],
      ['Painted Flats', 'Tbox.b2 Ywash.a1 Parch.a2 BPbox.c2 Bbar.b4 Eseed.c3', 'Shield the opening behind the arch.', small],
      ['Balcony', 'Bring.a1 Pbar.b3 Tseed.a1 Ywash.a1 Bdot.d1 Pdot.e2', 'Double the balcony across the middle.', H],
      ['Shadow Play', 'Bwash.a2 Pwash.a3 Epeak.b2 Yarch.b2 Bbar.b5 Bbar.c3r', 'Cut out the roof before the yellow arch.', { mask: 'a2 d4' }],
      ['Trapdoor', 'BPbox.a1 BPbox.d1r Tbar.b2 Ywash.a2 Ering.b3 Pbar.b5', 'Shield one edge, then carve the trapdoor.'],
      ['Standing Ovation', 'PYrail.a1r Barch.a2 Tdot.b2 Ywave.a2 Eseed.a4 Pbar.b5', 'A vertical fold pairs the boxes and lights.', V],
    ],
  },
  {
    name: 'Coral Kingdom',
    badge: '02002 02022 22220 00200 11111',
    pages: [
      ['Sea Fan', 'Ptee.b1 Bbar.c2r Ytoe.a2 Ytoe.d2r Bwave.a4', 'Fan out the small corners above the sea.'],
      ['Shell Spiral', 'Bring.b2 Ytoe.b2 Pgem.a1 Eseed.c3 Bdot.c3', 'Erase a pair before setting the pearl.'],
      ['Lionfish', 'PYbox.a1 PYbox.b2r Bwave.a2 Pseed.d1r Edot.b2', 'Mirror the fins from top to bottom.', H],
      ['Coral Fork', 'Pbar.b3r Ptoe.a2 Bgem.a3 Ybar.b2 Edot.c2', 'Join two reflected branches, then trim.', V],
      ['Seahorse', 'Bstep.b1 Ybox.c1 Ptoe.b4 Bseed.b3r Edot.c1 Pdot.c1', 'Cut a tiny eye out of the yellow.'],
      ['Tide Garden', 'Bwave.a4 Tseed.b3 Ystep.a3 Pplus.a1 Bdot.c3', 'Grow the reflected flowers over the tide.', V],
      ['Blue Lagoon', 'BYrail.a2 YPrail.b4u Bring.b2 Ebar.b3 Pseed.a1 Ydot.c3', 'Cut the lagoon across the blue frame.', { mask: 'a2 e4' }],
      ['Jelly Bloom', 'Parch.b1 BPrail.a3 Ywave.a4 Bseed.b2 Tdot.c4 Pbar.c3r', 'Save one gap in the center tendril.'],
      ['Diving Bell', 'Tgem.b1 Bwash.a1 PYbox.c2 Barch.b3 Ebar.b4 Yseed.a4', 'Tape the glass before flooding the top.', { mask: 'a1 d1' }],
      ['Reef at Dawn', 'Ypeak.a1 Pstep.a3 BPbox.a2 Eseed.a3 Tdot.b4 Bwave.a4', 'Mirror the reef. Tape the edge of the tide.', V],
    ],
  },
  {
    name: 'Kaleidoscope',
    badge: '30103 02320 13431 02320 30103',
    pages: [
      ['Turning Glass', 'BPbox.a1 BPbox.a4l Ygem.b2 Pseed.b1r Bseed.b4', 'Mirror left to right. Turn the lower panes.', V],
      ['Six Petals', 'Pgem.a1 Pgem.c1 Ycross.b1 Bdot.c2 Bseed.a1r', 'Fold the flowers across the horizon.', H],
      ['Twin Prisms', 'BYrail.a1r Pstep.a1 Ygem.a3 Eseed.b2 Bdot.c3', 'Pair the prisms with a vertical fold.', { ...V, mask: 'b1 d1' }],
      ['Broken Mirror', 'Tseed.b1 Pwash.a1 BYbox.c2 Eslash.a1 Bdot.d1', 'A horizontal fold doubles the carved line.', H],
      ['Turning Wheel', 'BPrail.a1 BPrail.b5u BPrail.a2l BPrail.e1r Ycross.a1 Edot.c3', 'Chase the split colors around the rim.'],
      ['Fire Opal', 'Ygem.a1 BPbox.b2 Ebar.a3 Ppeak.a3 Bdot.c1 Yseed.a4r', 'Reflect side to side. Cut before the peak.', V],
      ['Color Tunnel', 'Bring.a1 Tcross.b1 Ywash.b1 Pgem.c1 Bdot.b2 Pdot.a3', 'Tape the pinholes above the fold.', { ...H, mask: 'c1 c5' }],
      ['Mosaic Sky', 'BPbox.a1 YPbox.b2r Estep.a1r Bseed.a3 Ygem.b3 Pdot.c1', 'Cut the mirrored steps before the gems.', V],
      ['Hidden Star', 'Tdot.c2 Bwave.a1 Ycross.b1 Pwave.a2 Eseed.a1 Ydot.b2', 'A top-to-bottom fold doubles the star.', H],
      ['Hall of Mirrors', 'PYrail.a1r Bgem.a2 Tseed.b2 Pwash.a2 Ebar.b4 Ypeak.a4', 'Fold left to right. Mask before the wash.', { ...V, mask: 'c1 c5' }],
    ],
  },
  {
    name: 'Grand Exhibition',
    badge: '44444 46464 04440 00400 07770',
    pages: [
      ['Opening Night', 'Barch.b2 PYrail.a1 Bseed.a4 Pseed.d4 Edot.c2 Ydot.c2', 'Carve space for a golden light.'],
      ['Ink and Air', 'Tseed.b2 Bwash.a2 Pstep.c1 Ywave.a4 Ebar.b3 Bdot.c3', 'Reserve a diagonal, then cut across it.'],
      ['Museum Steps', 'Bstep.a3 Ystep.c1 Parch.b1 Tdot.c4 PYrail.b4 Edot.c1', 'Tape a gap in the lower ribbon.', { mask: 'b2 d2' }],
      ['Private View', 'BPbox.a1 Ygem.b1 Tdot.d2 Pwash.b2 Eseed.a1 Bdot.e2', 'Reflect the gallery from top to bottom.', H],
      ['Gold Frame', 'Yring.a1 Yring.c3 BPbox.b2 BPbox.c3u Ebar.b3 Pdot.c3', 'Cut across the split blocks. Add one pin.'],
      ['Night Garden', 'Bwave.a4 Pgem.a1 Tdot.b2 Yrail.b1r Eseed.a3 Bdot.c3', 'A vertical fold doubles the flowers.', { ...V, mask: 'a5 e5' }],
      ['Final Proof', 'Tcross.b2 BYrail.b2 BPrail.a4 Pstep.a3 Egem.b2 Ydot.c3', 'Mask the first ribbon, then carve a gem.'],
      ['Artists’ Row', 'BPrail.a1r YPrail.c1l BPrail.e1r Tseed.b2 Bwave.a2 Ybar.b5', 'Protect one crossing in the blue wave.', { mask: 'a1 e1' }],
      ['Encore', 'Barch.a2 PYbox.a1 Ebar.b3 Tdot.b3 Ywave.a3 Pdot.c5', 'Cut into the arches on the vertical fold.', V],
      ['Golden Crown', 'Ybar.a1r Ybar.c1r Tdot.c2 Pbar.a2 Yrail.a3 Bbar.b4 Ybar.b5', 'Fold left to right. Shield the center jewel.', V],
    ],
  },
];

export const chapters = designs.map((chapter) => ({ ...chapter, badge: chapter.badge.replaceAll(' ', '') }));
export const TOTAL_HANDCRAFTED_POSTERS = chapters.length * PAGES_PER_CHAPTER;

export function chapterFor(page: number): Chapter | undefined {
  return chapters[Math.floor((page - 1) / PAGES_PER_CHAPTER)];
}
