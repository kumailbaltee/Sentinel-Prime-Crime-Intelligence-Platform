/**
 * Pakistan reference data — provinces, cities and coordinates, in English.
 *
 * Every city name shown anywhere in the platform — map markers and popups,
 * the FIR address fields, mission districts, forecast hotspots, search
 * results and dropdowns — comes from this file, so the interface can never
 * fall back to a local-script spelling. The coordinates are the real
 * geographic positions of those cities and are what the map flies to.
 *
 * The server keeps the same reference data in
 * `apps/server/utils/pakistanLocations.js` and validates every FIR against
 * it; `tests/e2e/fir-validation.feature.test.js` keeps the two in step.
 */

export const PROVINCES = [
    'Punjab',
    'Sindh',
    'Khyber Pakhtunkhwa',
    'Balochistan',
    'Islamabad Capital Territory',
    'Azad Jammu & Kashmir',
    'Gilgit-Baltistan'
];

/** Major Pakistani cities with their real coordinates, in English. */
export const CITIES = [
    // Punjab
    { name: 'Lahore',        province: 'Punjab', latitude: 31.5204, longitude: 74.3587 },
    { name: 'Faisalabad',    province: 'Punjab', latitude: 31.4504, longitude: 73.1350 },
    { name: 'Rawalpindi',    province: 'Punjab', latitude: 33.5651, longitude: 73.0169 },
    { name: 'Multan',        province: 'Punjab', latitude: 30.1575, longitude: 71.5249 },
    { name: 'Gujranwala',    province: 'Punjab', latitude: 32.1877, longitude: 74.1945 },
    { name: 'Sargodha',      province: 'Punjab', latitude: 32.0836, longitude: 72.6711 },
    { name: 'Bahawalpur',    province: 'Punjab', latitude: 29.3956, longitude: 71.6836 },
    { name: 'Sialkot',       province: 'Punjab', latitude: 32.4945, longitude: 74.5229 },
    { name: 'Sahiwal',       province: 'Punjab', latitude: 30.6739, longitude: 73.1089 },
    { name: 'Jhang',         province: 'Punjab', latitude: 31.2680, longitude: 72.3259 },
    { name: 'Dera Ghazi Khan', province: 'Punjab', latitude: 30.0498, longitude: 70.6403 },
    { name: 'Gujrat',        province: 'Punjab', latitude: 32.5738, longitude: 74.0783 },

    // Sindh
    { name: 'Karachi',       province: 'Sindh', latitude: 24.8607, longitude: 67.0011 },
    { name: 'Hyderabad',     province: 'Sindh', latitude: 25.3960, longitude: 68.3578 },
    { name: 'Sukkur',        province: 'Sindh', latitude: 27.7052, longitude: 68.8574 },
    { name: 'Larkana',       province: 'Sindh', latitude: 27.5594, longitude: 68.2100 },
    { name: 'Nawabshah',     province: 'Sindh', latitude: 26.4207, longitude: 68.3833 },
    { name: 'Mirpur Khas',   province: 'Sindh', latitude: 25.5260, longitude: 69.0120 },

    // Khyber Pakhtunkhwa
    { name: 'Peshawar',      province: 'Khyber Pakhtunkhwa', latitude: 34.0151, longitude: 71.5249 },
    { name: 'Abbottabad',    province: 'Khyber Pakhtunkhwa', latitude: 34.1688, longitude: 73.2215 },
    { name: 'Mardan',        province: 'Khyber Pakhtunkhwa', latitude: 34.1989, longitude: 72.0429 },
    { name: 'Swat',          province: 'Khyber Pakhtunkhwa', latitude: 34.7796, longitude: 72.3573 },
    { name: 'Kohat',         province: 'Khyber Pakhtunkhwa', latitude: 33.5889, longitude: 71.4429 },
    { name: 'Dera Ismail Khan', province: 'Khyber Pakhtunkhwa', latitude: 31.8350, longitude: 70.9091 },

    // Balochistan
    { name: 'Quetta',        province: 'Balochistan', latitude: 30.1798, longitude: 66.9750 },
    { name: 'Turbat',        province: 'Balochistan', latitude: 26.0012, longitude: 63.0485 },
    { name: 'Khuzdar',       province: 'Balochistan', latitude: 27.8120, longitude: 66.6100 },
    { name: 'Gwadar',        province: 'Balochistan', latitude: 25.1268, longitude: 62.3263 },

    // Islamabad Capital Territory
    { name: 'Islamabad',     province: 'Islamabad Capital Territory', latitude: 33.6844, longitude: 73.0479 },

    // Azad Jammu & Kashmir
    { name: 'Muzaffarabad',  province: 'Azad Jammu & Kashmir', latitude: 34.3700, longitude: 73.4711 },
    { name: 'Mirpur',        province: 'Azad Jammu & Kashmir', latitude: 33.1483, longitude: 73.7519 },

    // Gilgit-Baltistan
    { name: 'Gilgit',        province: 'Gilgit-Baltistan', latitude: 35.9208, longitude: 74.3080 },
    { name: 'Skardu',        province: 'Gilgit-Baltistan', latitude: 35.3260, longitude: 75.5360 }
];

/** Centre of Pakistan — the default map position everywhere in the platform. */
export const PAKISTAN_CENTER = { latitude: 30.3753, longitude: 69.3451 };

/** The offence categories offered on the FIR form — the cognizable ones. */
export const COGNIZABLE_OFFENSES = [
    'Murder', 'Attempt to Murder', 'Hurt', 'Assault', 'Robbery', 'Dacoity',
    'Theft', 'Vehicle Theft', 'Kidnapping', 'Abduction', 'Rape',
    'Domestic Violence', 'Fraud', 'Cybercrime', 'Smuggling',
    'Illegal Arms Possession', 'Narcotics Offence', 'Extortion',
    'Property Crime', 'Other Cognizable Offence'
];

/** The cities of one province, in English. */
export const citiesForProvince = (province) =>
    CITIES.filter((c) => c.province === province).map((c) => c.name);

/** Find a city by its English name (case-insensitive). */
export const findCity = (name) =>
    CITIES.find((c) => c.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;

/** Does the city belong to the province? */
export const isCityInProvince = (city, province) => {
    const found = findCity(city);
    return !!found && found.province.toLowerCase() === String(province || '').trim().toLowerCase();
};

/** Every district name used across the platform, for datalists and search. */
export const DISTRICT_NAMES = CITIES.map((c) => c.name);
