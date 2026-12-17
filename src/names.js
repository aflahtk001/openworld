// Places were renamed to Westeros locations. Saved progress may still hold
// the earlier names, so translate them when it is loaded.
const renamed = {
  "Arashi Summit": "The Eyrie",
  "Mount Arashi": "Mountains of the Moon",
  "Sakura Bay": "King’s Landing",
  "Skyflower Temple": "Great Sept of Baelor",
  "Jade Falls": "Highgarden",
  "Hoshino Shrine": "Dragonstone",
  "Snowbell Village": "Wintertown",
  "Frostspire Keep": "Winterfell",
  "Willowbank": "Oldtown",
  "Briar Glen": "Duskendale",
  "Amberfield": "Rosby",
  "Mistveil Falls": "Riverrun",
  "Stillwater Camp": "Hardhome",
  "Sunmirror Lake": "Shipbreaker Bay",
  "Lake Willow": "Gods Eye",
  "Clover Downs": "The Crownlands",
  "Silver River": "The Trident",
  "Wilderwood": "The Wolfswood",
  "Northwind Pass": "Moat Cailin",
  "Silver Plain": "Skagos",
  "Frostpine Forest": "The Haunted Forest",
  "Frostpine Lodge": "Last Hearth",
  "Starlit Woods": "The Kingswood",
  "Starlit Tarn": "Stoney Sept",
  "Aurora Pines": "The Frostfangs",
  "Larch Pass": "Bloody Gate",
  "Firefly Marsh": "Dornish Marshes",
  "Suncrest Hills": "Red Mountains",
  "Suncrest Mill": "Sunspear",
  "Stonewatch Ridge": "The Boneway",
  "Stonewatch": "Hellholt",
  "Copperwood": "Casterly Rock",
  "Fern Hollow": "Driftmark",
  "Horror Cave": "Harrenhal",
  "Crescent Isles": "Westeros"
}

export function placeName(name) {
  return Object.hasOwn(renamed, name) ? renamed[name] : name
}
