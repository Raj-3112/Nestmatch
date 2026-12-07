// Mock data for the NestMatch prototype (London). Every listing, landlord and price is invented.
// Area rents, council tax and fares are illustrative estimates, not live market data.

export const CITY = 'London';

export const KIND = {
  studio: 'studio',
  one: '1-bed flat',
  two: '2-bed flat',
  room: 'room in a shared house',
};

export const DESTINATIONS = {
  city: 'The City (Bank)',
  wharf: 'Canary Wharf',
  kx: "King's Cross",
  none: 'I work or study from home',
};

export const DEST_SHORT = { city: 'Bank', wharf: 'Canary Wharf', kx: "King's Cross", none: '' };

export const MODES = { public: 'Tube, rail or bus', cycle: 'Cycle', walk: 'Walk' };

export const PRIORITIES = {
  quiet: 'Quiet street',
  green: 'Parks and green space',
  nightlife: 'Bars and nightlife',
  shops: 'Supermarket nearby',
  gym: 'Gym nearby',
  lighting: 'Well-lit route home',
  parking: 'Parking space',
  broadband: 'Full-fibre broadband',
};

export const MONTHS = ['Jan 2027', 'Feb 2027', 'Mar 2027', 'Apr 2027'];

// Monthly energy estimate by EPC band for a 1-bed, before the size factor.
export const ENERGY = { A: 55, B: 65, C: 80, D: 100, E: 130, F: 160 };
export const SIZE = { studio: 0.8, one: 1, two: 1.35, room: 0.5 };
// Illustrative annual council tax by band (London borough average).
export const COUNCIL_BAND = { A: 1250, B: 1460, C: 1670, D: 1880, E: 2300 };

// Mock TfL-style fares: pay-as-you-go single, capped at a monthly Travelcard price by zone.
export const FARES = {
  public: { perTrip: 2.9, caps: { 1: 170, 2: 170, 3: 200, 4: 245 }, label: 'Tube fares (mock £2.90 single, capped at a monthly Travelcard)' },
  cycle: { perTrip: 0, caps: {}, label: 'no fares' },
  walk: { perTrip: 0, caps: {}, label: 'no fares' },
};

// Public transport minutes from each area to each destination, Travelcard zone and typical rents.
export const AREAS = {
  Shoreditch: { zone: 1, commute: { city: 10, wharf: 22, kx: 15 }, avg: { studio: 1700, one: 2100, two: 2850, room: 1100 }, tags: ['nightlife', 'shops', 'gym', 'broadband'] },
  Islington: { zone: 1, commute: { city: 12, wharf: 26, kx: 6 }, avg: { studio: 1650, one: 2050, two: 2750, room: 1050 }, tags: ['shops', 'gym', 'nightlife', 'lighting'] },
  Clapham: { zone: 2, commute: { city: 20, wharf: 30, kx: 22 }, avg: { studio: 1500, one: 1900, two: 2500, room: 980 }, tags: ['green', 'shops', 'gym', 'nightlife'] },
  Brixton: { zone: 2, commute: { city: 22, wharf: 28, kx: 18 }, avg: { studio: 1400, one: 1750, two: 2350, room: 920 }, tags: ['nightlife', 'shops', 'green'] },
  Peckham: { zone: 2, commute: { city: 25, wharf: 24, kx: 30 }, avg: { studio: 1300, one: 1650, two: 2200, room: 880 }, tags: ['nightlife', 'shops', 'green'] },
  'Canada Water': { zone: 2, commute: { city: 15, wharf: 6, kx: 25 }, avg: { studio: 1550, one: 2000, two: 2600, room: 1000 }, tags: ['shops', 'gym', 'green', 'broadband'] },
  Stratford: { zone: 3, commute: { city: 15, wharf: 12, kx: 18 }, avg: { studio: 1400, one: 1800, two: 2350, room: 950 }, tags: ['shops', 'gym', 'green', 'broadband'] },
  Greenwich: { zone: 2, commute: { city: 25, wharf: 10, kx: 35 }, avg: { studio: 1400, one: 1750, two: 2300, room: 900 }, tags: ['green', 'quiet', 'lighting'] },
  Walthamstow: { zone: 3, commute: { city: 28, wharf: 35, kx: 18 }, avg: { studio: 1250, one: 1600, two: 2100, room: 850 }, tags: ['green', 'quiet', 'shops'] },
  Wembley: { zone: 4, commute: { city: 38, wharf: 45, kx: 25 }, avg: { studio: 1150, one: 1500, two: 1950, room: 800 }, tags: ['quiet', 'parking', 'shops'] },
};

const base = {
  bills: false, furnished: true, pets: false, stepFree: false, ownBath: true, parking: false,
  verified: true, scheme: 'DPS', holdingWeeks: 1, payBeforeViewing: false, offPlatform: false,
  reports: 0, tags: [], policyBlock: null, avail: 0, img: null,
};

// Generated, illustrative photos. Most are shared across listings by home type, each with its own crop;
// the Brixton room has its own so the two shared-house rooms can be compared side by side.
const PHOTO = {
  studio: 'assets/img/listings/studio.jpg',
  period: 'assets/img/listings/period.jpg',
  room: 'assets/img/listings/room.jpg',
  newbuild: 'assets/img/listings/newbuild.jpg',
  brixtonRoom: 'assets/img/listings/brixton-room.jpg',
};
// Listings that share a photo alternate between the original and a mirrored version, with different crops.
const MIRRORED = new Set(['nm-104', 'nm-105', 'nm-110', 'nm-111', 'nm-112', 'nm-115', 'nm-116', 'nm-118', 'nm-121', 'nm-124', 'nm-127', 'nm-128', 'nm-129', 'nm-131']);
const L = (o) => ({ ...base, ...o, img: o.img === null ? null : PHOTO[o.photo], crop: o.crop || '50% 50%', flip: MIRRORED.has(o.id) });

export const LISTINGS = [
  L({ id: 'nm-101', photo: 'studio', crop: '50% 50%', title: 'Studio flat, Shoreditch', area: 'Shoreditch', kind: 'studio', rent: 1550, epc: 'C', stepFree: true, band: 'B', landlord: 'Old Street Lettings', scheme: 'TDS', tags: ['gym'], blurb: 'Fourth-floor studio with lift and exposed brick, five minutes from Old Street.' }),
  L({ id: 'nm-102', photo: 'period', crop: '50% 50%', title: '1-bed Georgian conversion, Islington', area: 'Islington', kind: 'one', rent: 2050, epc: 'C', pets: true, band: 'C', landlord: 'Angel Homes', avail: 1, blurb: 'High ceilings and sash windows near Upper Street. Cats welcome.' }),
  L({ id: 'nm-103', photo: 'room', crop: '50% 50%', title: 'Room in a 4-bed house share, Stratford', area: 'Stratford', kind: 'room', rent: 950, bills: true, epc: 'C', ownBath: false, band: 'C', landlord: 'Private landlord (verified)', scheme: 'mydeposits', blurb: 'Bills included. Shared kitchen and bathroom with three young professionals.' }),
  L({ id: 'nm-104', photo: 'period', crop: '15% 50%', title: '1-bed flat above shops, Clapham High Street', area: 'Clapham', kind: 'one', rent: 1850, furnished: false, pets: true, epc: 'C', band: 'C', landlord: 'Private landlord (verified)', blurb: 'First floor, no lift. Two minutes from Clapham Common.' }),
  L({ id: 'nm-105', photo: 'studio', crop: '85% 40%', title: 'Warehouse studio, Peckham', area: 'Peckham', kind: 'studio', rent: 1350, epc: 'D', band: 'B', landlord: 'Rye Lane Living', blurb: 'Open-plan studio in a converted print works near Peckham Rye.' }),
  L({ id: 'nm-106', photo: 'newbuild', crop: '50% 50%', title: '2-bed flat with balcony, Canada Water', area: 'Canada Water', kind: 'two', rent: 2600, epc: 'B', stepFree: true, band: 'D', landlord: 'Dockside Residential', tags: ['parking'], blurb: 'New-build flat with a dock-view balcony, one stop from Canary Wharf.' }),
  L({ id: 'nm-107', photo: 'period', crop: '85% 50%', title: '1-bed Victorian conversion, Walthamstow', area: 'Walthamstow', kind: 'one', rent: 1550, pets: true, epc: 'E', band: 'B', landlord: 'Private landlord', verified: false, blurb: 'Top-floor flat in a Victorian terrace near the Village.' }),
  L({ id: 'nm-108', photo: 'studio', crop: '20% 60%', title: 'Bright 1-bed, Shoreditch (great price)', area: 'Shoreditch', kind: 'one', rent: 1100, epc: 'C', stepFree: true, band: 'B', landlord: 'Private owner', verified: false, scheme: null, holdingWeeks: 2, payBeforeViewing: true, offPlatform: true, reports: 2, blurb: 'Owner abroad. Pay holding deposit to secure, keys posted to you.' }),
  L({ id: 'nm-109', photo: 'brixtonRoom', crop: '50% 50%', title: 'Room in a professional share, Brixton', area: 'Brixton', kind: 'room', rent: 1050, bills: true, epc: 'C', band: 'B', landlord: 'Brixton Shares', blurb: 'Double room with ensuite in a quiet four-person house off Acre Lane.' }),
  L({ id: 'nm-110', photo: 'period', crop: '35% 80%', title: '1-bed garden flat, Greenwich', area: 'Greenwich', kind: 'one', rent: 1650, furnished: false, pets: true, epc: 'C', stepFree: true, band: 'C', landlord: 'Maritime Lettings', tags: ['parking'], blurb: 'Ground-floor flat with its own garden, ten minutes from Greenwich Park.' }),
  L({ id: 'nm-111', photo: 'studio', crop: '65% 70%', title: 'Studio near the high street, Wembley', area: 'Wembley', kind: 'studio', rent: 1250, epc: 'C', band: 'B', landlord: 'Northwest Lets', holdingWeeks: 2, blurb: 'Compact studio with parking, five minutes from Wembley Park station.' }),
  L({ id: 'nm-112', photo: 'newbuild', crop: '15% 60%', title: '2-bed terrace, Walthamstow', area: 'Walthamstow', kind: 'two', rent: 2300, furnished: false, pets: true, epc: 'D', band: 'C', landlord: 'Private landlord (verified)', avail: 2, blurb: 'Two-bed terraced house with a yard. Suits a couple or two friends.' }),
  L({ id: 'nm-113', photo: 'newbuild', crop: '85% 40%', title: 'Penthouse 1-bed, Canada Water', area: 'Canada Water', kind: 'one', rent: 2950, epc: 'B', stepFree: true, band: 'D', landlord: 'Dockside Residential', tags: ['gym', 'parking'], blurb: 'Top-floor apartment with roof terrace, concierge and residents’ gym.' }),
  // Added so every filter (deal-breakers, priorities, budgets, household, areas) has at least 3 homes.
  L({ id: 'nm-115', photo: 'newbuild', crop: '30% 50%', title: 'Co-living studio with bills included, Shoreditch', area: 'Shoreditch', kind: 'studio', rent: 1750, bills: true, epc: 'B', stepFree: true, band: 'B', landlord: 'Hoxton Living', scheme: 'TDS', tags: ['gym', 'lighting'], blurb: 'All-inclusive studio with a residents’ gym and co-working lounge.' }),
  L({ id: 'nm-116', photo: 'brixtonRoom', crop: '30% 50%', title: 'Room with ensuite in a warehouse share, Shoreditch', area: 'Shoreditch', kind: 'room', rent: 1050, bills: true, epc: 'C', band: 'B', landlord: 'Old Street Lettings', blurb: 'Double room with its own shower room in a five-person warehouse flat.' }),
  L({ id: 'nm-117', photo: 'period', crop: '60% 70%', title: '2-bed garden-level flat, Islington', area: 'Islington', kind: 'two', rent: 2650, pets: true, epc: 'C', stepFree: true, band: 'C', landlord: 'Angel Homes', tags: ['parking'], avail: 1, blurb: 'Lower-ground flat with a private patio, five minutes from Highbury Fields.' }),
  L({ id: 'nm-118', photo: 'room', crop: '25% 50%', title: 'Room in a Georgian house share, Islington', area: 'Islington', kind: 'room', rent: 980, bills: true, epc: 'D', ownBath: false, band: 'C', landlord: 'Private landlord (verified)', scheme: 'mydeposits', blurb: 'Bright single room in a three-person house near Angel. Bills included.' }),
  L({ id: 'nm-119', photo: 'period', crop: '75% 40%', title: '1-bed with bills included, Clapham North', area: 'Clapham', kind: 'one', rent: 1950, bills: true, pets: true, epc: 'C', band: 'C', landlord: 'Common Ground Lets', blurb: 'One-bed flat with energy, water and broadband included. Small pets welcome.' }),
  L({ id: 'nm-120', photo: 'brixtonRoom', crop: '70% 50%', title: 'Room with ensuite near Clapham Common', area: 'Clapham', kind: 'room', rent: 1020, bills: true, epc: 'B', band: 'C', landlord: 'Common Ground Lets', blurb: 'Double room with ensuite in a newly refurbished four-person house.' }),
  L({ id: 'nm-121', photo: 'period', crop: '20% 40%', title: '2-bed flat above the market, Brixton', area: 'Brixton', kind: 'two', rent: 2150, pets: true, epc: 'C', band: 'B', landlord: 'Brixton Shares', blurb: 'Two-bed flat over Brixton Village. Suits sharers or a couple with a dog.' }),
  L({ id: 'nm-122', photo: 'studio', crop: '40% 60%', title: 'Studio with bills included, Brixton', area: 'Brixton', kind: 'studio', rent: 1450, bills: true, epc: 'C', stepFree: true, band: 'B', landlord: 'Acre Lane Residential', tags: ['broadband', 'lighting'], blurb: 'Ground-floor studio with full-fibre broadband and every bill included.' }),
  L({ id: 'nm-123', photo: 'room', crop: '35% 60%', title: 'Room in a creative house share, Peckham', area: 'Peckham', kind: 'room', rent: 820, bills: true, epc: 'C', ownBath: false, band: 'B', landlord: 'Rye Lane Living', blurb: 'Single room in a four-person house of artists and designers. Bills included.' }),
  L({ id: 'nm-124', photo: 'newbuild', crop: '60% 50%', title: '1-bed flat with balcony, Peckham', area: 'Peckham', kind: 'one', rent: 1600, pets: true, epc: 'B', stepFree: true, band: 'B', landlord: 'Peckham Rye Homes', tags: ['lighting', 'parking'], blurb: 'New-build one-bed with a south-facing balcony and an allocated parking space.' }),
  L({ id: 'nm-125', photo: 'brixtonRoom', crop: '50% 30%', title: 'Room with ensuite in a riverside share, Canada Water', area: 'Canada Water', kind: 'room', rent: 1100, bills: true, epc: 'B', stepFree: true, band: 'C', landlord: 'Dockside Residential', tags: ['lighting'], blurb: 'Ensuite double in a three-person flat by Greenland Dock, lift to every floor.' }),
  L({ id: 'nm-126', photo: 'newbuild', crop: '40% 40%', title: 'Studio in a new-build tower, Stratford', area: 'Stratford', kind: 'studio', rent: 1400, bills: true, epc: 'A', stepFree: true, band: 'C', landlord: 'East Village Lets', tags: ['lighting', 'parking'], blurb: 'Eighteenth-floor studio with concierge, bills included and a parking space.' }),
  L({ id: 'nm-127', photo: 'newbuild', crop: '75% 60%', title: '2-bed flat near the Olympic Park, Stratford', area: 'Stratford', kind: 'two', rent: 2200, pets: true, epc: 'B', stepFree: true, band: 'C', landlord: 'East Village Lets', tags: ['parking'], avail: 1, blurb: 'Two-bed, two-bath flat a short walk from Queen Elizabeth Olympic Park.' }),
  L({ id: 'nm-128', photo: 'room', crop: '60% 40%', title: 'Room with ensuite in a family house, Greenwich', area: 'Greenwich', kind: 'room', rent: 860, bills: true, epc: 'C', band: 'B', landlord: 'Maritime Lettings', blurb: 'Lodger room with its own shower room in a quiet family home near the park.' }),
  L({ id: 'nm-129', photo: 'studio', crop: '25% 40%', title: 'Studio near the Cutty Sark, Greenwich', area: 'Greenwich', kind: 'studio', rent: 1300, pets: true, epc: 'C', band: 'B', landlord: 'Maritime Lettings', avail: 2, blurb: 'Furnished studio two minutes from the Cutty Sark. Cats welcome.' }),
  L({ id: 'nm-130', photo: 'room', crop: '45% 70%', title: 'Room in a quiet house share, Walthamstow', area: 'Walthamstow', kind: 'room', rent: 760, bills: true, epc: 'C', ownBath: false, band: 'B', landlord: 'Private landlord (verified)', blurb: 'Single room in a calm three-person house near Lloyd Park. Bills included.' }),
  L({ id: 'nm-131', photo: 'brixtonRoom', crop: '40% 60%', title: 'Room with ensuite near Wembley Park', area: 'Wembley', kind: 'room', rent: 740, bills: true, epc: 'B', stepFree: true, band: 'B', landlord: 'Northwest Lets', tags: ['parking', 'lighting'], blurb: 'Ensuite double in a new-build flat share with lift access and parking.' }),
  L({ id: 'nm-132', photo: 'newbuild', crop: '20% 50%', title: '2-bed flat with parking, Wembley', area: 'Wembley', kind: 'two', rent: 1750, furnished: false, pets: true, epc: 'C', stepFree: true, band: 'C', landlord: 'Northwest Lets', tags: ['parking'], avail: 3, blurb: 'Unfurnished two-bed with an allocated space, close to Wembley Park station.' }),
  L({ id: 'nm-114', title: '1-bed flat, Brixton', area: 'Brixton', kind: 'one', rent: 1600, epc: 'C', band: 'B', landlord: 'Private landlord', img: null, policyBlock: 'Listing said "No DSS". Refusing renters because they receive benefits is unlawful discrimination, so NestMatch removed it.', blurb: 'No DSS.' }),
];

// Shared with core/property.js, which builds properties added from the admin page.
export { base as LISTING_DEFAULTS, PHOTO };
