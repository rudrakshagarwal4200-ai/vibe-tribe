import type { ShowcaseRoomId } from './showcase.ts';

export interface ShowcaseExhibitState {
  label: string;
  title: string;
  body: string;
  readout: string;
  accent: string;
}

export interface ShowcaseExhibit {
  eyebrow: string;
  title: string;
  intro: string;
  states: readonly [ShowcaseExhibitState, ShowcaseExhibitState, ShowcaseExhibitState];
}

// Original, local examples of the projects on the event roster. Nothing here is a live feed,
// a real customer record, or a promise to make a booking, publish a site or place an order.
export const SHOWCASE_EXHIBITS: Readonly<Record<ShowcaseRoomId, ShowcaseExhibit>> = {
  colateral: {
    eyebrow: 'Canvas atelier',
    title: 'Build an island trail',
    intro: 'Make a tiny map tool from three pins on a shared canvas.',
    states: [
      {
        label: 'Pin',
        title: 'Place three stops',
        body: 'A dock, a garden and a lookout each get a pin on the blank canvas.',
        readout: '3 map pins',
        accent: '#8ed6c7',
      },
      {
        label: 'Connect',
        title: 'Draw the route',
        body: 'Two paths join the dock to the garden and the garden to the lookout.',
        readout: '2 connecting paths',
        accent: '#94cce4',
      },
      {
        label: 'Play',
        title: 'Follow the trail',
        body: 'The finished route starts at the dock and ends above the water.',
        readout: 'Dock → Garden → Lookout',
        accent: '#f1c577',
      },
    ],
  },
  breezedeploy: {
    eyebrow: 'Deployment lab',
    title: 'From chat to a site',
    intro: 'Follow a sample island guide from its first page to a site preview.',
    states: [
      {
        label: 'Source',
        title: 'Start with a page',
        body: 'The sample project contains a map, a ferry timetable and a home page.',
        readout: 'Source · Island Guide',
        accent: '#99d2c3',
      },
      {
        label: 'Build',
        title: 'Assemble the guide',
        body: 'The build bundles the page, its styles and the map image together.',
        readout: 'Build · Page + style + map',
        accent: '#f1c780',
      },
      {
        label: 'Preview',
        title: 'Welcome ashore',
        body: 'The guide opens on the ferry map with its timetable just below.',
        readout: 'Local site preview',
        accent: '#b0d497',
      },
    ],
  },
  tommyyipxyz: {
    eyebrow: 'Broadcast studio',
    title: 'Take the director’s seat',
    intro: 'Cut between three camera views of a sample AI building show.',
    states: [
      {
        label: 'Desk',
        title: 'On the studio floor',
        body: 'The wide shot frames the presenter introducing a sketch for an island map.',
        readout: 'Camera 1 · Wide shot',
        accent: '#eea8a0',
      },
      {
        label: 'Screen',
        title: 'Cut to the build',
        body: 'The screen feed fills the frame so the audience can see the map taking shape.',
        readout: 'Camera 2 · Screen feed',
        accent: '#a8c9d1',
      },
      {
        label: 'Overhead',
        title: 'Show the sketch',
        body: 'The desk camera looks down on the paper plan used to build the map.',
        readout: 'Camera 3 · Top view',
        accent: '#e4be88',
      },
    ],
  },
  vital: {
    eyebrow: 'Training journal',
    title: 'A day at the gym',
    intro: 'Look through the training, water and food entries for one sample day.',
    states: [
      {
        label: 'Training',
        title: 'Morning strength set',
        body: 'The journal records three sets of eight goblet squats.',
        readout: '3 sets × 8 reps',
        accent: '#b2d788',
      },
      {
        label: 'Water',
        title: 'Water journal',
        body: 'One 250 mL glass before training and one after add up to half a litre.',
        readout: '250 + 250 = 500 mL',
        accent: '#8fd3da',
      },
      {
        label: 'Food',
        title: 'Meals in the journal',
        body: 'The lunch entry pairs a rice and bean bowl with sliced orange.',
        readout: '12:30 · Lunch',
        accent: '#efc17e',
      },
    ],
  },
  dollarvibeclub: {
    eyebrow: 'Club noticeboard',
    title: 'Set the club table',
    intro: 'Choose a gathering to see how the clubhouse can be used.',
    states: [
      {
        label: 'Demo night',
        title: 'Show and tell',
        body: 'Put a prototype on the shared table and give each maker a turn to show it.',
        readout: 'Table setup · Demo circle',
        accent: '#edc181',
      },
      {
        label: 'Co-work',
        title: 'Pull up a chair',
        body: 'Pair the chairs and leave room for two people to build side by side.',
        readout: 'Table setup · Work pairs',
        accent: '#9ac5ac',
      },
      {
        label: 'Feedback',
        title: 'Trade field notes',
        body: 'Each visitor leaves one thing they liked and one question for the maker.',
        readout: 'Table setup · Feedback cards',
        accent: '#dfabac',
      },
    ],
  },
  'b2g-pomodoro': {
    eyebrow: 'Focus retreat',
    title: 'A window for focus',
    intro: 'Pick the painted view beside the study timer.',
    states: [
      {
        label: 'Dawn',
        title: 'First light',
        body: 'A pale sun rises over the water while the desk is still in shadow.',
        readout: 'Scene 1 · Morning',
        accent: '#edbf94',
      },
      {
        label: 'Noon',
        title: 'The midday shore',
        body: 'The sun climbs above the ridge and the sea turns a bright blue.',
        readout: 'Scene 2 · Midday',
        accent: '#9fcdd2',
      },
      {
        label: 'Dusk',
        title: 'Last light',
        body: 'The hills turn violet as the sun settles beyond the study window.',
        readout: 'Scene 3 · Evening',
        accent: '#c2a8d5',
      },
    ],
  },
  novafront: {
    eyebrow: 'Portfolio gallery',
    title: 'Meet Tide Studio',
    intro: 'Tour a sample freelancer’s page from their first print to a booking enquiry.',
    states: [
      {
        label: 'Portfolio',
        title: 'Harbour in ink',
        body: 'The featured print uses two colours to turn the harbour skyline into a poster.',
        readout: 'Selected work · Art print',
        accent: '#c7b0da',
      },
      {
        label: 'Services',
        title: 'Commission a print',
        body: 'The studio offers a sketch, one colour proof and a finished print design.',
        readout: 'Sample service · Illustration',
        accent: '#a7ccbc',
      },
      {
        label: 'Booking',
        title: 'Plan a first call',
        body: 'The sample enquiry asks what you need, the print size and your deadline.',
        readout: 'Enquiry preview',
        accent: '#edba9b',
      },
    ],
  },
  'hey-quad': {
    eyebrow: 'Phone exchange',
    title: 'Follow a missed call',
    intro: 'Trace a sample bicycle repair call from the phone to the team inbox.',
    states: [
      {
        label: 'Caller',
        title: 'The workshop rings',
        body: '“Can you fix a flat tyre this afternoon?” The mechanic is with a customer.',
        readout: 'Line 1 · Incoming call',
        accent: '#9bcbdf',
      },
      {
        label: 'Reception',
        title: 'Pick up the details',
        body: 'The AI receptionist notes the flat tyre and the requested afternoon visit.',
        readout: 'Reception · Repair request',
        accent: '#9aced0',
      },
      {
        label: 'Inbox',
        title: 'Hand it to the team',
        body: 'The repair team gets the request in its shared inbox and can call back.',
        readout: 'Shared inbox · Follow up',
        accent: '#edc88b',
      },
    ],
  },
  yiplabs: {
    eyebrow: 'Web design bench',
    title: 'Dress the shop window',
    intro: 'Compare three original small-business storefronts on the design bench.',
    states: [
      {
        label: 'Bakery',
        title: 'Daily Crumb',
        body: 'Today’s loaf is sourdough. A warm shop window puts the bake list first.',
        readout: 'Bread counter · Today’s bake',
        accent: '#edbf87',
      },
      {
        label: 'Florist',
        title: 'Fern & Stem',
        body: 'A cut-flower shop groups seasonal bunches by colour for easy browsing.',
        readout: 'Flower shop · Fresh stems',
        accent: '#a6c39c',
      },
      {
        label: 'Ceramics',
        title: 'Kiln No. 3',
        body: 'A spare gallery gives each handmade cup space beside its clay and glaze notes.',
        readout: 'Pottery shop · Studio pieces',
        accent: '#d3a6bf',
      },
    ],
  },
  vestige: {
    eyebrow: 'Reading archive',
    title: 'A thread through Crete',
    intro: 'Follow a real place and a Greek myth, then turn to the ancient account.',
    states: [
      {
        label: 'Palace',
        title: 'Knossos, Crete',
        body: 'The palace at Knossos had courtyards, storerooms and painted walls.',
        readout: 'Place · Bronze Age Crete',
        accent: '#d8b784',
      },
      {
        label: 'Legend',
        title: 'Ariadne’s thread',
        body: 'In the myth, Theseus unwinds a thread so he can retrace his way out of the maze.',
        readout: 'Myth · The labyrinth',
        accent: '#eab69c',
      },
      {
        label: 'Source',
        title: 'Open the old account',
        body: 'The Epitome tells how Ariadne gave Theseus his thread. It is a telling of the myth.',
        readout: 'Apollodorus · Epitome 1.8–9',
        accent: '#c9c99a',
      },
    ],
  },
};
