// The buildings Optimum Sim adds. To add one: an entry here, a drawing with the same name in models.js, and a place in
// TABS in main.js. The simulation sees each as one of its own tiles; what makes it special is worked out from this list.
//   sim: 'homes' (people), 'shops' or 'work' (jobs) or nothing. size: squares along each side (2 to 6, 8 or 10). fx: what it does to the squares within r of it.
//   happy, health, edu: city-wide. upkeep: £ a year. power: how many squares it can light (a coal station does 700).
import { Tile } from './micro/Tile.js';
const home = (level, rich) => Tile.RZB + (rich * 4 + level - 1) * 9, shop = (level, rich) => Tile.CZB + (rich * 5 + level - 1) * 9;
export const CIVIC = 960, BIG = 800;
// buildings of other sizes: the tile at their centre, and the one that fills the rest
export const SIZED = { 2: 975, 5: 976, 6: 977, 8: 978, 10: 979 }, FILL = 970;
export const EXTRAS = {
  cottage: { name: 'Cottages', cost: 250, sim: 'homes', people: 10, tile: home(1, 2), area: true, fx: { r: 4, land: 8 }, help: 'Three cosy thatched cottages.' },
  terrace: { name: 'Terraced houses', cost: 450, sim: 'homes', people: 22, tile: home(2, 1), area: true, help: 'Two rows of brick houses.' },
  villa: { name: 'Villas', cost: 1200, sim: 'homes', people: 8, tile: home(1, 3), area: true, fx: { r: 5, land: 25 }, help: 'Big houses with pools. Makes the area worth more.' },
  eco: { name: 'Eco homes', cost: 900, sim: 'homes', people: 16, tile: home(2, 3), area: true, power: 12, fx: { r: 4, land: 8, pollution: -15 }, help: 'Solar roofs that make more power than they use.' },
  flats: { name: 'Flats', cost: 1000, sim: 'homes', people: 40, tile: home(3, 1), area: true, help: 'A mid-rise block with balconies.' },
  tower: { name: 'Tower block', cost: 2200, sim: 'homes', people: 75, tile: home(4, 1), help: 'Two tall towers. Lots of people in a small space.' },
  skyscraper: { name: 'Skyscraper', cost: 6000, sim: 'homes', people: 160, tile: home(4, 3), upkeep: 60, fx: { r: 5, land: 20 }, help: 'Luxury flats right up in the clouds.' },

  cafe: { name: 'Café', cost: 300, sim: 'shops', jobs: 1, tile: shop(1, 2), happy: 0.4, fx: { r: 5, land: 10 }, help: 'Tables outside and good coffee.' },
  restaurant: { name: 'Restaurant', cost: 500, sim: 'shops', jobs: 2, tile: shop(1, 3), happy: 0.7, fx: { r: 5, land: 12 }, help: 'People like living near somewhere to eat.' },
  pub: { name: 'Pub', cost: 450, sim: 'shops', jobs: 2, tile: shop(1, 1), happy: 0.8, fx: { r: 5, land: 6 }, help: 'The local, with a beer garden.' },
  takeaway: { name: 'Takeaway', cost: 250, sim: 'shops', jobs: 1, tile: shop(1, 0), happy: 0.4, help: 'Burgers, pizza and a drive-through.' },
  bank: { name: 'Bank', cost: 1200, sim: 'shops', jobs: 3, tile: shop(2, 2), fx: { r: 6, land: 12 }, help: 'Good for business nearby.' },
  gym: { name: 'Gym', cost: 700, sim: 'shops', jobs: 2, tile: shop(2, 0), health: 5, happy: 0.5, help: 'Fitter, healthier people.' },
  cinema: { name: 'Cinema', cost: 1500, sim: 'shops', jobs: 4, tile: shop(2, 3), happy: 2, upkeep: 40, fx: { r: 7, land: 18 }, help: 'A night out for the whole city.' },
  supermarket: { name: 'Supermarket', cost: 900, sim: 'shops', jobs: 5, tile: shop(2, 1), happy: 0.5, help: 'One big shop with a car park.' },
  mall: { name: 'Shopping centre', cost: 5000, size: 4, sim: 'shops', jobs: 18, tile: BIG, happy: 2, upkeep: 120, fx: { r: 8, land: 20 }, help: 'Lots of jobs under one glass roof.' },
  hotel: { name: 'Hotel', cost: 2500, sim: 'shops', jobs: 7, tile: shop(4, 3), happy: 0.5, fx: { r: 6, land: 14 }, help: 'Visitors spend money in the city.' },
  office: { name: 'Office skyscraper', cost: 7000, sim: 'shops', jobs: 24, tile: shop(5, 3), upkeep: 80, fx: { r: 5, land: 15 }, help: 'Hundreds of jobs, straight up.' },
  garage: { name: 'Garage', cost: 500, sim: 'work', jobs: 2, tile: CIVIC, help: 'Repairs, MOTs and tyres.' },
  petrol: { name: 'Petrol station', cost: 600, sim: 'shops', jobs: 2, tile: shop(1, 0), fx: { r: 3, pollution: 8 }, help: 'Fuel pumps and a small shop.' },
  techpark: { name: 'Tech park', cost: 3000, sim: 'work', jobs: 10, tile: CIVIC, fx: { r: 5, land: 12 }, help: 'Factory jobs without the smoke.' },
  farm: { name: 'Farm', cost: 400, sim: 'work', jobs: 2, tile: CIVIC, fx: { r: 4, pollution: -10 }, help: 'Fields, a barn and a few cows. Clean jobs.' },
  museum: { name: 'Museum', cost: 2000, tile: CIVIC, happy: 1.5, edu: 12, upkeep: 60, fx: { r: 7, land: 25 }, help: 'Raises education and land value.' },
  pool: { name: 'Swimming pool', cost: 900, tile: CIVIC, happy: 1.5, health: 6, upkeep: 30, fx: { r: 6, land: 14 }, help: 'Healthier, happier people.' },
  themepark: { name: 'Theme park', cost: 8000, size: 4, sim: 'shops', jobs: 10, tile: BIG, happy: 6, upkeep: 200, fx: { r: 9, land: 15 }, help: 'A big wheel and a rollercoaster. Everyone is happier.' },

  clinic: { name: 'Doctors', cost: 300, tile: CIVIC, health: 14, upkeep: 25, help: 'A small surgery. Cheaper than a hospital.' },
  postoffice: { name: 'Post office', cost: 400, tile: CIVIC, happy: 0.6, upkeep: 15, fx: { r: 6, land: 6 }, help: 'Letters, parcels and vans.' },
  church: { name: 'Church', cost: 700, tile: CIVIC, happy: 1, upkeep: 10, fx: { r: 7, land: 14 }, help: 'A stone church with a steeple.' },
  library: { name: 'Library', cost: 600, tile: CIVIC, edu: 10, happy: 0.5, upkeep: 25, fx: { r: 5, land: 10 }, help: 'Better educated people.' },
  university: { name: 'University', cost: 4000, size: 4, tile: BIG, edu: 45, upkeep: 150, fx: { r: 8, land: 22 }, help: 'The biggest boost to education.' },
  townhall: { name: 'Town hall', cost: 2000, tile: CIVIC, happy: 3, upkeep: 40, fx: { r: 9, land: 30, crime: -20 }, help: 'The proud middle of the city.' },
  garden: { name: 'Gardens', cost: 500, tile: CIVIC, happy: 1, health: 2, upkeep: 15, noPower: true, noRoad: true, fx: { r: 7, land: 28, pollution: -25 }, help: 'Flower beds and a bandstand. Doesn\'t need power.' },

  wind: { name: 'Wind turbines', cost: 900, tile: CIVIC, power: 160, upkeep: 15, noRoad: true, help: 'Clean power for about 15 buildings.' },
  solar: { name: 'Solar farm', cost: 1600, tile: CIVIC, power: 260, upkeep: 10, noRoad: true, help: 'Quiet, clean power for about 25 buildings.' },
  watertower: { name: 'Water tower', cost: 600, tile: CIVIC, health: 4, water: 360, noPower: true, upkeep: 15, noRoad: true, help: 'Goes anywhere. Gives water to about 40 buildings through pipes.' },
  recycling: { name: 'Recycling centre', cost: 1200, tile: CIVIC, upkeep: 50, fx: { r: 11, pollution: -45 }, help: 'Cuts pollution in a wide area.' },

  busdepot: { name: 'Bus depot', cost: 1000, tile: CIVIC, upkeep: 40, help: 'Puts one more bus on every route.' },
  station: { name: 'Train station', cost: 1500, tile: CIVIC, happy: 1, upkeep: 50, fx: { r: 9, land: 15, traffic: -45 }, help: 'Fewer cars on the roads nearby.' },

  bungalow: { name: 'Bungalow', cost: 120, size: 2, sim: 'homes', people: 3, area: true, fx: { r: 3, land: 6 }, help: 'A small home for a small gap. 2 by 2.' },
  estate: { name: 'Housing estate', cost: 2200, size: 5, sim: 'homes', people: 70, fx: { r: 5, land: 10 }, help: 'Two dozen houses round a green. 5 by 5.' },
  riverside: { name: 'City quarter', cost: 14000, size: 8, sim: 'homes', people: 420, upkeep: 120, fx: { r: 9, land: 25 }, help: 'Tall flats round a park and a lake. 8 by 8.' },
  cornershop: { name: 'Corner shop', cost: 150, size: 2, sim: 'shops', jobs: 1, happy: 0.2, help: 'Milk, papers and a chat. 2 by 2.' },
  retailpark: { name: 'Retail park', cost: 5500, size: 5, sim: 'shops', jobs: 26, happy: 1.5, upkeep: 90, help: 'Big stores round a big car park. 5 by 5.' },
  business: { name: 'Business district', cost: 24000, size: 8, sim: 'shops', jobs: 95, upkeep: 260, fx: { r: 9, land: 25 }, help: 'Five glass towers round a square. 8 by 8.' },
  warehouse: { name: 'Delivery warehouse', cost: 4500, size: 6, sim: 'work', jobs: 24, upkeep: 60, fx: { r: 5, pollution: 6 }, help: 'Sends out more vans and lorries, and shops do better. 6 by 6.' },
  carfactory: { name: 'Car factory', cost: 9000, size: 6, sim: 'work', jobs: 48, upkeep: 80, fx: { r: 6, pollution: 25 }, help: 'Lots of jobs in one place. 6 by 6.' },
  playground: { name: 'Playground', cost: 150, size: 2, happy: 0.4, upkeep: 5, noPower: true, area: true, fx: { r: 4, land: 12 }, help: 'Swings and a slide. 2 by 2.' },
  bighospital: { name: 'General hospital', cost: 6000, size: 5, health: 60, upkeep: 180, fx: { r: 9, land: 8 }, help: 'With its own helipad. Looks after the whole city. 5 by 5.' },
  academy: { name: 'Secondary school', cost: 3500, size: 5, edu: 38, happy: 0.5, upkeep: 110, fx: { r: 7, land: 12 }, help: 'Classrooms, a sports hall and a pitch. 5 by 5.' },
  arena: { name: 'National stadium', cost: 16000, size: 6, sim: 'shops', jobs: 16, happy: 7, upkeep: 260, fx: { r: 10, land: 18 }, help: 'Match day for the whole city. 6 by 6.' },
  zoo: { name: 'Zoo', cost: 7000, size: 6, sim: 'shops', jobs: 8, happy: 5, edu: 8, upkeep: 170, fx: { r: 9, land: 22 }, help: 'Giraffes, elephants and a penguin pool. 6 by 6.' },
  golf: { name: 'Golf course', cost: 6000, size: 8, happy: 3, health: 4, upkeep: 90, noPower: true, fx: { r: 10, land: 45, pollution: -20 }, help: 'Makes the land around it worth much more. 8 by 8.' },
  arcade: { name: 'Gaming arcade', cost: 800, sim: 'shops', jobs: 2, tile: shop(1, 2), happy: 1.5, upkeep: 20, fx: { r: 6, land: 10 }, help: 'Neon, claw machines and high scores.' },
  dentist: { name: 'Dentist', cost: 350, tile: CIVIC, health: 12, upkeep: 20, help: 'Healthier people with better smiles.' },
  botanical: { name: 'Botanical gardens', cost: 3800, size: 5, happy: 3, edu: 5, upkeep: 70, fx: { r: 9, land: 34, pollution: -35 }, help: 'Glasshouses, ponds and flower beds. 5 by 5.' },
  intairport: { name: 'International airport', cost: 32000, size: 10, sim: 'shops', jobs: 40, airport: true, upkeep: 400, fx: { r: 9, pollution: 18 }, help: 'Two runways, with planes landing and taking off. Shops and offices keep growing. 10 by 10.' },
  carpark: { name: 'Car park', cost: 250, tile: CIVIC, noPower: true, parking: 14, upkeep: 5, fx: { r: 6, traffic: -30 }, help: 'Drivers pay to park, and the roads nearby are quieter.' },
  multistorey: { name: 'Multi-storey car park', cost: 1800, tile: CIVIC, parking: 90, upkeep: 30, fx: { r: 9, traffic: -60 }, help: 'Five floors of parking. Needs power.' },
  busstation: { name: 'Bus station', cost: 2600, size: 5, happy: 1.5, upkeep: 70, fx: { r: 10, land: 10, traffic: -50 }, help: 'Buses drive in, wait at a bay and set off again. Adds two buses to every route. 5 by 5.' },
  dock: { name: 'Container port', cost: 18000, size: 8, sim: 'work', jobs: 60, seaport: true, shore: true, upkeep: 280, fx: { r: 9, pollution: 20 }, help: 'Goes beside water. Ships come in and cranes unload them. Factories keep growing, and more lorries go out. 8 by 8.' },
  cruise: { name: 'Cruise terminal', cost: 12000, size: 6, sim: 'shops', jobs: 22, happy: 4, shore: true, upkeep: 200, fx: { r: 9, land: 28 }, help: 'Goes beside water. Cruise ships bring visitors who spend money. 6 by 6.' },
  pump: { name: 'Water pump', cost: 500, size: 2, water: 1080, nearWater: true, upkeep: 25, noRoad: true, help: 'Goes beside a river, a lake or the sea. Needs power. Gives water to about 120 buildings through pipes. 2 by 2.' },
  palace: { name: 'Palace', cost: 30000, size: 8, sim: 'shops', jobs: 20, happy: 8, upkeep: 260, fx: { r: 14, land: 60 }, help: 'Gates, a courtyard and formal gardens. Visitors come from all over. 8 by 8.' },
  castle: { name: 'Castle', cost: 16000, size: 6, sim: 'shops', jobs: 10, happy: 5, edu: 5, upkeep: 140, fx: { r: 11, land: 40 }, help: 'Walls, towers and a moat. 6 by 6.' },
  cathedral: { name: 'Cathedral', cost: 12000, size: 5, happy: 5, upkeep: 110, fx: { r: 11, land: 42 }, help: 'Twin towers, a rose window and a square in front. 5 by 5.' },
  parliament: { name: 'Parliament', cost: 22000, size: 6, sim: 'shops', jobs: 30, happy: 5, upkeep: 220, fx: { r: 12, land: 45, crime: -30 }, help: 'With a tall clock tower. 6 by 6.' },
  grandmuseum: { name: 'Grand museum', cost: 10000, size: 5, sim: 'shops', jobs: 9, happy: 3, edu: 25, upkeep: 130, fx: { r: 10, land: 34 }, help: 'Wide steps, tall columns and a glass roof. 5 by 5.' },
  ruins: { name: 'Ancient ruins', cost: 7000, size: 6, happy: 4, edu: 8, upkeep: 40, noPower: true, fx: { r: 11, land: 38 }, help: 'A broken temple and an old theatre. Needs no power or water. 6 by 6.' },
  observatory: { name: 'Observatory', cost: 6500, size: 4, happy: 2, edu: 20, upkeep: 80, fx: { r: 9, land: 24 }, help: 'A dome with a big telescope. 4 by 4.' },
  monument: { name: 'Monument', cost: 2500, happy: 2, upkeep: 10, noPower: true, noRoad: true, tile: CIVIC, fx: { r: 9, land: 30 }, help: 'A tall column in a square. Doesn\'t need power or water.' },
};
for (const e of Object.values(EXTRAS)) { e.size = e.size || 3; e.extra = true; if (!e.tile) e.tile = e.size === 4 ? BIG : SIZED[e.size]; }
