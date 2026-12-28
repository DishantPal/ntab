// Free Unsplash photos: key, name, photographer, image id.
export const PHOTOS = [
  ["space", "Space", "Jeremy Thomas", "1465101046530-73398c7f28ca"],
  ["aurora", "Aurora", "Lightscape", "1531366936337-7c912a4589a7"],
  ["mountains", "Peaks", "Alessio Soggetti", "1551309292-e185c0b6e22a"],
  ["forest", "Mist", "Inggrid Koe", "1486707471592-8e7eb7e36f78"],
  ["ocean", "Ocean", "Mike Iukhtenko", "1468657988500-aca2be09f4c6"],
  ["desert", "Dunes", "Jeremy Bishop", "1502526830269-3bf50994d57c"],
  ["city", "City", "Benni Talent", "1492086517200-9393d4eb53bf"],
];
export const photoUrl = (id: string, width: number) => `https://images.unsplash.com/photo-${id}?w=${width}&q=70&auto=format&fit=crop`;
