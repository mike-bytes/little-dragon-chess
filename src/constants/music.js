export const MUSIC_STATION = {
  CLASSIC: "classic",
  CHRISTMAS: "christmas",
};

export const MUSIC_STATION_ORDER = [
  MUSIC_STATION.CLASSIC,
  MUSIC_STATION.CHRISTMAS,
];

export const MUSIC_STATION_DETAILS = {
  [MUSIC_STATION.CLASSIC]: {
    label: "Classic",
    icon: "♫",
    title: "Little Dragon Radio",
    radioImage: "images/radio/dragon-radio.webp",
    radioAlt: "Cute pastel lavender radio for little dragons who love chess",
  },
  [MUSIC_STATION.CHRISTMAS]: {
    label: "Christmas",
    icon: "🎄",
    title: "Jingle Dragon Radio",
    radioImage: "images/radio/christmas-radio.webp",
    radioAlt: "Christmas-themed radio for little dragons",
  },
};

export function getMusicStation(isChristmas) {
  return isChristmas ? MUSIC_STATION.CHRISTMAS : MUSIC_STATION.CLASSIC;
}

export function isChristmasStation(station) {
  return station === MUSIC_STATION.CHRISTMAS;
}

export const MUSIC_TRACKS = {
  default: [
    {
      title: "Baby Dragons",
      file: "original/baby-dragons1.mp3",
    },
    {
      title: "Chess-Match Treat",
      file: "original/chess-match-treat.mp3",
    },
    {
      title: "Waiting by the Door",
      file: "original/waiting-by-the-door1.mp3",
    },
    {
      title: "Checkmate, Darling",
      file: "original/checkmate-darling.mp3",
    },
    {
      title: "Sweet and Salty Snacks",
      file: "original/sweet-and-salty-snacks.mp3",
    },
    {
      title: "My Heart is Yours",
      file: "original/my-heart-is-yours.mp3",
    },
    {
      title: "Your Move, Dragon!",
      file: "original/your-move-dragon1.mp3",
    },
    {
      title: "Would You Like to Stay Awhile",
      file: "original/would-you-like-to-stay-awhile.mp3",
    },
    {
      title: "Little Dragon Chess",
      file: "original/little-dragon-chess1.mp3",
    },
    {
      title: "Tiny Dragons, Paddle and Play",
      file: "original/tiny-dragons-paddle-and-play2.mp3",
    },
    {
      title: "My Favourite Move",
      file: "original/my-favourite-move.mp3",
    },
    {
      title: "A Day at the Chessboard Park",
      file: "original/at-the-chessboard-park.mp3",
    },
    {
      title: "The Warmest Room",
      file: "original/the-warmest-room.mp3",
    },
    {
      title: "Dragonland",
      file: "original/dragonland-chess-adventure1.mp3",
    },
    {
      title: "I Searched for You",
      file: "original/i-searched-for-you-through-winter.mp3",
    },
  ],

  christmas: [
    {
      title: "Two Dragons, One December",
      file: "christmas/two-dragons-one-december.mp3",
    },
    {
      title: "Two Tiny Dragons and Santa Claws",
      file: "christmas/two-tiny-dragons.mp3",
    },
    {
      title: "My Favourite Plan",
      file: "christmas/my-favourite-plan.mp3",
    },
    {
      title: "Christmas Dragons Around the Tree Tonight",
      file: "christmas/christmas-little-dragons1.mp3",
    },
    {
      title: "Christmas is Here!",
      file: "christmas/christmas-is-here.mp3",
    },
    {
      title: "Ho-Ho-Ho Through the Dragon Town",
      file: "christmas/santas-dragon-town-visit.mp3",
    },
    {
      title: "You Came Home for Christmas",
      file: "christmas/you-came-home-for-christmas.mp3",
    },
    {
      title: "Little Dragon Chess Club",
      file: "christmas/little-dragons-check-and-cheer1.mp3",
    },
    {
      title: "Where the Rooks Stand Tall",
      file: "christmas/where-the-rooks-stand-tall.mp3",
    },
    {
      title: "Chess on Ice",
      file: "christmas/dragons-on-the-lake.mp3",
    },
    {
      title: "Our First Christmas Flight",
      file: "christmas/our-first-christmas-flight.mp3",
    },
    {
      title: "Checkmate, Cinnamon, Holiday!",
      file: "christmas/checkmate-cinnamon2.mp3",
    },
    {
      title: "One More Move",
      file: "christmas/one-more-move.mp3",
    },
    {
      title: "Boxing Day Beats",
      file: "christmas/checkmate-on-boxing-day2.mp3",
    },
    {
      title: "Chessboard by the Window",
      file: "christmas/chessboard-by-the-window.mp3",
    },
  ],
};
