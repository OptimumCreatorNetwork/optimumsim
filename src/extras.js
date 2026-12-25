// The buildings Optimum Sim adds. To add one: an entry here, a drawing with the same name in models.js, and a place in
// TABS in main.js. The simulation sees each as one of its own tiles; what makes it special is worked out from this list.
//   sim: 'homes' (people), 'shops' or 'work' (jobs) or nothing. size 3 or 4. fx: what it does to the squares within r of it.
//   happy, health, edu: city-wide. upkeep: £ a year. power: how many squares it can light (a coal station does 700).
import { Tile } from './micro/Tile.js';
const home = (level, rich) => Tile.RZB + (rich * 4 + level - 1) * 9, shop = (level, rich) => Tile.CZB + (rich * 5 + level - 1) * 9;
export const CIVIC = 960, BIG = 800;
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
  watertower: { name: 'Water tower', cost: 600, tile: CIVIC, health: 10, upkeep: 15, noRoad: true, help: 'Clean water keeps people healthy.' },
  recycling: { name: 'Recycling centre', cost: 1200, tile: CIVIC, upkeep: 50, fx: { r: 11, pollution: -45 }, help: 'Cuts pollution in a wide area.' },

  busdepot: { name: 'Bus depot', cost: 1000, tile: CIVIC, upkeep: 40, help: 'Puts one more bus on every route.' },
  station: { name: 'Train station', cost: 1500, tile: CIVIC, happy: 1, upkeep: 50, fx: { r: 9, land: 15, traffic: -45 }, help: 'Fewer cars on the roads nearby.' },
};
for (const e of Object.values(EXTRAS)) { e.size = e.size || 3; e.extra = true; }
