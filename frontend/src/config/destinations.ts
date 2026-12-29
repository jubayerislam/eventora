import type { Locale } from '@/i18n';

type Text = Record<Locale, string>;

export interface IDestination {
  slug: string;
  name: Text;
  tagline: Text;
  intro: Text;
  highlights: { title: Text; text: Text }[];
  bestTime: Text;
  gettingThere: Text;
  goodToKnow: Text;
  /** First image = cover. Credits: /photo-credits */
  images: string[];
  /** Matches the event's location text (`location` filter of GET /event) */
  eventLocation: string;
  /** Key of the server's known weather places (GET /weather/today) */
  weatherPlace: string;
  lat: number;
  lng: number;
}

const img = (name: string) => `/images/places/${name}.webp`;

export const DESTINATIONS: IDestination[] = [
  {
    slug: 'coxs-bazar-beach',
    name: { en: "Cox's Bazar Beach", bn: 'কক্সবাজার সৈকত' },
    tagline: { en: "The world's longest natural sea beach", bn: 'বিশ্বের দীর্ঘতম প্রাকৃতিক সমুদ্রসৈকত' },
    intro: {
      en: 'Laboni, Sugandha and Kolatoli points are the heart of the town: wide sand, evening crowds, street food and a sunset straight into the Bay of Bengal.',
      bn: 'লাবণী, সুগন্ধা আর কলাতলী পয়েন্ট এই শহরের প্রাণ: চওড়া বালুচর, সন্ধ্যার ভিড়, স্ট্রিট ফুড আর বঙ্গোপসাগরে ডুবে যাওয়া সূর্য।',
    },
    highlights: [
      { title: { en: 'Sunset at Laboni', bn: 'লাবণীতে সূর্যাস্ত' }, text: { en: 'Low tide turns the wet sand into a mirror.', bn: 'ভাটার সময় ভেজা বালু আয়নার মতো হয়ে যায়।' } },
      { title: { en: 'Beach life', bn: 'সৈকতের আড্ডা' }, text: { en: 'Football, horse rides and rows of beach chairs.', bn: 'ফুটবল, ঘোড়ায় চড়া আর সারি সারি বিচ চেয়ার।' } },
      { title: { en: 'Burmese market', bn: 'বার্মিজ মার্কেট' }, text: { en: 'Shell crafts, pickles and dried fish to take home.', bn: 'ঝিনুকের কারুকাজ, আচার আর শুঁটকি কিনে ফিরুন।' } },
    ],
    bestTime: { en: 'November to March: dry weather and calmer sea.', bn: 'নভেম্বর থেকে মার্চ: শুকনো আবহাওয়া, শান্ত সাগর।' },
    gettingThere: { en: 'Buses, trains and flights run from Dhaka. The beach points are a short ride from the town centre.', bn: 'ঢাকা থেকে বাস, ট্রেন আর ফ্লাইট আছে। শহর থেকে অল্প সময়েই সৈকতে পৌঁছানো যায়।' },
    goodToKnow: { en: 'Swim only near the lifeguards and follow the flags on the beach.', bn: 'লাইফগার্ডের কাছাকাছি নামুন, সৈকতের পতাকার সংকেত মেনে চলুন।' },
    images: [img('cox-1'), img('cox-2'), img('cox-3')],
    eventLocation: 'Laboni',
    weatherPlace: 'coxs-bazar',
    lat: 21.4272,
    lng: 91.9698,
  },
  {
    slug: 'inani',
    name: { en: 'Inani Beach', bn: 'ইনানী সৈকত' },
    tagline: { en: 'Quiet sand, dark stones and moon boats', bn: 'নিরিবিলি বালুচর, কালো পাথর আর সাম্পান' },
    intro: {
      en: 'South of the town along Marine Drive, Inani is calmer than the main beach. At low tide its dark stones appear, and crescent-shaped fishing boats rest on the sand.',
      bn: 'মেরিন ড্রাইভ ধরে শহরের দক্ষিণে ইনানী, মূল সৈকতের চেয়ে অনেক শান্ত। ভাটায় জেগে ওঠে কালো পাথর, বালুতে বিশ্রাম নেয় চাঁদের মতো বাঁকা সাম্পান।',
    },
    highlights: [
      { title: { en: 'Stones at low tide', bn: 'ভাটার পাথর' }, text: { en: 'Small pools form between the rocks.', bn: 'পাথরের ফাঁকে ফাঁকে জমে ছোট ছোট জলাধার।' } },
      { title: { en: 'Learn to surf', bn: 'সার্ফিং শিখুন' }, text: { en: 'Local instructors run beginner lessons.', bn: 'স্থানীয় প্রশিক্ষকেরা নতুনদের শেখান।' } },
      { title: { en: 'Moon boats', bn: 'সাম্পান নৌকা' }, text: { en: "The coast's traditional fishing boats, up close.", bn: 'উপকূলের ঐতিহ্যবাহী জেলে নৌকা একদম কাছ থেকে দেখুন।' } },
    ],
    bestTime: { en: 'November to March, at low tide in the morning or late afternoon.', bn: 'নভেম্বর থেকে মার্চ, সকাল বা বিকেলের ভাটায়।' },
    gettingThere: { en: "Take a jeep, CNG or easy bike down Marine Drive from Cox's Bazar.", bn: 'কক্সবাজার থেকে মেরিন ড্রাইভ ধরে জিপ, সিএনজি বা ইজিবাইকে যান।' },
    goodToKnow: { en: 'The stones are sharp and slippery, so wear sandals with grip.', bn: 'পাথর ধারালো আর পিচ্ছিল, ভালো গ্রিপের স্যান্ডেল পরুন।' },
    images: [img('inani-1'), img('hero'), img('inani-2')],
    eventLocation: 'Inani',
    weatherPlace: 'inani',
    lat: 21.2306,
    lng: 92.0467,
  },
  {
    slug: 'himchari',
    name: { en: 'Himchari', bn: 'হিমছড়ি' },
    tagline: { en: 'Green hills that look over the sea', bn: 'সবুজ পাহাড় থেকে সাগর দেখা' },
    intro: {
      en: 'Himchari National Park sits between the hills and the bay. Climb the steps for a wide view of the coast, then visit the small waterfall.',
      bn: 'পাহাড় আর সাগরের মাঝে হিমছড়ি জাতীয় উদ্যান। সিঁড়ি বেয়ে উঠলে চোখের সামনে পুরো উপকূল, নিচে ছোট্ট ঝরনা।',
    },
    highlights: [
      { title: { en: 'Hilltop viewpoint', bn: 'পাহাড়চূড়ার ভিউপয়েন্ট' }, text: { en: 'Forest on one side, sea on the other.', bn: 'একদিকে বন, অন্যদিকে সাগর।' } },
      { title: { en: 'Waterfall', bn: 'ঝরনা' }, text: { en: 'Strongest during and just after the rainy season.', bn: 'বর্ষায় ও বর্ষার ঠিক পরে পানি সবচেয়ে বেশি থাকে।' } },
      { title: { en: 'Open-jeep ride', bn: 'খোলা জিপে ভ্রমণ' }, text: { en: 'The local "Chander Gari" is half the fun.', bn: 'চান্দের গাড়িতে চড়াটাই অর্ধেক মজা।' } },
    ],
    bestTime: { en: 'November to March for clear views; the rainy season for the waterfall.', bn: 'পরিষ্কার দৃশ্যের জন্য নভেম্বর থেকে মার্চ, ঝরনার জন্য বর্ষাকাল।' },
    gettingThere: { en: "A short drive south of Cox's Bazar on Marine Drive.", bn: 'কক্সবাজার থেকে মেরিন ড্রাইভ ধরে দক্ষিণে অল্প দূরে।' },
    goodToKnow: { en: 'The steps are steep. Carry water and avoid the climb in heavy rain.', bn: 'সিঁড়ি বেশ খাড়া। সঙ্গে পানি রাখুন, ভারী বৃষ্টিতে উঠবেন না।' },
    images: [img('himchari-1'), img('himchari-2'), img('himchari-3')],
    eventLocation: 'Himchari',
    weatherPlace: 'himchari',
    lat: 21.3546,
    lng: 92.0255,
  },
  {
    slug: 'marine-drive',
    name: { en: 'Marine Drive', bn: 'মেরিন ড্রাইভ' },
    tagline: { en: '80 km of road between hills and sea', bn: 'পাহাড় আর সাগরের মাঝে ৮০ কিমি পথ' },
    intro: {
      en: "The road from Cox's Bazar to Teknaf follows the shoreline almost all the way. Stop for fishing villages, tall jhau trees and empty beaches.",
      bn: 'কক্সবাজার থেকে টেকনাফ পর্যন্ত রাস্তাটি প্রায় পুরোটাই সাগরের পাশ দিয়ে। পথে জেলেপাড়া, ঝাউবন আর ফাঁকা সৈকতে থেমে নিন।',
    },
    highlights: [
      { title: { en: 'Sunset cycling', bn: 'সূর্যাস্তে সাইক্লিং' }, text: { en: 'Flat road and sea breeze in the late afternoon.', bn: 'সমতল রাস্তা আর বিকেলের সাগরের হাওয়া।' } },
      { title: { en: 'Jhau forest', bn: 'ঝাউবন' }, text: { en: 'Long rows of casuarina trees along the sand.', bn: 'বালুচরের পাশে ঝাউগাছের লম্বা সারি।' } },
      { title: { en: 'Fishing villages', bn: 'জেলেপাড়া' }, text: { en: 'Painted boats come in with the morning catch.', bn: 'সকালে মাছ নিয়ে ফেরে রঙিন নৌকা।' } },
    ],
    bestTime: { en: 'October to March, in the early morning or before sunset.', bn: 'অক্টোবর থেকে মার্চ, ভোরে বা সূর্যাস্তের আগে।' },
    gettingThere: { en: 'Starts at Kolatoli. Rent a bicycle, CNG or open jeep for a half or full day.', bn: 'শুরু কলাতলী থেকে। আধা বা পুরো দিনের জন্য সাইকেল, সিএনজি বা খোলা জিপ ভাড়া নিন।' },
    goodToKnow: { en: 'Carry your ID: there are security checkpoints on the way to Teknaf.', bn: 'পরিচয়পত্র সঙ্গে রাখুন, টেকনাফের পথে নিরাপত্তা চৌকি আছে।' },
    images: [img('marine-1'), img('marine-2'), img('marine-3')],
    eventLocation: 'Marine Drive',
    weatherPlace: 'himchari',
    lat: 21.29,
    lng: 92.04,
  },
  {
    slug: 'saint-martin',
    name: { en: "St. Martin's Island", bn: 'সেন্ট মার্টিন' },
    tagline: { en: "Bangladesh's coral island", bn: 'বাংলাদেশের প্রবাল দ্বীপ' },
    intro: {
      en: 'A small island in the Bay of Bengal, south of Teknaf, with coral stones, coconut palms and clear water. At low tide you can walk towards Chhera Dwip.',
      bn: 'টেকনাফের দক্ষিণে বঙ্গোপসাগরের ছোট্ট দ্বীপ: প্রবাল পাথর, নারকেলগাছ আর স্বচ্ছ পানি। ভাটায় হেঁটে যাওয়া যায় ছেঁড়া দ্বীপের দিকে।',
    },
    highlights: [
      { title: { en: 'Coral shore', bn: 'প্রবাল তীর' }, text: { en: 'Look, but never take or stand on the coral.', bn: 'দেখুন, তবে প্রবাল তুলবেন না, তার ওপর দাঁড়াবেন না।' } },
      { title: { en: 'Chhera Dwip', bn: 'ছেঁড়া দ্বীপ' }, text: { en: 'The southern tip, separated at high tide.', bn: 'দক্ষিণের শেষ প্রান্ত, জোয়ারে আলাদা হয়ে যায়।' } },
      { title: { en: 'Fresh seafood', bn: 'তাজা সামুদ্রিক মাছ' }, text: { en: 'Pick your fish and have it grilled by the beach.', bn: 'মাছ বেছে নিন, সৈকতের পাশেই গ্রিল হবে।' } },
    ],
    bestTime: { en: 'Winter only, when the passenger ships run.', bn: 'শুধু শীতকালে, যখন যাত্রীবাহী জাহাজ চলে।' },
    gettingThere: { en: 'By passenger ship in season. Routes and jetties can change from year to year.', bn: 'মৌসুমে যাত্রীবাহী জাহাজে। রুট ও জেটি বছরভেদে বদলাতে পারে।' },
    goodToKnow: { en: 'The government limits visitors to protect the island. Check the current rules before you travel.', bn: 'দ্বীপ রক্ষায় সরকার পর্যটকের সংখ্যা সীমিত রাখে। যাওয়ার আগে বর্তমান নিয়ম জেনে নিন।' },
    images: [img('stmartin-1'), img('stmartin-2'), img('stmartin-3')],
    eventLocation: 'St. Martin',
    weatherPlace: 'st-martin',
    lat: 20.6237,
    lng: 92.3234,
  },
];

export const getDestination = (slug: string) => DESTINATIONS.find((d) => d.slug === slug);
